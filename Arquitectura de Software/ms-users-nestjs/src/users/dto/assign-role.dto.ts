import { IsInt, IsString, Min } from 'class-validator';

export class AssignRoleDto {
  @IsInt()
  @Min(1)
  conjuntoId!: number;

  @IsString()
  roleName!: string;
}

