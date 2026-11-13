import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import * as argon2 from 'argon2';
import { AppModule } from '../app.module.js';
import { User } from '../users/entities/user.entity.js';
import { CreateUserDto } from '../users/dto/create-user.dto.js';

/** Lee JSON por stdin para evitar contraseñas en argumentos o registros. */
async function main() {
  let input = '';
  for await (const chunk of process.stdin) input += chunk.toString();
  const data: unknown = JSON.parse(input);
  if (!data || typeof data !== 'object') throw new Error('Entrada inválida');
  const payload = data as { conjunto?: { codigo?: unknown; nombre?: unknown }; usuario?: unknown; usuarioId?: unknown };
  const codigo = payload.conjunto?.codigo;
  const nombre = payload.conjunto?.nombre;
  if (typeof codigo !== 'string' || !codigo.trim() || codigo.length > 50 || typeof nombre !== 'string' || !nombre.trim() || nombre.length > 150) {
    throw new Error('Debe proporcionar código y nombre del conjunto');
  }
  if (!!payload.usuario === !!payload.usuarioId) throw new Error('Proporcione usuario nuevo o usuarioId existente, no ambos');
  const dto = payload.usuario ? plainToInstance(CreateUserDto, payload.usuario) : null;
  if (dto && (await validate(dto, { whitelist: true, forbidNonWhitelisted: true })).length) throw new Error('Datos del usuario inválidos');
  if (payload.usuarioId && (typeof payload.usuarioId !== 'string' || !/^[0-9a-f-]{36}$/i.test(payload.usuarioId))) throw new Error('usuarioId inválido');
  const passwordHash = dto ? await argon2.hash(dto.password, { type: argon2.argon2id }) : null;
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  try {
    const dataSource = app.get(DataSource);
    const result = await dataSource.transaction(async manager => {
      await manager.query("SELECT pg_advisory_xact_lock_shared(hashtext('sgc_backup_write_gate'))");
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['bootstrap:' + codigo.trim()]);
      const conjuntos = await manager.query(`INSERT INTO conjuntos (codigo,nombre) VALUES ($1,$2)
        ON CONFLICT (codigo) DO UPDATE SET codigo = EXCLUDED.codigo RETURNING id`, [codigo.trim(), nombre.trim()]);
      const conjuntoId: number = conjuntos[0].id;
      const admins = await manager.query(`SELECT 1 FROM user_conjunto_roles ucr JOIN roles r ON r.id=ucr.role_id
        JOIN users u ON u.id=ucr.user_id WHERE ucr.conjunto_id=$1 AND ucr.estado=true AND r.rol='ADMIN'
        AND r.estado=true AND u.estado=true AND u.fecha_eliminacion IS NULL LIMIT 1`, [conjuntoId]);
      if (admins.length) throw new Error('El conjunto ya tiene un administrador activo');
      const role = await manager.query("SELECT id FROM roles WHERE rol='ADMIN' AND estado=true AND fecha_eliminacion IS NULL");
      if (!role.length) throw new Error('El rol ADMIN no está disponible; ejecute las migraciones');
      let userId: string;
      if (dto) {
        const { password: _password, estado: _estado, ...fields } = dto;
        const user = await manager.save(User, manager.create(User, { ...fields, estado: true, passwordHash }));
        userId = user.id;
      } else {
        const users = await manager.query('SELECT id FROM users WHERE id=$1 AND estado=true AND fecha_eliminacion IS NULL', [payload.usuarioId]);
        if (!users.length) throw new Error('El usuario indicado no existe o está inactivo');
        userId = users[0].id;
      }
      await manager.query('INSERT INTO user_conjunto_roles (user_id,conjunto_id,role_id,asignado_por) VALUES ($1,$2,$3,$1)', [userId, conjuntoId, role[0].id]);
      return { conjuntoId, usuarioId: userId };
    });
    process.stdout.write(JSON.stringify(result) + '\n');
  } finally { await app.close(); }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : 'Error al crear administrador'}\n`);
  process.exitCode = 1;
});
