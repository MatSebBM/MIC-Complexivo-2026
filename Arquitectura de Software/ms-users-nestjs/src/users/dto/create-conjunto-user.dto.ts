import { IsIn } from 'class-validator';
import { CreateUserDto } from './create-user.dto.js';

export class CreateConjuntoUserDto extends CreateUserDto {
  @IsIn(['ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO', 'RESIDENTE'])
  roleName!: string;
}
