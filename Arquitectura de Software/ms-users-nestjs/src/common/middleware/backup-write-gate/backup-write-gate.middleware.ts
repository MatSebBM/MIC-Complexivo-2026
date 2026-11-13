import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { DataSource } from 'typeorm';

/** Bloqueo global: toda escritura HTTP participa en la pausa de respaldos. */
@Injectable()
export class BackupWriteGateMiddleware implements NestMiddleware {
  private readonly logger = new Logger(BackupWriteGateMiddleware.name);
  constructor(private readonly dataSource: DataSource) {}

  async use(req: Request, res: Response, next: NextFunction): Promise<void> {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) ||
        /^\/api\/v1\/backups\/export\/?$/.test(req.originalUrl.split('?')[0])) {
      next(); return;
    }
    const runner = this.dataSource.createQueryRunner();
    let acquired = false;
    try {
      await runner.connect();
      const rows = await runner.query("SELECT pg_try_advisory_lock_shared(hashtext('sgc_backup_write_gate')) AS locked");
      acquired = rows[0]?.locked === true;
      if (!acquired) {
        await runner.release();
        res.status(503).json({ message: 'Las escrituras están pausadas temporalmente por un respaldo' });
        return;
      }
      let released = false;
      const release = async () => {
        if (released) return;
        released = true;
        try { await runner.query("SELECT pg_advisory_unlock_shared(hashtext('sgc_backup_write_gate'))"); }
        catch { this.logger.warn('No se pudo liberar el bloqueo de escritura; se cerrará la conexión'); }
        finally { try { await runner.release(); } catch { /* La conexión ya está cerrada. */ } }
      };
      res.once('finish', () => { void release(); });
      res.once('close', () => { void release(); });
      next();
    } catch {
      try {
        if (acquired) await runner.query("SELECT pg_advisory_unlock_shared(hashtext('sgc_backup_write_gate'))");
        await runner.release();
      } catch { /* La conexión cerrada libera su bloqueo. */ }
      res.status(503).json({ message: 'No se pudo verificar la pausa de escrituras' });
    }
  }
}
