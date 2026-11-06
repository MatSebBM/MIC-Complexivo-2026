import {
  ForbiddenException,
  Injectable,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { OAuth2Client } from 'google-auth-library';
import { randomBytes } from 'node:crypto';
import { UsersService } from '../users/users.service.js';
import { LoginDto } from './dto/login.dto/login.dto.js';
import { GoogleLoginDto } from './dto/google-login.dto/google-login.dto.js';
import { JwtPayload } from './interfaces/jwt-payload/jwt-payload.interface.js';

@Injectable()
export class AuthService implements OnModuleInit {
  private dummyHash = '';

  constructor(
    private readonly usersService: UsersService,

    private readonly jwtService: JwtService,

    private readonly configService: ConfigService,
  ) {}

  async onModuleInit(): Promise<void> {
    /*
     * Hash ficticio para reducir
     * diferencias temporales entre:
     *
     * usuario inexistente
     * contraseña incorrecta.
     */
    this.dummyHash = await argon2.hash(randomBytes(32).toString('hex'), {
      type: argon2.argon2id,
    });
  }

  async login(dto: LoginDto) {
    const user = await this.usersService.findForAuthentication(dto.identifier);

    /*
     * Aunque no exista el usuario,
     * ejecutamos argon2.verify()
     * contra un hash ficticio.
     */
    const hash = user?.passwordHash ?? this.dummyHash;

    const validPassword = await argon2.verify(hash, dto.password);

    if (!user || !validPassword) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    /*
     * IMPORTANTE:
     *
     * El JWT solamente identifica
     * al usuario.
     *
     * NO almacena roles.
     */
    const payload: JwtPayload = {
      sub: user.id,
      username: user.username,
      tokenVersion: user.tokenVersion,
      typ: 'access',
    };

    const accessToken = await this.jwtService.signAsync(payload);

    /*
     * Los roles que retornamos al cliente
     * también salen de PostgreSQL.
     */
    const currentUser = await this.usersService.findActiveWithRoles(user.id);

    const roles =
      currentUser?.userRoles

        ?.filter((userRole) => userRole.estado && userRole.role?.estado)

        .map((userRole) => userRole.role.rol) ?? [];

    return {
      accessToken,

      tokenType: 'Bearer',

      expiresIn:
        this.configService.get<number>('JWT_EXPIRES_IN_SECONDS') ?? 900,

      user: {
        id: user.id,

        username: user.username,

        email: user.email,

        roles: [...new Set(roles)],
      },
    };
  }

  async loginWithGoogle(dto: GoogleLoginDto) {
    const googleClientId = this.configService.get<string>('GOOGLE_CLIENT_ID');
    if (!googleClientId) {
      throw new UnauthorizedException(
        'Google OAuth no está configurado en el servidor',
      );
    }

    const client = new OAuth2Client(googleClientId);

    let ticket;
    try {
      ticket = await client.verifyIdToken({
        idToken: dto.credential,
        audience: googleClientId,
      });
    } catch {
      throw new UnauthorizedException('Token de Google inválido o expirado');
    }

    const payload = ticket.getPayload();
    if (!payload || !payload.email) {
      throw new UnauthorizedException(
        'No se pudo verificar la identidad de Google',
      );
    }

    if (!payload.email_verified) {
      throw new UnauthorizedException(
        'El correo de Google debe estar verificado',
      );
    }

    const googleId = payload.sub;
    const email = payload.email.toLowerCase();

    // Política Estricta: Solo usuarios registrados previamente en el condominio
    const user = await this.usersService.findByGoogleIdOrEmail(googleId, email);

    if (!user) {
      throw new ForbiddenException(
        `El correo de Google (${email}) no está registrado como copropietario o personal del condominio. Por favor contacte a la administración.`,
      );
    }

    // Vincular google_id si aún no estaba asignado
    if (!user.googleId) {
      await this.usersService.linkGoogleAccount(user.id, googleId);
    }

    // Emitir JWT interno del condominio
    const jwtPayload: JwtPayload = {
      sub: user.id,
      username: user.username,
      tokenVersion: user.tokenVersion,
      typ: 'access',
    };

    const accessToken = await this.jwtService.signAsync(jwtPayload);

    const currentUser = await this.usersService.findActiveWithRoles(user.id);

    const roles =
      currentUser?.userRoles
        ?.filter((userRole) => userRole.estado && userRole.role?.estado)
        .map((userRole) => userRole.role.rol) ?? [];

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn:
        this.configService.get<number>('JWT_EXPIRES_IN_SECONDS') ?? 900,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        roles: [...new Set(roles)],
      },
    };
  }

  async logout(userId: string): Promise<void> {
    await this.usersService.incrementTokenVersion(userId);
  }
}
