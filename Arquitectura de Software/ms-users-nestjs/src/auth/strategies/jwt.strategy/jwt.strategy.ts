import { Injectable, UnauthorizedException } from '@nestjs/common';

import { ConfigService } from '@nestjs/config';

import { PassportStrategy } from '@nestjs/passport';

import { ExtractJwt, Strategy } from 'passport-jwt';
import { JwtPayload } from '../../interfaces/jwt-payload/jwt-payload.interface.js';
import { AuthenticatedUser } from '../../interfaces/authenticated-user/authenticated-user.interface.js';
import { UsersService } from '../../../users/users.service.js';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    configService: ConfigService,

    private readonly usersService: UsersService,
  ) {
    super({
      /*
       * Authorization:
       * Bearer eyJ...
       */
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),

      ignoreExpiration: false,

      secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),

      issuer: configService.getOrThrow<string>('JWT_ISSUER'),

      audience: configService.getOrThrow<string>('JWT_AUDIENCE'),

      algorithms: ['HS256'],
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    /*
     * Solamente aceptamos
     * access tokens.
     */
    if (payload.typ !== 'access') {
      throw new UnauthorizedException('Token inválido');
    }

    /*
     * Consultamos PostgreSQL.
     *
     * Aquí obtenemos:
     *
     * users
     *   ↓
     * user_roles
     *   ↓
     * roles
     */
    const user = await this.usersService.findActiveWithRoles(payload.sub);

    if (!user) {
      throw new UnauthorizedException('Usuario no autorizado');
    }

    /*
     * Verificación de cierre de sesión.
     *
     * JWT viejo:
     * tokenVersion = 0
     *
     * PostgreSQL después del logout:
     * tokenVersion = 1
     */
    if (payload.tokenVersion !== user.tokenVersion) {
      throw new UnauthorizedException('La sesión ha expirado');
    }

    /*
     * Roles y Pertenencia por Conjunto (RF-82 Multitenancy)
     */
    let activeConjunto = null;
    let roles: string[] = [];

    if (payload.conjuntoId) {
      const membership = await this.usersService.findUserMembershipInConjunto(
        user.id,
        payload.conjuntoId,
      );
      if (membership) {
        activeConjunto = membership;
        roles = [membership.rol];
      }
    }

    const conjuntos = await this.usersService.findUserConjuntos(user.id);

    if (!activeConjunto && conjuntos.length > 0) {
      activeConjunto = conjuntos[0];
      roles = [activeConjunto.rol];
    } else if (!activeConjunto) {
      roles =
        user.userRoles
          ?.filter(
            (userRole) =>
              userRole.estado &&
              userRole.role !== undefined &&
              userRole.role !== null &&
              userRole.role.estado,
          )
          .map((userRole) => userRole.role.rol) ?? [];
    }

    return {
      userId: user.id,
      username: user.username,
      email: user.email,
      roles: [...new Set(roles)],
      activeConjunto,
      conjuntos,
    };
  }
}
