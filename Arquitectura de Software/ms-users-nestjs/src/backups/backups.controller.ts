import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { BackupsService } from './backups.service.js';
import { Roles } from '../auth/decorators/roles/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user/authenticated-user.interface.js';

@Controller('backups')
export class BackupsController {
  constructor(private readonly backupsService: BackupsService) {}

  /*
   * Generar copia coherente completa por conjunto (RF-84)
   * Restringido exclusivamente a Administrador y Presidente
   */
  @Post('export')
  @Roles('ADMIN')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  @Throttle({
    default: {
      limit: 5,
      ttl: 60_000,
    },
  })
  async exportBackup(
    @Body('conjuntoId', ParseIntPipe)
    conjuntoId: number,
    @CurrentUser() currentUser: AuthenticatedUser,
    @Headers('authorization') authorization?: string,
  ) {
    this.requireScope(currentUser, conjuntoId);
    if (!authorization) throw new ForbiddenException('Se requiere el token de sesión para coordinar el respaldo');
    return this.backupsService.generateCoherentBackup(conjuntoId, currentUser.userId, authorization);
  }

  /*
   * Consultar estado del semáforo de pausa de escrituras
   */
  @Get('status/:conjuntoId')
  @Roles('ADMIN')
  getStatus(
    @Param('conjuntoId', ParseIntPipe)
    conjuntoId: number,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    this.requireScope(currentUser, conjuntoId);
    const isPaused = this.backupsService.isWritingPaused(conjuntoId);
    return {
      conjuntoId,
      writingPaused: isPaused,
      message: isPaused
        ? 'Escrituras pausadas temporalmente por generación de respaldo coherente'
        : 'Operación normal de lecturas y escrituras',
    };
  }

  /*
   * Verificar paquete de respaldo en entorno aislado sin sobrescribir DB
   * Restringido a Administrador y Presidente
   */
  @Post('verify-restore')
  @Roles('ADMIN')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  async verifyRestore(
    @Body() backupPackage: any,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    const conjuntoId = Number(backupPackage?.manifest?.conjunto_id);
    this.requireScope(currentUser, conjuntoId);
    return this.backupsService.verifyRestorePackage(backupPackage);
  }

  private requireScope(user: AuthenticatedUser, conjuntoId: number): void {
    if (!user.activeConjunto || user.activeConjunto.id !== conjuntoId) {
      throw new ForbiddenException('El conjunto solicitado no corresponde a la sesión activa');
    }
  }
}
