import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createHash } from 'node:crypto';
import http from 'node:http';

function canonicalStringify(obj: any): string {
  if (obj === null || typeof obj !== 'object') {
    return JSON.stringify(obj);
  }
  if (typeof obj.toJSON === 'function') {
    return canonicalStringify(obj.toJSON());
  }
  if (Array.isArray(obj)) {
    return '[' + obj.map(canonicalStringify).join(',') + ']';
  }
  const keys = Object.keys(obj).sort();
  const pairs = keys.map(
    (key) => JSON.stringify(key) + ':' + canonicalStringify(obj[key]),
  );
  return '{' + pairs.join(',') + '}';
}

@Injectable()
export class BackupsService {
  private readonly logger = new Logger(BackupsService.name);

  // Semáforo de pausa de escrituras por conjunto (RF-84)
  private readonly writingPausedMap = new Map<number, boolean>();

  constructor(private readonly dataSource: DataSource) {}

  isWritingPaused(conjuntoId: number): boolean {
    return this.writingPausedMap.get(conjuntoId) === true;
  }

  setWritingPause(conjuntoId: number, state: boolean): void {
    this.writingPausedMap.set(conjuntoId, state);
    this.logger.log(
      `[PAUSA ESCRITURA] Conjunto ${conjuntoId}: ${state ? 'SUSPENDIDA (Generando respaldo)' : 'REANUDADA'}`,
    );
  }

  private async fetchPropertiesDump(conjuntoId: number): Promise<any> {
    return new Promise((resolve) => {
      const url = `http://ms-properties-fast-api:8080/api/v1/properties/export-dump?conjunto_id=${conjuntoId}`;
      const fallbackUrl = `http://localhost:8080/api/v1/properties/export-dump?conjunto_id=${conjuntoId}`;

      const doReq = (targetUrl: string, onFail: () => void) => {
        const req = http.get(targetUrl, { timeout: 4000 }, (res) => {
          let data = '';
          res.on('data', (chunk) => (data += chunk));
          res.on('end', () => {
            try {
              resolve(JSON.parse(data));
            } catch {
              resolve({});
            }
          });
        });
        req.on('error', () => onFail());
        req.on('timeout', () => {
          req.destroy();
          onFail();
        });
      };

      doReq(url, () => {
        doReq(fallbackUrl, () => resolve({}));
      });
    });
  }

  async generateCoherentBackup(conjuntoId: number, requestedBy: string) {
    // 1. Validar existencia del conjunto
    const conjuntoRows = await this.dataSource.query(
      `SELECT id, nombre, codigo, direccion, fecha_creacion FROM conjuntos WHERE id = $1`,
      [conjuntoId],
    );
    if (!conjuntoRows || conjuntoRows.length === 0) {
      throw new NotFoundException(`Conjunto con ID ${conjuntoId} no encontrado`);
    }
    const conjunto = conjuntoRows[0];

    // 2. Activar suspensión temporal de escrituras (RF-84)
    this.setWritingPause(conjuntoId, true);

    try {
      // Breve pausa para esperar operaciones en vuelo
      await new Promise((resolve) => setTimeout(resolve, 300));

      // 3. Exportar datos de Identidad y Asignaciones (incluyendo histórico RN-17)
      const userRoles = await this.dataSource.query(
        `SELECT ucr.id, ucr.user_id, u.username, u.email, u.cedula, u.nombres, u.apellidos,
                r.rol, ucr.estado as asignacion_activa, ucr.fecha_asignacion, ucr.asignado_por,
                ucr.fecha_baja, ucr.motivo_baja, ucr.baja_por
         FROM user_conjunto_roles ucr
         JOIN users u ON u.id = ucr.user_id
         JOIN roles r ON r.id = ucr.role_id
         WHERE ucr.conjunto_id = $1`,
        [conjuntoId],
      );

      // 4. Exportar datos del microservicio de Propiedades
      const propertiesDump = await this.fetchPropertiesDump(conjuntoId);

      // 5. Ensamblar estructura de datos
      const backupPayload = {
        metadata: {
          conjuntoId: conjunto.id,
          conjuntoNombre: conjunto.nombre,
          conjuntoCodigo: conjunto.codigo,
        },
        usuarios_y_roles: userRoles,
        propiedades_y_catastro: propertiesDump,
      };

      // 6. Calcular Checksum SHA-256 para verificación de integridad (RF-84)
      const payloadString = canonicalStringify(backupPayload);
      const sha256Checksum = createHash('sha256')
        .update(payloadString)
        .digest('hex');

      const timestamp = new Date().toISOString();

      const manifest = {
        version: '1.0',
        timestamp,
        solicitado_por: requestedBy,
        conjunto_id: conjuntoId,
        conjunto_nombre: conjunto.nombre,
        sha256_checksum: sha256Checksum,
        conteo_registros: {
          usuarios_asignados: userRoles.length,
          unidades_inmobiliarias: propertiesDump.unidades?.length || 0,
          titularidades: propertiesDump.titularidades?.length || 0,
          anexos: propertiesDump.anexos?.length || 0,
          areas_comunes: propertiesDump.areas_comunes?.length || 0,
          legacy_occupancies: propertiesDump.legacy_occupancies?.length || 0,
          legacy_vehicles: propertiesDump.legacy_vehicles?.length || 0,
        },
      };

      return {
        manifest,
        data: backupPayload,
      };
    } catch (err: any) {
      this.logger.error(`Error generando respaldo coherente: ${err.message}`);
      throw new InternalServerErrorException(
        `Error al exportar respaldo del conjunto: ${err.message}`,
      );
    } finally {
      // 7. Liberar INCONDICIONALMENTE la pausa de escrituras (RF-84)
      this.setWritingPause(conjuntoId, false);
    }
  }

