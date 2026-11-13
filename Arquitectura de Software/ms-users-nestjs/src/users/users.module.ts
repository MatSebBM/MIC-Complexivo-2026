import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './entities/user.entity.js';
import { UserRole } from '../user-roles/entities/user-role.entity.js';
import { Role } from '../roles/entities/role.entity.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';
import { MembershipService } from './membership.service.js';
import { MembershipsController } from './memberships.controller.js';

@Module({
  imports: [TypeOrmModule.forFeature([User, UserRole, Role])],
  controllers: [UsersController, MembershipsController],
  providers: [UsersService, MembershipService],
  exports: [UsersService],
})
export class UsersModule {}
