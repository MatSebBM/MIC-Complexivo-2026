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
import { CreateUserDto } from './dto/create-user.dto.js';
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
    dto: CreateUserDto,
  ) {
    throw new ForbiddenException('Creación de usuarios temporalmente deshabilitada hasta aplicar aislamiento por conjunto');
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
  @Roles('ADMIN', 'PRESIDENTE')
  async assignRole(
    @Param('id', new ParseUUIDPipe({ version: '4' }))
    id: string,
    @Body()
    dto: AssignRoleDto,
    @CurrentUser()
    currentUser: AuthenticatedUser,
  ) {
    this.requireScope(currentUser, dto.conjuntoId);
    await this.requireTarget(currentUser, id);
    return this.usersService.assignConjuntoRole(
      id,
      dto.conjuntoId,
      dto.roleName,
      currentUser.userId,
    );
  }

  @Post(':id/roles/revoke')
  @Roles('ADMIN', 'PRESIDENTE')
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
  deactivate(
    @Param('id', new ParseUUIDPipe({ version: '4' }))
    id: string,
    @Body()
    dto: DeactivateUserDto,
    @CurrentUser()
    currentUser: AuthenticatedUser,
  ) {
    throw new ForbiddenException('Desactivación global temporalmente deshabilitada');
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
  update(
    @Param(
      'id',
      new ParseUUIDPipe({
        version: '4',
      }),
    )
    id: string,

    @Body()
    dto: UpdateUserDto,
  ) {
    throw new ForbiddenException('Edición global temporalmente deshabilitada');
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
