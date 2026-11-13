import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  ServiceUnavailableException,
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
  @Roles('ADMIN', 'PRESIDENTE')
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
    @CurrentUser()
    currentUser: AuthenticatedUser,
  ) {
    throw new ServiceUnavailableException(
      'La generación de respaldos está deshabilitada hasta garantizar una copia completa y coherente',
    );
  }

  /*
   * Consultar estado del semáforo de pausa de escrituras
   */
  @Get('status/:conjuntoId')
  @Roles('ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO')
  getStatus(
    @Param('conjuntoId', ParseIntPipe)
    conjuntoId: number,
  ) {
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
  @Roles('ADMIN', 'PRESIDENTE')
  @HttpCode(HttpStatus.OK)
  async verifyRestore(@Body() backupPackage: any) {
    return this.backupsService.verifyRestorePackage(backupPackage);
  }
}
