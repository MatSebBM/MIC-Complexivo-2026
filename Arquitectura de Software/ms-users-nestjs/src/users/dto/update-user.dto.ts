import { OmitType, PartialType } from '@nestjs/mapped-types';
import { CreateUserDto } from './create-user.dto.js';

// Contraseñas y estado tienen operaciones explícitas de seguridad.
export class UpdateUserDto extends PartialType(
  OmitType(CreateUserDto, ['cedula', 'password', 'estado'] as const),
) {}
