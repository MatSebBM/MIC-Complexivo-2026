/** Restauración de verificación; solo acepta bases vacías marcadas como sandbox. */
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { checksum, tablasPropiedades } from '../dist/backups/backups.service.js';

const { Client } = pg;
const ordenUsuarios = ['conjuntos', 'roles', 'users', 'user_conjunto_roles'];
const ordenPropiedades = [
  'proyecto_habitacional', 'configuracion_conjunto', 'etapa', 'manzana', 'bloque_torre', 'piso_nivel',
  'unidad_inmobiliaria', 'persona', 'titularidad', 'anexo', 'area_comun', 'sector_sprint1', 'vivienda_sprint1',
  'persona_conjunto', 'titularidad_sprint1', 'ocupacion_sprint1', 'asignacion_anexo_sprint1',
  'vehiculo_sprint1', 'autorizacion_visita_sprint1',
];
const ordenFinanzas = ['rubros', 'presupuestos_anuales', 'presupuesto_lineas', 'cierres_mensuales', 'alicuota_obligations', 'anticipos', 'payment_proofs', 'payment_allocations', 'cuotas_extraordinarias', 'ingresos', 'acuerdos_pago', 'acuerdo_cuotas', 'restricciones_mora', 'expenses', 'fondo_reserva_movimientos', 'comprobante_secuencias'];
const ordenFinanzasSprint1 = ['alicuota_obligations', 'payment_proofs', 'expenses'];
const ordenMantenimiento = ['amenities', 'daily_logs', 'incidents', 'incident_comments', 'reservations', 'work_orders'];
const legacyUsuarios = ['user_roles'];
const legacyPropiedades = ['blocks', 'housing_units', 'occupancies', 'vehicles', 'legacy_occupancies', 'legacy_vehicles'];
const canon = value => {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canon).join(',') + ']';
  return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canon(value[key])).join(',') + '}';
};
function validarPaquete(pkg) {
  const { manifest, data } = pkg ?? {};
  if (!manifest || ![2, 3, 4, 5, 6, 7].includes(manifest.version) || !data || !Number.isInteger(data.conjunto_id) || data.conjunto_id !== manifest.conjunto_id ||
      !data.usuarios || !data.propiedades || checksum(data) !== manifest.sha256_checksum) throw new Error('Paquete inválido o checksum incorrecto');
  const expectedProperties = manifest.version < 4 ? tablasPropiedades.filter(name => name !== 'sector_sprint1') : tablasPropiedades;
  if (Object.keys(data.usuarios).sort().join(',') !== [...ordenUsuarios].sort().join(',') ||
      Object.keys(data.propiedades).sort().join(',') !== [...expectedProperties].sort().join(',')) throw new Error('Faltan tablas o existen tablas desconocidas');
  const expectedFinance = manifest.version < 4 ? ordenFinanzasSprint1 : ordenFinanzas.filter(name => !(manifest.version < 6 && name === 'comprobante_secuencias') && !(manifest.version < 7 && name === 'anticipos'));
  if (manifest.version >= 3 && (!data.finanzas || Object.keys(data.finanzas).sort().join(',') !== [...expectedFinance].sort().join(','))) throw new Error('Faltan tablas financieras o existen tablas desconocidas');
  if (manifest.version >= 5 && (!data.mantenimiento || Object.keys(data.mantenimiento).sort().join(',') !== [...ordenMantenimiento].sort().join(','))) throw new Error('Faltan tablas de mantenimiento o existen tablas desconocidas');
  if (manifest.version < 5 && data.mantenimiento !== undefined) throw new Error('Este paquete no admite tablas de mantenimiento');
  if (manifest.version === 2 && data.finanzas !== undefined) throw new Error('El paquete versión 2 no admite tablas financieras');
  for (const [name, rows] of Object.entries({ ...data.usuarios, ...data.propiedades, ...(data.finanzas ?? {}), ...(data.mantenimiento ?? {}) })) {
    if (!Array.isArray(rows) || rows.some(row => !row || typeof row !== 'object' || Array.isArray(row)) || manifest.conteo_registros?.[name] !== rows.length) throw new Error(`Conteo o formato inválido: ${name}`);
  }
  if (data.usuarios.conjuntos.length !== 1 || data.usuarios.conjuntos[0].id !== data.conjunto_id ||
      data.propiedades.proyecto_habitacional.length !== 1 || data.propiedades.proyecto_habitacional[0].id !== data.conjunto_id ||
      data.usuarios.user_conjunto_roles.some(row => row.conjunto_id !== data.conjunto_id)) throw new Error('El ámbito del conjunto no coincide');
  if (manifest.version >= 3 && (data.finanzas.alicuota_obligations.some(row => row.conjunto_id !== data.conjunto_id) ||
      data.finanzas.expenses.some(row => row.conjunto_id !== data.conjunto_id) ||
      (manifest.version >= 4 && (data.finanzas.rubros.some(row => row.conjunto_id !== data.conjunto_id) ||
      data.finanzas.presupuestos_anuales.some(row => row.conjunto_id !== data.conjunto_id) ||
      data.finanzas.cierres_mensuales.some(row => row.conjunto_id !== data.conjunto_id) ||
      data.finanzas.cuotas_extraordinarias.some(row => row.conjunto_id !== data.conjunto_id) ||
      data.finanzas.ingresos.some(row => row.conjunto_id !== data.conjunto_id) ||
      data.finanzas.acuerdos_pago.some(row => row.conjunto_id !== data.conjunto_id) ||
      data.finanzas.restricciones_mora.some(row => row.conjunto_id !== data.conjunto_id) ||
      data.finanzas.fondo_reserva_movimientos.some(row => row.conjunto_id !== data.conjunto_id))) ||
      (manifest.version >= 6 && data.finanzas.comprobante_secuencias.some(row => row.conjunto_id !== data.conjunto_id)) ||
      (manifest.version >= 7 && data.finanzas.anticipos.some(row => row.conjunto_id !== data.conjunto_id)) ||
      data.finanzas.payment_proofs.some(row => !data.finanzas.alicuota_obligations.some(a => a.id === row.alicuota_id) ||
        (row.anticipo_id != null && (manifest.version < 7 || !data.finanzas.anticipos.some(a => a.id === row.anticipo_id &&
          data.finanzas.alicuota_obligations.some(h => h.id === row.alicuota_id && h.vivienda_id === a.vivienda_id))))))) throw new Error('El ámbito financiero no coincide');
  if (manifest.version >= 5 && (['amenities','daily_logs','incidents','reservations','work_orders'].some(name => data.mantenimiento[name].some(row => row.conjunto_id !== data.conjunto_id)) ||
      data.mantenimiento.incident_comments.some(row => !data.mantenimiento.incidents.some(incident => incident.Id === row.IncidentId)) ||
      data.mantenimiento.reservations.some(row => !data.mantenimiento.amenities.some(amenity => amenity.Id === row.AmenityId)))) throw new Error('El ámbito de mantenimiento no coincide');
  if (manifest.version < 4) {
    data.propiedades.sector_sprint1 = [];
    for (const vivienda of data.propiedades.vivienda_sprint1) if (!Object.hasOwn(vivienda, 'sector_id')) vivienda.sector_id = null;
  }
  if (manifest.version >= 3 && manifest.version < 6) data.finanzas.comprobante_secuencias = [];
  if (manifest.version >= 3 && manifest.version < 7) {
    data.finanzas.anticipos = [];
    for (const proof of data.finanzas.payment_proofs) if (!Object.hasOwn(proof, 'anticipo_id')) proof.anticipo_id = null;
  }
  // La migración 006 agregó campos opcionales; un paquete anterior conserva el
  // valor desconocido como NULL, después de verificar su checksum original.
  if (manifest.version >= 4) {
    for (const cierre of data.finanzas.cierres_mensuales) {
      for (const campo of ['reserva_base', 'reserva_porcentaje', 'reserva_monto'])
        if (!Object.hasOwn(cierre, campo)) cierre[campo] = null;
    }
    for (const movimiento of data.finanzas.fondo_reserva_movimientos)
      if (!Object.hasOwn(movimiento, 'cierre_id')) movimiento.cierre_id = null;
  }
  return data;
}
async function comprobarDestino(client, tablas, permitirRoles) {
  const result = await client.query('SELECT current_database() AS base');
  if (!/^restore_[a-z0-9_]+$/.test(result.rows[0].base)) throw new Error('La base debe comenzar con restore_');
  const marker = await client.query("SELECT to_regclass('public.restore_sandbox_marker') IS NOT NULL AS existe");
  if (!marker.rows[0].existe) throw new Error('Falta el marcador de sandbox');
  const markerCount = await client.query('SELECT count(*)::int AS total FROM restore_sandbox_marker WHERE confirmado = TRUE');
  if (markerCount.rows[0].total !== 1) throw new Error('El marcador de sandbox es inválido');
  for (const table of tablas) {
    const result = await client.query(`SELECT count(*)::int AS total FROM "${table}"`);
    if (result.rows[0].total !== 0) throw new Error(`La tabla ${table} no está vacía`);
  }
  if (permitirRoles) {
    const roles = await client.query('SELECT rol FROM roles');
    if (roles.rows.some(row => !['ADMIN','PRESIDENTE','SECRETARIO','TESORERO','RESIDENTE'].includes(row.rol))) throw new Error('La base contiene roles adicionales');
  }
}
async function insertarYVerificar(client, tablas, data) {
  for (const table of tablas) {
    const rows = data[table];
    if (rows.length) await client.query(`INSERT INTO "${table}" SELECT * FROM json_populate_recordset(NULL::"${table}", $1::json)`, [JSON.stringify(rows)]);
    const stored = await client.query(`SELECT to_jsonb(t) AS row FROM "${table}" t`);
    const actual = stored.rows.map(row => canon(row.row)).sort();
    const expected = rows.map(canon).sort();
    if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(`Datos restaurados no coinciden: ${table}`);
    const columns = await client.query(`SELECT column_name, pg_get_serial_sequence($1, column_name) AS seq
      FROM information_schema.columns WHERE table_schema='public' AND table_name=$1`, [table]);
    for (const { column_name: column, seq } of columns.rows) {
      if (!seq) continue;
      const quoted = '"' + column.replaceAll('"', '""') + '"';
      await client.query(`SELECT setval($1::regclass, COALESCE((SELECT MAX(${quoted}) FROM "${table}"), 1), EXISTS(SELECT 1 FROM "${table}"))`, [seq]);
    }
  }
}
async function main() {
  const file = process.argv[2];
  if (!file || process.argv.length !== 3 || process.env.RESTORE_SANDBOX !== 'confirmado' || !process.env.RESTORE_USERS_URL || !process.env.RESTORE_PROPERTIES_URL) {
    throw new Error('Defina RESTORE_SANDBOX=confirmado y las dos URL de bases sandbox; indique el archivo de respaldo');
  }
  const usersUrl = new URL(process.env.RESTORE_USERS_URL);
  const propsUrl = new URL(process.env.RESTORE_PROPERTIES_URL);
  if (usersUrl.href === propsUrl.href || usersUrl.pathname === propsUrl.pathname && usersUrl.host === propsUrl.host) throw new Error('Las bases de destino deben ser diferentes');
  const data = validarPaquete(JSON.parse(await readFile(file, 'utf8')));
  const financeUrl = data.finanzas && process.env.RESTORE_FINANCES_URL ? new URL(process.env.RESTORE_FINANCES_URL) : null;
  if (data.finanzas && !financeUrl) throw new Error('Los paquetes versión 3, 4 o 5 requieren RESTORE_FINANCES_URL');
  if (financeUrl && [usersUrl, propsUrl].some(url => url.pathname === financeUrl.pathname && url.host === financeUrl.host)) throw new Error('Las bases de destino deben ser diferentes');
  const maintenanceUrl = data.mantenimiento && process.env.RESTORE_MAINTENANCE_URL ? new URL(process.env.RESTORE_MAINTENANCE_URL) : null;
  if (data.mantenimiento && !maintenanceUrl) throw new Error('Los paquetes versión 5 requieren RESTORE_MAINTENANCE_URL');
  if (maintenanceUrl && [usersUrl, propsUrl, financeUrl].filter(Boolean).some(url => url.pathname === maintenanceUrl.pathname && url.host === maintenanceUrl.host)) throw new Error('Las bases de destino deben ser diferentes');
  const users = new Client({ connectionString: usersUrl.href });
  const props = new Client({ connectionString: propsUrl.href });
  const finance = financeUrl ? new Client({ connectionString: financeUrl.href }) : null;
  const maintenance = maintenanceUrl ? new Client({ connectionString: maintenanceUrl.href }) : null;
  let usersConnected = false, propsConnected = false, financeConnected = false, maintenanceConnected = false;
  try {
    await users.connect(); usersConnected = true;
    await props.connect(); propsConnected = true;
    if (finance) { await finance.connect(); financeConnected = true; }
    if (maintenance) { await maintenance.connect(); maintenanceConnected = true; }
    await users.query('BEGIN'); await props.query('BEGIN');
    if (finance) await finance.query('BEGIN');
    if (maintenance) await maintenance.query('BEGIN');
    await users.query("SET LOCAL TIME ZONE 'UTC'"); await props.query("SET LOCAL TIME ZONE 'UTC'");
    if (finance) await finance.query("SET LOCAL TIME ZONE 'UTC'");
    if (maintenance) await maintenance.query("SET LOCAL TIME ZONE 'UTC'");
    await comprobarDestino(users, [...ordenUsuarios.filter(t => t !== 'roles'), ...legacyUsuarios], true);
    await comprobarDestino(props, [...ordenPropiedades, ...legacyPropiedades], false);
    if (finance) await comprobarDestino(finance, ordenFinanzas, false);
    if (maintenance) await comprobarDestino(maintenance, ordenMantenimiento, false);
    await users.query('DELETE FROM roles');
    await insertarYVerificar(users, ordenUsuarios, data.usuarios);
    await insertarYVerificar(props, ordenPropiedades, data.propiedades);
    if (finance) await insertarYVerificar(finance, ordenFinanzas, data.finanzas);
    if (maintenance) await insertarYVerificar(maintenance, ordenMantenimiento, data.mantenimiento);
    if (maintenance) await maintenance.query('COMMIT');
    if (finance) await finance.query('COMMIT');
    await props.query('COMMIT'); await users.query('COMMIT');
    console.log('Restauración aislada completada; contenido y conteos coinciden.');
  } catch (error) {
    if (usersConnected) await users.query('ROLLBACK').catch(() => {});
    if (propsConnected) await props.query('ROLLBACK').catch(() => {});
    if (financeConnected) await finance.query('ROLLBACK').catch(() => {});
    if (maintenanceConnected) await maintenance.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    if (usersConnected) await users.end();
    if (propsConnected) await props.end();
    if (financeConnected) await finance.end();
    if (maintenanceConnected) await maintenance.end();
  }
}
main().catch(error => { console.error(`Error de restauración: ${error.message}. Si hubo un fallo de conexión, descarte todas las bases sandbox.`); process.exitCode = 1; });
