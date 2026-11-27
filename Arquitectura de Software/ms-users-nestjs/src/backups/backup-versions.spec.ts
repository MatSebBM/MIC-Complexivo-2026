import { describe, expect, it } from 'vitest';
import type { DataSource } from 'typeorm';
import type { ConfigService } from '@nestjs/config';
import { BackupsService, checksum, tablasFinanzas, tablasMantenimiento, tablasPropiedades } from './backups.service.js';

const service = new BackupsService({} as DataSource, {} as ConfigService);

function packageFor(version: number) {
  const usuarios = Object.fromEntries(['conjuntos','users','roles','user_conjunto_roles'].map(name => [name, []]));
  const propiedades = Object.fromEntries(tablasPropiedades.filter(name => version >= 4 || name !== 'sector_sprint1').map(name => [name, []]));
  const financeNames = version < 4 ? ['alicuota_obligations', 'payment_proofs', 'expenses'] : tablasFinanzas.filter(name => (version >= 6 || name !== 'comprobante_secuencias') && (version >= 7 || name !== 'anticipos'));
  const finanzas = Object.fromEntries(financeNames.map(name => [name, []]));
  const mantenimiento = Object.fromEntries(tablasMantenimiento.map(name => [name, []]));
  const data = { conjunto_id: 1, usuarios, propiedades, ...(version >= 3 ? { finanzas } : {}), ...(version >= 5 ? { mantenimiento } : {}) };
  const conteo_registros = Object.fromEntries(Object.entries({ ...usuarios, ...propiedades, ...(version >= 3 ? finanzas : {}), ...(version >= 5 ? mantenimiento : {}) }).map(([name, rows]) => [name, rows.length]));
  return { manifest: { version, conjunto_id: 1, sha256_checksum: checksum(data), conteo_registros }, data };
}

describe('versiones de respaldo', () => {
  it.each([2, 3, 4, 5, 6, 7])('verifica la estructura del formato %s', async version => {
    expect((await service.verifyRestorePackage(packageFor(version))).valid).toBe(true);
  });

  it('rechaza un paquete actual sin sectores aunque su checksum coincida', async () => {
    const pkg = packageFor(4);
    delete pkg.data.propiedades.sector_sprint1;
    pkg.manifest.sha256_checksum = checksum(pkg.data);
    expect((await service.verifyRestorePackage(pkg)).valid).toBe(false);
  });

  it('rechaza registros financieros de otro conjunto', async () => {
    const pkg = packageFor(4);
    (pkg.data.finanzas!.expenses as unknown[]).push({ conjunto_id: 2 });
    pkg.manifest.conteo_registros.expenses = 1;
    pkg.manifest.sha256_checksum = checksum(pkg.data);
    expect((await service.verifyRestorePackage(pkg)).valid).toBe(false);
  });

  it('rechaza reservas de mantenimiento sin área del conjunto', async () => {
    const pkg = packageFor(5);
    (pkg.data.mantenimiento!.reservations as unknown[]).push({ conjunto_id: 1, AmenityId: 42 });
    pkg.manifest.conteo_registros.reservations = 1;
    pkg.manifest.sha256_checksum = checksum(pkg.data);
    expect((await service.verifyRestorePackage(pkg)).valid).toBe(false);
  });

  it('verifica que la aplicación de un anticipo pertenezca a la misma vivienda', async () => {
    const pkg = packageFor(7);
    (pkg.data.finanzas!.alicuota_obligations as unknown[]).push({ id: 1, conjunto_id: 1, vivienda_id: 'A' });
    (pkg.data.finanzas!.anticipos as unknown[]).push({ id: 2, conjunto_id: 1, vivienda_id: 'B' });
    (pkg.data.finanzas!.payment_proofs as unknown[]).push({ alicuota_id: 1, anticipo_id: 2 });
    pkg.manifest.conteo_registros.alicuota_obligations = 1;
    pkg.manifest.conteo_registros.anticipos = 1;
    pkg.manifest.conteo_registros.payment_proofs = 1;
    pkg.manifest.sha256_checksum = checksum(pkg.data);
    expect((await service.verifyRestorePackage(pkg)).valid).toBe(false);
  });
});
