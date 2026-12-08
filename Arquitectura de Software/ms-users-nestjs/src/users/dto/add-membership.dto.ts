import { IsIn, IsUUID } from 'class-validator';

export class AddMembershipDto {
  @IsUUID('4')
  userId!: string;

  @IsIn(['ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO', 'RESIDENTE'])
  roleName!: string;
}
