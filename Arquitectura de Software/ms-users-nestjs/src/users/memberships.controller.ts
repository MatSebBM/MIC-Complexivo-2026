import { Body, Controller, ForbiddenException, HttpCode, HttpStatus, Param, ParseIntPipe, Post } from '@nestjs/common';
import { Roles } from '../auth/decorators/roles/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user/authenticated-user.interface.js';
import { AddMembershipDto } from './dto/add-membership.dto.js';
import { MembershipService } from './membership.service.js';

@Controller('users')
export class MembershipsController {
  constructor(private readonly membershipService: MembershipService) {}

  @Post('conjunto/:conjuntoId/membership')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.CREATED)
  async addMembership(
    @Param('conjuntoId', ParseIntPipe) conjuntoId: number,
    @Body() dto: AddMembershipDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    if (!currentUser.activeConjunto || currentUser.activeConjunto.id !== conjuntoId) {
      throw new ForbiddenException('El conjunto solicitado no corresponde a la sesión activa');
    }
    return this.membershipService.addRole(dto.userId, conjuntoId, dto.roleName, currentUser.userId);
  }
}
