import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';

import { Throttle } from '@nestjs/throttler';
import { CreateConjuntoUserDto } from './dto/create-conjunto-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { AssignRoleDto } from './dto/assign-role.dto.js';
import { RevokeRoleDto } from './dto/revoke-role.dto.js';
import { DeactivateUserDto } from './dto/deactivate-user.dto.js';
import { UsersService } from './users.service.js';
import { CedulaPipe } from '../common/pipes/cedula/cedula.pipe.js';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto/pagination-query.dto.js';
import { Roles } from '../auth/decorators/roles/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user/authenticated-user.interface.js';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  private requireScope(user: AuthenticatedUser, conjuntoId: number): void {
    if (!user.activeConjunto || user.activeConjunto.id !== conjuntoId) {
      throw new ForbiddenException('El conjunto solicitado no corresponde a la sesión');
    }
  }

  private async requireTarget(user: AuthenticatedUser, id: string): Promise<void> {
    if (!user.activeConjunto || !(await this.usersService.findUserMembershipInConjunto(id, user.activeConjunto.id))) {
      throw new ForbiddenException('El usuario no pertenece al conjunto activo');
    }
  }

  @Post()
  @Roles('ADMIN')
  @Throttle({
    default: {
      limit: 10,
      ttl: 60_000,
    },
  })
  create(
    @Body()
    dto: CreateConjuntoUserDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    if (!currentUser.activeConjunto) throw new ForbiddenException('No hay conjunto activo');
    return this.usersService.createInConjunto(dto, currentUser.activeConjunto.id, currentUser.userId);
  }

  @Get()
  @Roles('ADMIN', 'OPERADOR', 'PRESIDENTE', 'SECRETARIO')
  findAll(
    @Query()
    pagination: PaginationQueryDto,
  ) {
    throw new ForbiddenException('Use el listado del conjunto activo');
  }

  @Get('conjunto/:conjuntoId')
  @Roles('ADMIN', 'PRESIDENTE', 'SECRETARIO')
  findByConjunto(
    @Param('conjuntoId', ParseIntPipe)
    conjuntoId: number,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    this.requireScope(currentUser, conjuntoId);
    return this.usersService.findUsersByConjunto(conjuntoId);
  }

  @Post(':id/roles/assign')
  @Roles('ADMIN')
  async assignRole(
    @Param('id', new ParseUUIDPipe({ version: '4' }))
    id: string,
    @Body()
    dto: AssignRoleDto,
    @CurrentUser()
    currentUser: AuthenticatedUser,
  ) {
    this.requireScope(currentUser, dto.conjuntoId);
    if (!(await this.usersService.hasConjuntoHistory(id, dto.conjuntoId))) {
      throw new ForbiddenException('El usuario no tiene historial en el conjunto activo');
    }
    return this.usersService.assignConjuntoRole(
      id,
      dto.conjuntoId,
      dto.roleName,
      currentUser.userId,
    );
  }

  @Post(':id/roles/revoke')
  @Roles('ADMIN')
  async revokeRole(
    @Param('id', new ParseUUIDPipe({ version: '4' }))
    id: string,
    @Body()
    dto: RevokeRoleDto,
    @CurrentUser()
    currentUser: AuthenticatedUser,
  ) {
    this.requireScope(currentUser, dto.conjuntoId);
    await this.requireTarget(currentUser, id);
    return this.usersService.revokeConjuntoRole(
      id,
      dto.conjuntoId,
      dto.roleName,
      dto.motivo,
      currentUser.userId,
    );
  }

  @Post(':id/deactivate')
  @Roles('ADMIN')
  async deactivate(
    @Param('id', new ParseUUIDPipe({ version: '4' }))
    id: string,
    @Body()
    dto: DeactivateUserDto,
    @CurrentUser()
    currentUser: AuthenticatedUser,
  ) {
    if (!currentUser.activeConjunto) throw new ForbiddenException('No hay conjunto activo');
    await this.requireTarget(currentUser, id);
    await this.usersService.deactivateMembership(id, currentUser.activeConjunto.id, dto.motivo, currentUser.userId);
    return { success: true, message: 'Pertenencia desactivada' };
  }

  @Get('cedula/:cedula')
  @Roles('ADMIN', 'OPERADOR', 'PRESIDENTE', 'SECRETARIO')
  findByCedula(
    @Param('cedula', CedulaPipe)
    cedula: string,
  ) {
    throw new ForbiddenException('Consulta global temporalmente deshabilitada');
  }

  @Get(':id')
  @Roles('ADMIN', 'OPERADOR', 'PRESIDENTE', 'SECRETARIO')
  findOne(
    @Param(
      'id',
      new ParseUUIDPipe({
        version: '4',
      }),
    )
    id: string,
  ) {
    throw new ForbiddenException('Consulta global temporalmente deshabilitada');
  }

  @Patch(':id')
  @Roles('ADMIN')
  async update(
    @Param(
      'id',
      new ParseUUIDPipe({
        version: '4',
      }),
    )
    id: string,

    @Body()
    dto: UpdateUserDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    await this.requireTarget(currentUser, id);
    await this.usersService.assertOnlyConjunto(id, currentUser.activeConjunto!.id);
    return this.usersService.update(id, dto);
  }

  @Delete(':id')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param(
      'id',
      new ParseUUIDPipe({
        version: '4',
      }),
    )
    id: string,
  ): Promise<void> {
    throw new ForbiddenException('Eliminación global deshabilitada');
  }
}
