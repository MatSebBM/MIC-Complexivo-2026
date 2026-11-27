import { describe, expect, it } from 'vitest';
import type { DataSource } from 'typeorm';
import type { ConfigService } from '@nestjs/config';
import { BackupsService, checksum, tablasFinanzas, tablasPropiedades } from './backups.service.js';

const service = new BackupsService({} as DataSource, {} as ConfigService);

function packageFor(version: number) {
  const usuarios = Object.fromEntries(['conjuntos','users','roles','user_conjunto_roles'].map(name => [name, []]));
  const propiedades = Object.fromEntries(tablasPropiedades.filter(name => version >= 4 || name !== 'sector_sprint1').map(name => [name, []]));
  const finanzas = Object.fromEntries(tablasFinanzas.map(name => [name, []]));
  const data = { conjunto_id: 1, usuarios, propiedades, ...(version >= 3 ? { finanzas } : {}) };
  const conteo_registros = Object.fromEntries(Object.entries({ ...usuarios, ...propiedades, ...(version >= 3 ? finanzas : {}) }).map(([name, rows]) => [name, rows.length]));
  return { manifest: { version, conjunto_id: 1, sha256_checksum: checksum(data), conteo_registros }, data };
}

describe('versiones de respaldo', () => {
  it.each([2, 3, 4])('verifica la estructura del formato %s', async version => {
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
});
