import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import * as argon2 from 'argon2';
import { AppModule } from '../src/app.module.js';
import { BackupsService } from '../src/backups/backups.service.js';
import { vi } from 'vitest';

const enabled = process.env.SPRINT1_E2E === 'true' && process.env.DB_DATABASE?.startsWith('test_');
(enabled ? describe : describe.skip)('Usuarios por conjunto con PostgreSQL (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let token: string;
  let adminId: string;
  let otherId: string;
  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    db = app.get(DataSource);
    const hash = await argon2.hash('clave-segura-e2e-123');
    const admins = await db.query(`INSERT INTO users (cedula,nombres,apellidos,fecha_nacimiento,username,email,telefono,password)
      VALUES ('1234567890','Admin','Prueba','2000-01-01','admin_e2e','admin@example.com','0999999999',$1) RETURNING id`, [hash]);
    adminId = admins[0].id;
    const otros = await db.query(`INSERT INTO users (cedula,nombres,apellidos,fecha_nacimiento,username,email,telefono,password)
      VALUES ('1234567891','Otro','Usuario','2000-01-01','otro_e2e','otro@example.com','0999999998',$1) RETURNING id`, [hash]);
    otherId = otros[0].id;
    await db.query("INSERT INTO conjuntos (id,nombre,codigo) VALUES (101,'Uno','UNO'),(102,'Dos','DOS')");
    await db.query(`INSERT INTO user_conjunto_roles (user_id,conjunto_id,role_id)
      SELECT $1,101,id FROM roles WHERE rol='ADMIN'`, [adminId]);
    await db.query(`INSERT INTO user_conjunto_roles (user_id,conjunto_id,role_id)
      SELECT $1,102,id FROM roles WHERE rol='RESIDENTE'`, [otherId]);
    const login = await request(app.getHttpServer()).post('/api/v1/auth/login').send({ identifier: 'admin_e2e', password: 'clave-segura-e2e-123' }).expect(200);
    token = login.body.accessToken;
  }, 30000);
  afterAll(async () => { if (app) await app.close(); });

  it('impide escrituras durante el bloqueo de respaldo y las reanuda', async () => {
    const runner = db.createQueryRunner();
    await runner.connect();
    try {
      await runner.query("SELECT pg_advisory_lock(hashtext('sgc_backup_write_gate'))");
      await request(app.getHttpServer()).post('/api/v1/auth/login').send({ identifier:'admin_e2e', password:'clave-segura-e2e-123' }).expect(503);
      await request(app.getHttpServer()).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`).expect(200);
    } finally {
      await runner.query("SELECT pg_advisory_unlock(hashtext('sgc_backup_write_gate'))");
      await runner.release();
    }
    await request(app.getHttpServer()).post('/api/v1/auth/login').send({ identifier:'admin_e2e', password:'clave-segura-e2e-123' }).expect(200);
  });
  it('restringe consultas y asignaciones de otros conjuntos', async () => {
    await request(app.getHttpServer()).get('/api/v1/users/conjunto/102').set('Authorization', `Bearer ${token}`).expect(403);
    await request(app.getHttpServer()).post(`/api/v1/users/${otherId}/roles/assign`).set('Authorization', `Bearer ${token}`).send({ conjuntoId: 102, roleName: 'ADMIN' }).expect(403);
    await request(app.getHttpServer()).post(`/api/v1/users/${otherId}/roles/assign`).set('Authorization', `Bearer ${token}`).send({ conjuntoId: 101, roleName: 'ADMIN' }).expect(403);
  });
  it('vincula una cuenta existente a otro conjunto con historial por rol', async () => {
    await request(app.getHttpServer()).post('/api/v1/users/conjunto/102/membership')
      .set('Authorization', `Bearer ${token}`).send({ userId: otherId, roleName: 'RESIDENTE' }).expect(403);
    await request(app.getHttpServer()).post('/api/v1/users/conjunto/101/membership')
      .set('Authorization', `Bearer ${token}`).send({ userId: otherId, roleName: 'RESIDENTE' }).expect(201);
    const rows = await db.query(`SELECT ucr.estado FROM user_conjunto_roles ucr JOIN roles r ON r.id=ucr.role_id
      WHERE ucr.user_id=$1 AND ucr.conjunto_id=101 AND r.rol='RESIDENTE'`, [otherId]);
    expect(rows).toHaveLength(1);
    expect(rows[0].estado).toBe(true);
  });
  it('crea usuario, conserva historial y revoca su sesión', async () => {
    const created = await request(app.getHttpServer()).post('/api/v1/users').set('Authorization', `Bearer ${token}`).send({
      cedula:'1234567892', nombres:'Residente', apellidos:'Prueba', fechaNacimiento:'2000-01-01', username:'nuevo_e2e', email:'nuevo@example.com', telefono:'0999999997', password:'clave-segura-e2e-123', roleName:'RESIDENTE',
    }).expect(201);
    const userId = created.body.id;
    const login = await request(app.getHttpServer()).post('/api/v1/auth/login').send({ identifier:'nuevo_e2e', password:'clave-segura-e2e-123' }).expect(200);
    const residentToken = login.body.accessToken;
    await request(app.getHttpServer()).post(`/api/v1/users/${userId}/roles/revoke`).set('Authorization', `Bearer ${token}`).send({ conjuntoId:101, roleName:'RESIDENTE', motivo:'Fin de contrato' }).expect(201);
    await request(app.getHttpServer()).get('/api/v1/auth/me').set('Authorization', `Bearer ${residentToken}`).expect(401);
    await request(app.getHttpServer()).post(`/api/v1/users/${userId}/roles/assign`).set('Authorization', `Bearer ${token}`).send({ conjuntoId:101, roleName:'RESIDENTE' }).expect(201);
    const rows = await db.query('SELECT estado,motivo_baja FROM user_conjunto_roles WHERE user_id=$1 ORDER BY fecha_asignacion', [userId]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ estado:false, motivo_baja:'Fin de contrato' });
    expect(rows[1].estado).toBe(true);
  }, 30000);
  it('exporta usuarios bajo bloqueo y detecta paquetes alterados', async () => {
    const tablas = Object.fromEntries(['proyecto_habitacional','configuracion_conjunto','etapa','manzana','bloque_torre','piso_nivel',
      'unidad_inmobiliaria','titularidad','persona','anexo','area_comun','sector_sprint1','vivienda_sprint1','persona_conjunto',
      'titularidad_sprint1','ocupacion_sprint1','asignacion_anexo_sprint1','vehiculo_sprint1','autorizacion_visita_sprint1'].map(name => [name, []]));
    tablas.proyecto_habitacional = [{ id: 101 }];
    const fakeFetch = vi.fn(async () => {
      await request(app.getHttpServer()).post('/api/v1/auth/login')
        .send({ identifier:'admin_e2e', password:'clave-segura-e2e-123' }).expect(503);
      return new Response(JSON.stringify({ version:6, proyecto_id:101, tablas, finanzas: Object.fromEntries(['alicuota_obligations','payment_proofs','expenses','comprobante_secuencias','presupuestos_anuales','rubros','presupuesto_lineas','cierres_mensuales','cuotas_extraordinarias','ingresos','payment_allocations','acuerdos_pago','acuerdo_cuotas','restricciones_mora','fondo_reserva_movimientos','anticipos'].map(name => [name, []])), mantenimiento: Object.fromEntries(['amenities','daily_logs','incidents','incident_comments','reservations','work_orders'].map(name => [name, []])) }), { status:200 });
    });
    vi.stubGlobal('fetch', fakeFetch);
    try {
      const service = app.get(BackupsService);
      const backup = await service.generateCoherentBackup(101, 'admin_e2e', 'Bearer ejemplo');
      expect(backup.data.usuarios.users.length).toBeGreaterThan(0);
      expect(backup.data.usuarios.users[0]).toHaveProperty('password');
      expect((await service.verifyRestorePackage(backup)).valid).toBe(true);
      backup.data.usuarios.users.pop();
      expect((await service.verifyRestorePackage(backup)).valid).toBe(false);
    } finally { vi.unstubAllGlobals(); }
    await request(app.getHttpServer()).post('/api/v1/auth/login')
      .send({ identifier:'admin_e2e', password:'clave-segura-e2e-123' }).expect(200);
  }, 30000);

});