  async verifyRestorePackage(backupPackage: { manifest: any; data: any }) {
    const { manifest, data } = backupPackage;
    if (!manifest || !data) {
      throw new BadRequestException(
        'El paquete de respaldo no contiene manifiesto o datos válidos',
      );
    }

    // 1. Verificación criptográfica SHA-256
    const payloadString = canonicalStringify(data);
    const calculatedChecksum = createHash('sha256')
      .update(payloadString)
      .digest('hex');

    if (calculatedChecksum !== manifest.sha256_checksum) {
      return {
        valid: false,
        status: 'FALLIDO_INTEGRIDAD',
        error:
          'El checksum criptográfico SHA-256 no coincide. El archivo ha sido alterado o está incompleto.',
        calculatedChecksum,
        expectedChecksum: manifest.sha256_checksum,
      };
    }

    // 2. Comprobación relacional en sandbox aislado
    const issues: string[] = [];
    const props = data.propiedades_y_catastro || {};
    const users = data.usuarios_y_roles || [];

    // Validar referencias de personas en titularidad
    const personIds = new Set((props.personas || []).map((p: any) => p.id));
    for (const t of props.titularidades || []) {
      if (!personIds.has(t.persona_id)) {
        issues.push(
          `Titularidad ID ${t.id} referencia a persona_id ${t.persona_id} no existente en el volcado`,
        );
      }
    }

    // Validar referencias de unidades en titularidad
    const unitIds = new Set((props.unidades || []).map((u: any) => u.id));
    for (const t of props.titularidades || []) {
      if (!unitIds.has(t.unidad_inmobiliaria_id)) {
        issues.push(
          `Titularidad ID ${t.id} referencia a unidad_inmobiliaria_id ${t.unidad_inmobiliaria_id} no existente en el volcado`,
        );
      }
    }

    // 3. Verificación de conteos respecto al manifiesto
    const countMismatches: string[] = [];
    if (users.length !== manifest.conteo_registros?.usuarios_asignados) {
      countMismatches.push(
        `Usuarios: esperado ${manifest.conteo_registros?.usuarios_asignados}, obtenido ${users.length}`,
      );
    }
    if (
      (props.unidades?.length || 0) !==
      manifest.conteo_registros?.unidades_inmobiliarias
    ) {
      countMismatches.push(
        `Unidades: esperado ${manifest.conteo_registros?.unidades_inmobiliarias}, obtenido ${props.unidades?.length || 0}`,
      );
    }

    return {
      valid: issues.length === 0 && countMismatches.length === 0,
      status:
        issues.length === 0
          ? 'LISTO_PARA_RECUPERACION_EN_ENTORNO_AISLADO'
          : 'ERROR_INTEGRIDAD_RELACIONAL',
      checksumVerified: true,
      sha256: calculatedChecksum,
      conjuntoId: manifest.conjunto_id,
      timestamp: manifest.timestamp,
      conteoVerificado: {
        usuarios: users.length,
        unidades: props.unidades?.length || 0,
        titularidades: props.titularidades?.length || 0,
        anexos: props.anexos?.length || 0,
        areas_comunes: props.areas_comunes?.length || 0,
        legacy_occupancies: props.legacy_occupancies?.length || 0,
        legacy_vehicles: props.legacy_vehicles?.length || 0,
      },
      advertenciasSensibilidad:
        'El paquete contiene información sensible de autenticación y catastro. No sobrescribir automáticamente bases de datos en producción.',
      issues,
      countMismatches,
    };
  }
}
