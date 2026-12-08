import { IsInt, IsString, Min, MinLength } from 'class-validator';

export class RevokeRoleDto {
  @IsInt()
  @Min(1)
  conjuntoId!: number;

  @IsString()
  roleName!: string;

  @IsString()
  @MinLength(5)
  motivo!: string;
}

