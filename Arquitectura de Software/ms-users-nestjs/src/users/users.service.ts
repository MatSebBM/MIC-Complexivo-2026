import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { IsNull, QueryFailedError, Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import * as argon2 from 'argon2';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { User } from './entities/user.entity.js';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto/pagination-query.dto.js';

function isUniqueViolation(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) {
    return false;
  }

  const driverError = error.driverError as {
    code?: string;
  };

  return driverError?.code === '23505';
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
  ) {}

  async create(dto: CreateUserDto): Promise<User> {
    //0603977224
    const { password, ...data } = dto;

    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
    });

    const user = this.usersRepository.create({
      ...data,
      passwordHash,
    });

    try {
      const saved = await this.usersRepository.save(user);
      return this.findOne(saved.id);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'Los datos del usuario entran en conflicto con un registro existente',
        );
      }
      throw error;
    }
  }

  async findAll(pagination: PaginationQueryDto) {
    const { page, limit } = pagination;

    const [data, total] = await this.usersRepository.findAndCount({
      relations: {
        userRoles: {
          role: true,
        },
      },

      skip: (page - 1) * limit,

      take: limit,

      order: {
        fechaCreacion: 'DESC',
      },
    });

    return {
      data,

      meta: {
        page,
        limit,
        total,

        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string): Promise<User> {
    const user = await this.usersRepository.findOne({
      where: {
        id,
      },

      relations: {
        userRoles: {
          role: true,
        },
      },
    });

    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }
    return user;
  }

  async findByCedula(cedula: string): Promise<User> {
    const user = await this.usersRepository.findOne({
      where: {
        cedula,
      },

      relations: {
        userRoles: {
          role: true,
        },
      },
    });

    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    return user;
  }

  async exists(id: string): Promise<boolean> {
    return this.usersRepository.exists({
      where: {
        id,
      },
    });
  }

  async update(id: string, dto: UpdateUserDto): Promise<User> {
    const user = await this.usersRepository.findOneBy({
      id,
    });

    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    const { password, ...data } = dto;

    Object.assign(user, data);

    if (password) {
      user.passwordHash = await argon2.hash(password, {
        type: argon2.argon2id,
      });
    }

    try {
      await this.usersRepository.save(user);
      return this.findOne(id);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'Los datos del usuario entran en conflicto con un registro existente',
        );
      }
      throw error;
    }
  }

  async remove(id: string): Promise<void> {
    const result = await this.usersRepository.softDelete(id);
    if (!result.affected) {
      throw new NotFoundException('Usuario no encontrado');
    }
  }

  async findForAuthentication(identifier: string): Promise<User | null> {
    const normalized = identifier.trim().toLowerCase();

    return (
      this.usersRepository
        .createQueryBuilder('user')

        /*
         * passwordHash tiene:
         *
         * select: false
         *
         * por eso se solicita explícitamente.
         */
        .addSelect('user.passwordHash')

        .where(
          `
        (
          LOWER(user.username) = :identifier
          OR
          LOWER(user.email) = :identifier
        )
      `,
          {
            identifier: normalized,
          },
        )

        .andWhere('user.estado = :estado', {
          estado: true,
        })

        .andWhere('user.fechaEliminacion IS NULL')

        .getOne()
    );
  }

  async findForAuthenticationById(id: string): Promise<User | null> {
    return this.usersRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.id = :id', { id })
      .andWhere('user.estado = :estado', { estado: true })
      .andWhere('user.fechaEliminacion IS NULL')
      .getOne();
  }

  async updatePassword(id: string, passwordHash: string): Promise<void> {
    await this.usersRepository.update(
      { id },
      { passwordHash, fechaActualizacion: new Date() },
    );
  }

  async findByGoogleIdOrEmail(
    googleId: string,
    email: string,
  ): Promise<User | null> {
    const normalizedEmail = email.trim().toLowerCase();

    return this.usersRepository
      .createQueryBuilder('user')
      .where(
        '(user.googleId = :googleId OR LOWER(user.email) = :email)',
        {
          googleId,
          email: normalizedEmail,
        },
      )
      .andWhere('user.estado = :estado', {
        estado: true,
      })
      .andWhere('user.fechaEliminacion IS NULL')
      .getOne();
  }

  async linkGoogleAccount(userId: string, googleId: string): Promise<void> {
    await this.usersRepository.update(
      { id: userId },
      { googleId, authProvider: 'GOOGLE' },
    );
  }

  async findActiveWithRoles(id: string): Promise<User | null> {
    return this.usersRepository
      .createQueryBuilder('user')

      .leftJoinAndSelect(
        'user.userRoles',
        'userRole',
        `
        userRole.estado = :userRoleActive
      `,
        {
          userRoleActive: true,
        },
      )

      .leftJoinAndSelect(
        'userRole.role',
        'role',
        `
        role.estado = :roleActive
        AND role.fechaEliminacion IS NULL
      `,
        {
          roleActive: true,
        },
      )

      .where('user.id = :id', {
        id,
      })

      .andWhere('user.estado = :userActive', {
        userActive: true,
      })

      .andWhere('user.fechaEliminacion IS NULL')

      .getOne();
  }

  async findUserConjuntos(userId: string) {
    const records = await this.usersRepository.query(
      `SELECT c.id as conjunto_id, c.nombre as conjunto_nombre, c.codigo as conjunto_codigo, r.rol as rol
       FROM user_conjunto_roles ucr
       JOIN conjuntos c ON c.id = ucr.conjunto_id AND c.estado = TRUE
       JOIN roles r ON r.id = ucr.role_id AND r.estado = TRUE
       WHERE ucr.user_id = $1 AND ucr.estado = TRUE`,
      [userId],
    );
    return records.map((rec: any) => ({
      id: Number(rec.conjunto_id),
      nombre: rec.conjunto_nombre,
      codigo: rec.conjunto_codigo,
      rol: rec.rol,
    }));
  }

  async findUserMembershipInConjunto(userId: string, conjuntoId: number) {
    const records = await this.usersRepository.query(
      `SELECT c.id as conjunto_id, c.nombre as conjunto_nombre, c.codigo as conjunto_codigo, r.rol as rol
       FROM user_conjunto_roles ucr
       JOIN conjuntos c ON c.id = ucr.conjunto_id AND c.estado = TRUE
       JOIN roles r ON r.id = ucr.role_id AND r.estado = TRUE
       WHERE ucr.user_id = $1 AND ucr.conjunto_id = $2 AND ucr.estado = TRUE
       LIMIT 1`,
      [userId, conjuntoId],
    );
    if (!records || records.length === 0) return null;
    const rec = records[0];
    return {
      id: Number(rec.conjunto_id),
      nombre: rec.conjunto_nombre,
      codigo: rec.conjunto_codigo,
      rol: rec.rol,
    };
  }

  async findUsersByConjunto(conjuntoId: number) {
    const users = await this.usersRepository.query(
      `SELECT u.id, u.cedula, u.nombres, u.apellidos, u.username, u.email, u.telefono, u.estado,
              ucr.id as asignacion_id, r.rol, ucr.estado as asignacion_estado,
              ucr.fecha_asignacion, ucr.fecha_baja, ucr.motivo_baja
       FROM user_conjunto_roles ucr
       JOIN users u ON u.id = ucr.user_id AND u.fecha_eliminacion IS NULL
       JOIN roles r ON r.id = ucr.role_id
       WHERE ucr.conjunto_id = $1
       ORDER BY u.apellidos ASC, u.nombres ASC`,
      [conjuntoId],
    );
    return users.map((u: any) => ({
      id: u.id,
      cedula: u.cedula,
      nombres: u.nombres,
      apellidos: u.apellidos,
      username: u.username,
      email: u.email,
      telefono: u.telefono,
      estado: u.estado,
      asignacionId: u.asignacion_id,
      rol: u.rol,
      asignacionEstado: u.asignacion_estado,
      fechaAsignacion: u.fecha_asignacion,
      fechaBaja: u.fecha_baja,
      motivoBaja: u.motivo_baja,
    }));
  }

  async assignConjuntoRole(
    userId: string,
    conjuntoId: number,
    roleName: string,
    assignedBy: string,
  ) {
    const roleRows = await this.usersRepository.query(
      `SELECT id FROM roles WHERE rol = $1 LIMIT 1`,
      [roleName.toUpperCase().trim()],
    );
    if (!roleRows || roleRows.length === 0) {
      throw new NotFoundException(`Rol '${roleName}' no existe`);
    }
    const roleId = roleRows[0].id;

    await this.usersRepository.query(
      `INSERT INTO user_conjunto_roles (user_id, conjunto_id, role_id, estado, fecha_asignacion, asignado_por, fecha_baja, motivo_baja, baja_por)
       VALUES ($1, $2, $3, TRUE, NOW(), $4, NULL, NULL, NULL)
       ON CONFLICT (user_id, conjunto_id, role_id)
       DO UPDATE SET estado = TRUE, fecha_asignacion = NOW(), asignado_por = $4, fecha_baja = NULL, motivo_baja = NULL, baja_por = NULL`,
      [userId, conjuntoId, roleId, assignedBy],
    );

    return { success: true, message: `Rol ${roleName} asignado correctamente en el conjunto ${conjuntoId}` };
  }

  async revokeConjuntoRole(
    userId: string,
    conjuntoId: number,
    roleName: string,
    motivo: string,
    revokedBy: string,
  ) {
    const roleRows = await this.usersRepository.query(
      `SELECT id FROM roles WHERE rol = $1 LIMIT 1`,
      [roleName.toUpperCase().trim()],
    );
    if (!roleRows || roleRows.length === 0) {
      throw new NotFoundException(`Rol '${roleName}' no existe`);
    }
    const roleId = roleRows[0].id;

    const res = await this.usersRepository.query(
      `UPDATE user_conjunto_roles
       SET estado = FALSE, fecha_baja = NOW(), motivo_baja = $4, baja_por = $5
       WHERE user_id = $1 AND conjunto_id = $2 AND role_id = $3 AND estado = TRUE`,
      [userId, conjuntoId, roleId, motivo, revokedBy],
    );

    // Invalida inmediatamente sesiones activas del usuario (RN-17 / revocación segura)
    await this.incrementTokenVersion(userId);

    return { success: true, message: `Rol ${roleName} revocado correctamente en el conjunto ${conjuntoId}` };
  }

  async deactivateUserWithReason(
    userId: string,
    motivo: string,
    deactivatedBy: string,
  ) {
    const user = await this.findOne(userId);
    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    await this.usersRepository.query(
      `UPDATE users
       SET estado = FALSE, fecha_eliminacion = NOW(), fecha_actualizacion = NOW()
       WHERE id = $1`,
      [userId],
    );

    // Dar de baja todas las asignaciones activas en conjuntos
    await this.usersRepository.query(
      `UPDATE user_conjunto_roles
       SET estado = FALSE, fecha_baja = NOW(), motivo_baja = $2, baja_por = $3
       WHERE user_id = $1 AND estado = TRUE`,
      [userId, motivo, deactivatedBy],
    );

    // Invalidar sesiones activas
    await this.incrementTokenVersion(userId);

    return { success: true, message: `Usuario ${user.username} desactivado correctamente` };
  }

  async incrementTokenVersion(userId: string): Promise<void> {
    const result = await this.usersRepository.increment(
      {
        id: userId,

        estado: true,

        fechaEliminacion: IsNull(),
      },
      'tokenVersion',
      1,
    );

    if (!result.affected) {
      throw new NotFoundException('Usuario no encontrado');
    }
  }
}
