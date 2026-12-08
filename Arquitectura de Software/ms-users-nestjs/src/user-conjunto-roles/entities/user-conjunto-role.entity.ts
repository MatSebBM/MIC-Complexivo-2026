import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { User } from '../../users/entities/user.entity.js';
import { Role } from '../../roles/entities/role.entity.js';
import { Conjunto } from '../../conjuntos/entities/conjunto.entity.js';

@Entity({
  name: 'user_conjunto_roles',
})
@Index('IDX_ucr_user_conjunto', ['userId', 'conjuntoId', 'estado'])
export class UserConjuntoRole {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({
    name: 'user_id',
    type: 'uuid',
  })
  userId!: string;

  @Column({
    name: 'conjunto_id',
    type: 'int',
  })
  conjuntoId!: number;

  @Column({
    name: 'role_id',
    type: 'uuid',
  })
  roleId!: string;

  @ManyToOne(() => User, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({
    name: 'user_id',
  })
  user!: Relation<User>;

  @ManyToOne(() => Conjunto, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({
    name: 'conjunto_id',
  })
  conjunto!: Relation<Conjunto>;

  @ManyToOne(() => Role, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({
    name: 'role_id',
  })
  role!: Relation<Role>;

  @Column({
    type: 'boolean',
    default: true,
  })
  estado!: boolean;

  @CreateDateColumn({
    name: 'fecha_asignacion',
    type: 'timestamp',
  })
  fechaAsignacion!: Date;

  @Column({
    name: 'asignado_por',
    type: 'uuid',
    nullable: true,
  })
  asignadoPor?: string;

  @Column({
    name: 'fecha_baja',
    type: 'timestamp',
    nullable: true,
  })
  fechaBaja?: Date;

  @Column({
    name: 'motivo_baja',
    type: 'text',
    nullable: true,
  })
  motivoBaja?: string;

  @Column({
    name: 'baja_por',
    type: 'uuid',
    nullable: true,
  })
  bajaPor?: string;
}

