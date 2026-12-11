import {
  BadRequestException,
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
import { ChangePasswordDto } from './dto/change-password.dto/change-password.dto.js';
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

  async getProfilePhoto(userId: string) {
    return { photo: await this.usersService.getProfilePhoto(userId) };
  }

  async deleteProfilePhoto(userId: string) {
    await this.usersService.deleteProfilePhoto(userId);
  }

  async updateProfilePhoto(userId: string, photo: unknown) {
    if (typeof photo !== 'string' || photo.length > 85000 || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(photo)) {
      throw new BadRequestException('Seleccione una imagen JPEG, PNG o WebP válida de hasta 64 KB.');
    }
    const [header, encoded] = photo.split(',');
    const bytes = Buffer.from(encoded, 'base64');
    const valid = header.includes('jpeg') ? bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))
      : header.includes('png') ? bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
      : bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP';
    if (!valid || bytes.length > 64000) throw new BadRequestException('La imagen no es válida o es demasiado grande.');
    await this.usersService.setProfilePhoto(userId, photo);
    return { photo };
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
    const conjuntos = await this.usersService.findUserConjuntos(user.id);
    const activeConjunto = conjuntos.length > 0 ? conjuntos[0] : null;

    if (!activeConjunto) {
      throw new ForbiddenException('El usuario no tiene una pertenencia activa a un conjunto');
    }
    const activeRole = activeConjunto.rol;

    const payload: JwtPayload = {
      sub: user.id,
      username: user.username,
      tokenVersion: user.tokenVersion,
      typ: 'access',
      conjuntoId: activeConjunto ? activeConjunto.id : undefined,
      activeRole,
    };

    const accessToken = await this.jwtService.signAsync(payload);

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn:
        this.configService.get<number>('JWT_EXPIRES_IN_SECONDS') ?? 3600,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        photoUrl: '/auth/photo',
        roles: activeConjunto.roles,
        activeConjunto,
        conjuntos,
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

    const conjuntos = await this.usersService.findUserConjuntos(user.id);
    const activeConjunto = conjuntos.length > 0 ? conjuntos[0] : null;

    if (!activeConjunto) {
      throw new ForbiddenException('El usuario no tiene una pertenencia activa a un conjunto');
    }
    const activeRole = activeConjunto.rol;

    // Emitir JWT interno del condominio
    const jwtPayload: JwtPayload = {
      sub: user.id,
      username: user.username,
      tokenVersion: user.tokenVersion,
      typ: 'access',
      conjuntoId: activeConjunto ? activeConjunto.id : undefined,
      activeRole,
    };

    const accessToken = await this.jwtService.signAsync(jwtPayload);

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn:
        this.configService.get<number>('JWT_EXPIRES_IN_SECONDS') ?? 3600,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        photoUrl: '/auth/photo',
        roles: activeConjunto.roles,
        activeConjunto,
        conjuntos,
      },
    };
  }

  async selectConjunto(userId: string, conjuntoId: number) {
    const membership = await this.usersService.findUserMembershipInConjunto(
      userId,
      conjuntoId,
    );
    if (!membership) {
      throw new ForbiddenException(
        `No cuenta con pertenencia activa en el conjunto seleccionado (ID ${conjuntoId}).`,
      );
    }

    const user = await this.usersService.findOne(userId);
    if (!user) {
      throw new UnauthorizedException('Usuario no encontrado');
    }

    const payload: JwtPayload = {
      sub: user.id,
      username: user.username,
      tokenVersion: user.tokenVersion,
      typ: 'access',
      conjuntoId: membership.id,
      activeRole: membership.rol,
    };

    const accessToken = await this.jwtService.signAsync(payload);
    const conjuntos = await this.usersService.findUserConjuntos(user.id);

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn:
        this.configService.get<number>('JWT_EXPIRES_IN_SECONDS') ?? 3600,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        photoUrl: '/auth/photo',
        roles: membership.roles,
        activeConjunto: membership,
        conjuntos,
      },
    };
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    if (dto.newPassword !== dto.confirmPassword) {
      throw new BadRequestException(
        'La nueva contraseña y su confirmación no coinciden.',
      );
    }

    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException(
        'La nueva contraseña debe ser diferente a la contraseña actual.',
      );
    }

    const user = await this.usersService.findForAuthenticationById(userId);
    if (!user) {
      throw new UnauthorizedException('Usuario no encontrado');
    }

    if (!user.passwordHash) {
      throw new BadRequestException(
        'Esta cuenta se autentica exclusivamente mediante Google OAuth. Para establecer una credencial local, contacte a la administración.',
      );
    }

    const isValid = await argon2.verify(user.passwordHash, dto.currentPassword);
    if (!isValid) {
      throw new UnauthorizedException(
        'La contraseña actual ingresada es incorrecta.',
      );
    }

    const newHash = await argon2.hash(dto.newPassword, {
      type: argon2.argon2id,
    });

    await this.usersService.updatePassword(userId, newHash);

    return {
      success: true,
      message:
        'Contraseña actualizada exitosamente. Todas las sesiones activas han sido invalidadas; por favor inicie sesión nuevamente.',
    };
  }

  async updateActiveConjunto(
    conjuntoId: number,
    body: { nombre?: unknown; direccion?: unknown },
  ) {
    const nombre = typeof body?.nombre === 'string' ? body.nombre.trim() : '';
    if (!nombre || nombre.length > 150) {
      throw new BadRequestException(
        'El nombre del conjunto es obligatorio y no debe superar 150 caracteres.',
      );
    }
    const direccion =
      typeof body?.direccion === 'string' && body.direccion.trim()
        ? body.direccion.trim()
        : null;
    return this.usersService.updateConjuntoMetadata(
      conjuntoId,
      nombre,
      direccion,
    );
  }

  async logout(userId: string): Promise<void> {
    await this.usersService.incrementTokenVersion(userId);
  }
}
