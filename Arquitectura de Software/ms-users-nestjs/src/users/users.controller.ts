import {
  Body,
  Controller,
  Delete,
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
    return this.usersService.create(dto);
  }

  @Get()
  @Roles('ADMIN', 'OPERADOR', 'PRESIDENTE', 'SECRETARIO')
  findAll(
    @Query()
    pagination: PaginationQueryDto,
  ) {
    return this.usersService.findAll(pagination);
  }

  @Get('conjunto/:conjuntoId')
  @Roles('ADMIN', 'PRESIDENTE', 'SECRETARIO')
  findByConjunto(
    @Param('conjuntoId', ParseIntPipe)
    conjuntoId: number,
  ) {
    return this.usersService.findUsersByConjunto(conjuntoId);
  }

  @Post(':id/roles/assign')
  @Roles('ADMIN', 'PRESIDENTE')
  assignRole(
    @Param('id', new ParseUUIDPipe({ version: '4' }))
    id: string,
    @Body()
    dto: AssignRoleDto,
    @CurrentUser()
    currentUser: AuthenticatedUser,
  ) {
    return this.usersService.assignConjuntoRole(
      id,
      dto.conjuntoId,
      dto.roleName,
      currentUser.userId,
    );
  }

  @Post(':id/roles/revoke')
  @Roles('ADMIN', 'PRESIDENTE')
  revokeRole(
    @Param('id', new ParseUUIDPipe({ version: '4' }))
    id: string,
    @Body()
    dto: RevokeRoleDto,
    @CurrentUser()
    currentUser: AuthenticatedUser,
  ) {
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
    return this.usersService.deactivateUserWithReason(
      id,
      dto.motivo,
      currentUser.userId,
    );
  }

  @Get('cedula/:cedula')
  @Roles('ADMIN', 'OPERADOR', 'PRESIDENTE', 'SECRETARIO')
  findByCedula(
    @Param('cedula', CedulaPipe)
    cedula: string,
  ) {
    return this.usersService.findByCedula(cedula);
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
    return this.usersService.findOne(id);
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
    await this.usersService.remove(id);
  }
}
