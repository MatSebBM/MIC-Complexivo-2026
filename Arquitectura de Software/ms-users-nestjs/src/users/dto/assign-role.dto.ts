import { IsIn, IsInt, Min } from 'class-validator';

export class AssignRoleDto {
  @IsInt()
  @Min(1)
  conjuntoId!: number;

  @IsIn(['ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO', 'RESIDENTE'])
  roleName!: string;
}

