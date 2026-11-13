import {
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createHash } from 'node:crypto';
import http from 'node:http';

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
      const payloadString = JSON.stringify(backupPayload);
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
}
