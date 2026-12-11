import { BadRequestException, ConflictException, HttpException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { createHash } from 'node:crypto';

export const tablasPropiedades = [
  'proyecto_habitacional', 'configuracion_conjunto', 'etapa', 'manzana', 'bloque_torre', 'piso_nivel',
  'unidad_inmobiliaria', 'titularidad', 'persona', 'anexo', 'area_comun', 'sector_sprint1', 'vivienda_sprint1',
  'persona_conjunto', 'titularidad_sprint1', 'ocupacion_sprint1', 'asignacion_anexo_sprint1',
  'vehiculo_sprint1', 'autorizacion_visita_sprint1',
] as const;
export const tablasFinanzas = [
  'rubros', 'presupuestos_anuales', 'presupuesto_lineas', 'cierres_mensuales',
  'cuotas_extraordinarias', 'alicuota_obligations', 'payment_proofs', 'payment_allocations',
  'ingresos', 'acuerdos_pago', 'acuerdo_cuotas', 'restricciones_mora',
  'fondo_reserva_movimientos', 'expenses', 'comprobante_secuencias',
  'anticipos',
] as const;
const tablasFinanzasSprint1 = ['alicuota_obligations', 'payment_proofs', 'expenses'] as const;
export const tablasMantenimiento = ['amenities', 'daily_logs', 'incidents', 'incident_comments', 'reservations', 'work_orders'] as const;
const tablasMantenimientoOpcionales = [
  'suspensiones_espacios', 'avisos_mudanza', 'categorias_inventario',
  'bienes_inventario', 'mantenimientos_bienes', 'danos_bienes', 'sugerencias_quejas',
] as const;
const tablasMantenimientoPermitidas = new Set<string>([...tablasMantenimiento, ...tablasMantenimientoOpcionales]);

type Row = Record<string, unknown>;
type Tabla = Record<string, Row[]>;
type Contenido = { conjunto_id: number; usuarios: Tabla; propiedades: Tabla; finanzas: Tabla; mantenimiento: Tabla };

function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  const obj = value as Record<string, unknown>;
  return '{' + Object.keys(obj).sort().map(key => JSON.stringify(key) + ':' + canonical(obj[key])).join(',') + '}';
}
export function checksum(data: unknown): string { return createHash('sha256').update(canonical(data)).digest('hex'); }
function filas(data: unknown): data is Tabla {
  return !!data && typeof data === 'object' && !Array.isArray(data) && Object.values(data).every(Array.isArray);
}
function mantenimientoEnConjunto(tables: Tabla, conjuntoId: number): boolean {
  return ['amenities', 'daily_logs', 'incidents', 'reservations', 'work_orders'].every(name =>
    tables[name].every(row => !!row && row.conjunto_id === conjuntoId)) &&
    tables.incident_comments.every(row => !!row && tables.incidents.some(incident => incident.Id === row.IncidentId)) &&
    tables.reservations.every(row => tables.amenities.some(amenity => amenity.Id === row.AmenityId));
}

@Injectable()
export class BackupsService {
  private readonly writingPausedMap = new Map<number, boolean>();
  constructor(private readonly dataSource: DataSource, private readonly config: ConfigService) {}

  isWritingPaused(conjuntoId: number): boolean { return this.writingPausedMap.get(conjuntoId) === true; }

