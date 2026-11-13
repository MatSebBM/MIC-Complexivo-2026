import { IsString, MinLength } from 'class-validator';

export class DeactivateUserDto {
  @IsString()
  @MinLength(5)
  motivo!: string;
}

