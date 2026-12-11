import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Put,
} from '@nestjs/common';

import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service.js';
import { Public } from './decorators/public/public.decorator.js';
import { Roles } from './decorators/roles/roles.decorator.js';
import { LoginDto } from './dto/login.dto/login.dto.js';
import { GoogleLoginDto } from './dto/google-login.dto/google-login.dto.js';
import { SelectConjuntoDto } from './dto/select-conjunto.dto/select-conjunto.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto/change-password.dto.js';
import { CurrentUser } from './decorators/current-user/current-user.decorator.js';
import type { AuthenticatedUser } from './interfaces/authenticated-user/authenticated-user.interface.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /*
   * Ruta pública.
   */
  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({
    default: {
      limit: 60,
      ttl: 60_000,
    },
  })
  login(
    @Body()
    dto: LoginDto,
  ) {
    return this.authService.login(dto);
  }

  /*
   * Ruta pública para autenticación federada con Google OAuth 2.0
   */
  @Public()
  @Post('google')
  @HttpCode(HttpStatus.OK)
  @Throttle({
    default: {
      limit: 60,
      ttl: 60_000,
    },
  })
  loginWithGoogle(
    @Body()
    dto: GoogleLoginDto,
  ) {
    return this.authService.loginWithGoogle(dto);
  }

  /*
   * Seleccionar conjunto habitacional activo (RF-82 Multitenancy)
   */
  @Post('select-conjunto')
  @HttpCode(HttpStatus.OK)
  selectConjunto(
    @CurrentUser()
    user: AuthenticatedUser,
    @Body()
    dto: SelectConjuntoDto,
  ) {
    return this.authService.selectConjunto(user.userId, dto.conjuntoId);
  }

  /*
   * Cambio seguro de contraseña solicitando la actual (RF-83)
   */
  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  changePassword(
    @CurrentUser()
    user: AuthenticatedUser,
    @Body()
    dto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(user.userId, dto);
  }

  /*
   * Requiere JWT.
   *
   * No requiere rol particular.
   */
  @SkipThrottle()
  @Get('me')
  me(
    @CurrentUser()
    user: AuthenticatedUser,
  ) {
    return user;
  }

  @SkipThrottle()
  @Get('photo')
  photo(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getProfilePhoto(user.userId);
  }

  @Delete('photo')
  @HttpCode(HttpStatus.NO_CONTENT)
  deletePhoto(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.deleteProfilePhoto(user.userId);
  }

  @Put('photo')
  updatePhoto(@CurrentUser() user: AuthenticatedUser, @Body() body: { photo: unknown }) {
    return this.authService.updateProfilePhoto(user.userId, body.photo);
  }

  @Roles('ADMIN')
  @Patch('active-conjunto')
  updateActiveConjunto(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { nombre?: unknown; direccion?: unknown },
  ) {
    if (!user.activeConjunto?.id) {
      throw new BadRequestException('No existe un conjunto activo seleccionado.');
    }
    return this.authService.updateActiveConjunto(user.activeConjunto.id, body);
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @CurrentUser()
    user: AuthenticatedUser,
  ): Promise<void> {
    await this.authService.logout(user.userId);
  }
}