  async generateCoherentBackup(conjuntoId: number, requestedBy: string, authorization: string) {
    if (!/^Bearer \S+$/i.test(authorization)) throw new BadRequestException('Se requiere autenticación');
    if (this.isWritingPaused(conjuntoId)) throw new ConflictException('Ya hay un respaldo en curso');
    const runner = this.dataSource.createQueryRunner();
    let transaction = false;
    this.writingPausedMap.set(conjuntoId, true);
    try {
      await runner.connect();
      await runner.startTransaction(); transaction = true;
      await runner.query("SET LOCAL lock_timeout = '10s'");
      await runner.query("SET LOCAL TIME ZONE 'UTC'");
      await runner.query("SELECT pg_advisory_xact_lock(hashtext('sgc_backup_write_gate'))");
      const proyecto = await runner.query('SELECT to_jsonb(c) AS registro FROM conjuntos c WHERE c.id=$1', [conjuntoId]);
      if (proyecto.length !== 1) throw new NotFoundException('Conjunto no encontrado');
      const members = await runner.query('SELECT to_jsonb(ucr) AS registro FROM user_conjunto_roles ucr WHERE conjunto_id=$1', [conjuntoId]);
      const users = await runner.query(`SELECT to_jsonb(u) AS registro FROM users u
        WHERE EXISTS (SELECT 1 FROM user_conjunto_roles r WHERE r.conjunto_id=$1 AND r.user_id=u.id)`, [conjuntoId]);
      const roles = await runner.query('SELECT to_jsonb(r) AS registro FROM roles r');
      const legacy = await runner.query(`SELECT EXISTS (SELECT 1 FROM user_roles ur JOIN user_conjunto_roles ucr
        ON ucr.user_id=ur.user_id WHERE ucr.conjunto_id=$1) AS existe`, [conjuntoId]);
      if (legacy[0].existe) throw new ConflictException('Hay roles heredados sin ámbito de conjunto; revise el mapeo antes de respaldar');
      const actorFuera = await runner.query(`SELECT EXISTS (SELECT 1 FROM user_conjunto_roles r WHERE r.conjunto_id=$1
        AND ((r.asignado_por IS NOT NULL AND NOT EXISTS (SELECT 1 FROM user_conjunto_roles x WHERE x.conjunto_id=$1 AND x.user_id=r.asignado_por))
        OR (r.baja_por IS NOT NULL AND NOT EXISTS (SELECT 1 FROM user_conjunto_roles x WHERE x.conjunto_id=$1 AND x.user_id=r.baja_por)))) AS existe`, [conjuntoId]);
      if (actorFuera[0].existe) throw new ConflictException('Hay responsables de auditoría sin pertenencia histórica al conjunto');
      const base = this.config.get<string>('PROPERTIES_SERVICE_URL') ?? 'http://properties-service:8080';
      let response: Response;
      try {
        response = await fetch(`${base.replace(/\/$/, '')}/api/v1/catastro/exportar-respaldo`, {
          method: 'POST', headers: { Authorization: authorization }, signal: AbortSignal.timeout(55000),
        });
      } catch { throw new ServiceUnavailableException('No fue posible contactar el servicio de propiedades'); }
      if (response.status === 409) throw new ConflictException('Hay datos de propiedades sin conjunto identificable');
      if (!response.ok) throw new ServiceUnavailableException('No se pudo exportar propiedades');
      let properties: { version?: number; proyecto_id?: number; tablas?: unknown; finanzas?: unknown; mantenimiento?: unknown };
      try { properties = await response.json() as typeof properties; }
      catch { throw new ServiceUnavailableException('Respuesta inválida de propiedades'); }
      if (properties.version !== 6 || properties.proyecto_id !== conjuntoId || !filas(properties.tablas) || !filas(properties.finanzas) || !filas(properties.mantenimiento) ||
          tablasPropiedades.some(table => !Array.isArray((properties.tablas as Tabla)[table])) ||
          tablasFinanzas.some(table => !Array.isArray((properties.finanzas as Tabla)[table])) ||
          tablasMantenimiento.some(table => !Array.isArray((properties.mantenimiento as Tabla)[table]))) {
        throw new ServiceUnavailableException('La exportación de propiedades está incompleta');
      }
      const tablas = properties.tablas as Tabla;
      const finanzas = properties.finanzas as Tabla;
      const mantenimiento = properties.mantenimiento as Tabla;
      if (tablas.proyecto_habitacional.length !== 1 || tablas.proyecto_habitacional[0].id !== conjuntoId) {
        throw new ServiceUnavailableException('El conjunto exportado no coincide');
      }
      if (finanzas.alicuota_obligations.some(row => !row || row.conjunto_id !== conjuntoId) ||
          finanzas.expenses.some(row => !row || row.conjunto_id !== conjuntoId) ||
          finanzas.comprobante_secuencias.some(row => !row || row.conjunto_id !== conjuntoId) ||
          finanzas.rubros.some(row => !row || row.conjunto_id !== conjuntoId) ||
          finanzas.presupuestos_anuales.some(row => !row || row.conjunto_id !== conjuntoId) ||
          finanzas.cierres_mensuales.some(row => !row || row.conjunto_id !== conjuntoId) ||
          finanzas.cuotas_extraordinarias.some(row => !row || row.conjunto_id !== conjuntoId) ||
          finanzas.ingresos.some(row => !row || row.conjunto_id !== conjuntoId) ||
          finanzas.acuerdos_pago.some(row => !row || row.conjunto_id !== conjuntoId) ||
          finanzas.restricciones_mora.some(row => !row || row.conjunto_id !== conjuntoId) ||
          finanzas.fondo_reserva_movimientos.some(row => !row || row.conjunto_id !== conjuntoId) ||
          finanzas.anticipos.some(row => !row || row.conjunto_id !== conjuntoId) ||
          finanzas.payment_proofs.some(row => !row || !finanzas.alicuota_obligations.some(ali => ali.id === row.alicuota_id) ||
            (row.anticipo_id != null && !finanzas.anticipos.some(anticipo => anticipo.id === row.anticipo_id &&
              finanzas.alicuota_obligations.some(ali => ali.id === row.alicuota_id && ali.vivienda_id === anticipo.vivienda_id))))) {
        throw new ServiceUnavailableException('La exportación financiera no corresponde al conjunto activo');
      }
      if (!mantenimientoEnConjunto(mantenimiento, conjuntoId)) throw new ServiceUnavailableException('La exportación de mantenimiento no corresponde al conjunto activo');
      const userRows: Row[] = users.map((r: { registro: Row }) => r.registro);
      const userIds = new Set(userRows.map(row => row.id));
      if (tablas.persona_conjunto.some(persona => persona.usuario_id && !userIds.has(persona.usuario_id))) {
        throw new ConflictException('Hay personas vinculadas a cuentas sin historial en el conjunto');
      }
      const data: Contenido = { conjunto_id: conjuntoId, usuarios: {
        conjuntos: proyecto.map((r: { registro: Row }) => r.registro),
        users: userRows,
        roles: roles.map((r: { registro: Row }) => r.registro),
        user_conjunto_roles: members.map((r: { registro: Row }) => r.registro),
      }, propiedades: tablas, finanzas, mantenimiento };
      const conteo = Object.fromEntries(Object.entries({ ...data.usuarios, ...data.propiedades, ...data.finanzas, ...data.mantenimiento }).map(([key, rows]) => [key, rows.length]));
      return { manifest: { version: 7, timestamp: new Date().toISOString(), solicitado_por: requestedBy,
        conjunto_id: conjuntoId, sha256_checksum: checksum(data), conteo_registros: conteo }, data };
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw new ServiceUnavailableException('No se pudo obtener una copia completa y coherente');
    } finally {
      try { if (transaction) await runner.rollbackTransaction(); }
      finally {
        try { await runner.release(); }
        finally { this.writingPausedMap.delete(conjuntoId); }
      }
    }
  }

  async verifyRestorePackage(backupPackage: { manifest?: any; data?: any }) {
    const { manifest, data } = backupPackage ?? {};
    if (!manifest || !data || ![2, 3, 4, 5, 6, 7].includes(manifest.version) || !filas(data.usuarios) || !filas(data.propiedades) ||
        (manifest.version >= 3 && !filas(data.finanzas)) || (manifest.version >= 5 && !filas(data.mantenimiento))) {
      throw new BadRequestException('El paquete de respaldo no tiene el formato esperado');
    }
    const validChecksum = checksum(data) === manifest.sha256_checksum;
    const expected = ['conjuntos', 'users', 'roles', 'user_conjunto_roles'];
    const exact = (table: Tabla, names: readonly string[]) => Object.keys(table).sort().join(',') === [...names].sort().join(',');
    const expectedFinance = manifest.version < 4 ? tablasFinanzasSprint1 : tablasFinanzas.filter(name => !(manifest.version < 6 && name === 'comprobante_secuencias') && !(manifest.version < 7 && name === 'anticipos'));
    const financesValid = manifest.version === 2 ? data.finanzas === undefined :
      exact(data.finanzas, expectedFinance) &&
      data.finanzas.alicuota_obligations.every((r: Row) => !!r && r.conjunto_id === data.conjunto_id) &&
      data.finanzas.expenses.every((r: Row) => !!r && r.conjunto_id === data.conjunto_id) &&
      (manifest.version < 4 || (
        data.finanzas.rubros.every((r: Row) => !!r && r.conjunto_id === data.conjunto_id) &&
        data.finanzas.presupuestos_anuales.every((r: Row) => !!r && r.conjunto_id === data.conjunto_id) &&
        data.finanzas.cierres_mensuales.every((r: Row) => !!r && r.conjunto_id === data.conjunto_id) &&
        data.finanzas.cuotas_extraordinarias.every((r: Row) => !!r && r.conjunto_id === data.conjunto_id) &&
        data.finanzas.ingresos.every((r: Row) => !!r && r.conjunto_id === data.conjunto_id) &&
        data.finanzas.acuerdos_pago.every((r: Row) => !!r && r.conjunto_id === data.conjunto_id) &&
        data.finanzas.restricciones_mora.every((r: Row) => !!r && r.conjunto_id === data.conjunto_id) &&
        data.finanzas.fondo_reserva_movimientos.every((r: Row) => !!r && r.conjunto_id === data.conjunto_id))) &&
      (manifest.version < 6 || data.finanzas.comprobante_secuencias.every((r: Row) => !!r && r.conjunto_id === data.conjunto_id)) &&
      (manifest.version < 7 || data.finanzas.anticipos.every((r: Row) => !!r && r.conjunto_id === data.conjunto_id)) &&
      data.finanzas.payment_proofs.every((r: Row) => !!r && data.finanzas.alicuota_obligations.some((a: Row) => !!a && a.id === r.alicuota_id) &&
        (r.anticipo_id == null || (manifest.version >= 7 && data.finanzas.anticipos.some((a: Row) => a.id === r.anticipo_id &&
          data.finanzas.alicuota_obligations.some((h: Row) => h.id === r.alicuota_id && h.vivienda_id === a.vivienda_id)))));
    const expectedProperties = manifest.version < 4 ? tablasPropiedades.filter(name => name !== 'sector_sprint1') : tablasPropiedades;
    const maintenanceKeysValid = (table: Tabla) =>
      tablasMantenimiento.every(name => Array.isArray(table[name])) &&
      Object.keys(table).every(name => tablasMantenimientoPermitidas.has(name));
    const maintenanceValid = manifest.version < 5 ? data.mantenimiento === undefined :
      maintenanceKeysValid(data.mantenimiento) && mantenimientoEnConjunto(data.mantenimiento, data.conjunto_id);
    const complete = exact(data.usuarios, expected) && exact(data.propiedades, expectedProperties) &&
      data.conjunto_id === manifest.conjunto_id &&
      financesValid && maintenanceValid;
    const counts = Object.entries({ ...data.usuarios, ...data.propiedades, ...(data.finanzas ?? {}), ...(data.mantenimiento ?? {}) }).every(([name, rows]) =>
      Array.isArray(rows) && manifest.conteo_registros?.[name] === rows.length);
    return { valid: validChecksum && complete && counts, checksumVerified: validChecksum,
      status: validChecksum && complete && counts ? 'INTEGRIDAD_VERIFICADA' : 'FALLIDO_INTEGRIDAD',
      message: manifest.version < 6 ? 'Respaldo anterior incompleto para el esquema actual; la verificación no sustituye una restauración aislada.' : 'La verificación de integridad no sustituye una restauración en entorno aislado.' };
  }
}
