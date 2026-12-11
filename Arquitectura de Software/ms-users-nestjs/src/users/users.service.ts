import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { IsNull, QueryFailedError, Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import * as argon2 from 'argon2';
import { CreateUserDto } from './dto/create-user.dto.js';
import { CreateConjuntoUserDto } from './dto/create-conjunto-user.dto.js';
import { assertUniqueConjuntoRoleAvailable } from './membership.service.js';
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

  async getProfilePhoto(userId: string): Promise<string | null> {
    const rows: Array<{ image_data: string }> = await this.usersRepository.query('SELECT image_data FROM user_profile_photos WHERE user_id = $1', [userId]);
    return rows[0]?.image_data ?? null;
  }

  async deleteProfilePhoto(userId: string): Promise<void> {
    await this.usersRepository.query('DELETE FROM user_profile_photos WHERE user_id = $1', [userId]);
  }

  async setProfilePhoto(userId: string, image: string): Promise<void> {
    await this.usersRepository.query('INSERT INTO user_profile_photos (user_id, image_data) VALUES ($1, $2) ON CONFLICT (user_id) DO UPDATE SET image_data = EXCLUDED.image_data', [userId, image]);
  }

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

  async createInConjunto(dto: CreateConjuntoUserDto, conjuntoId: number, actorId: string): Promise<User> {
    const { password, roleName, estado, ...data } = dto;
    const normalizedRole = roleName.toUpperCase().trim();
    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
    try {
      const id = await this.usersRepository.manager.transaction(async (manager) => {
        const role = await manager.query('SELECT id FROM roles WHERE rol = $1 AND estado = TRUE AND fecha_eliminacion IS NULL', [normalizedRole]);
        if (!role.length) throw new NotFoundException('Rol no disponible');
        await assertUniqueConjuntoRoleAvailable(manager, conjuntoId, role[0].id, normalizedRole);
        const user = await manager.save(User, manager.create(User, { ...data, estado: true, passwordHash }));
        await manager.query(
          `INSERT INTO user_conjunto_roles (user_id, conjunto_id, role_id, asignado_por) VALUES ($1, $2, $3, $4)`,
          [user.id, conjuntoId, role[0].id, actorId],
        );
        return user.id;
      });
      return this.findOne(id);
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('Los datos del usuario ya están registrados');
      throw error;
    }
  }

  async assertOnlyConjunto(userId: string, conjuntoId: number): Promise<void> {
    const rows = await this.usersRepository.query(
      'SELECT 1 FROM user_conjunto_roles WHERE user_id = $1 AND conjunto_id <> $2 AND estado = TRUE LIMIT 1',
      [userId, conjuntoId],
    );
    if (rows.length) throw new ConflictException('El usuario también pertenece a otro conjunto; no se pueden modificar sus datos globales');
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

    Object.assign(user, dto);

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
    const result = await this.usersRepository.createQueryBuilder()
      .update(User)
      .set({ passwordHash, fechaActualizacion: new Date(), tokenVersion: () => '"token_version" + 1' })
      .where('id = :id AND estado = true AND fecha_eliminacion IS NULL', { id })
      .execute();
    if (!result.affected) throw new NotFoundException('Usuario no encontrado');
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

  async findUserConjuntos(userId: string): Promise<Array<{ id: number; nombre: string; codigo: string; rol: string; roles: string[] }>> {
    const records = await this.usersRepository.query(
      `SELECT c.id, c.nombre, c.codigo, array_agg(DISTINCT r.rol ORDER BY r.rol) AS roles
       FROM user_conjunto_roles ucr
       JOIN conjuntos c ON c.id = ucr.conjunto_id AND c.estado = TRUE
       JOIN roles r ON r.id = ucr.role_id AND r.estado = TRUE AND r.fecha_eliminacion IS NULL
       WHERE ucr.user_id = $1 AND ucr.estado = TRUE
       GROUP BY c.id, c.nombre, c.codigo ORDER BY c.id`,
      [userId],
    );
    return records.map((rec: { id: number; nombre: string; codigo: string; roles: string[] }) => ({
      id: Number(rec.id), nombre: rec.nombre, codigo: rec.codigo,
      rol: rec.roles[0], roles: rec.roles,
    }));
  }

  async findUserMembershipInConjunto(userId: string, conjuntoId: number) {
    const memberships = await this.findUserConjuntos(userId);
    return memberships.find((membership: { id: number }) => membership.id === conjuntoId) ?? null;
  }

  async updateConjuntoMetadata(
    conjuntoId: number,
    nombre: string,
    direccion?: string | null,
  ): Promise<{ id: number; nombre: string; direccion: string | null }> {
    const rows = await this.usersRepository.query(
      `UPDATE conjuntos
       SET nombre = $1,
           direccion = COALESCE($2, direccion),
           fecha_actualizacion = NOW()
       WHERE id = $3 AND estado = TRUE
       RETURNING id, nombre, direccion`,
      [nombre.trim(), direccion ? direccion.trim() : null, conjuntoId],
    );
    if (!rows.length) {
      throw new NotFoundException('Conjunto habitacional no encontrado');
    }
    return {
      id: Number(rows[0].id),
      nombre: rows[0].nombre,
      direccion: rows[0].direccion ?? null,
    };
  }

  async hasConjuntoHistory(userId: string, conjuntoId: number): Promise<boolean> {
    const records = await this.usersRepository.query(
      `SELECT 1 FROM user_conjunto_roles ucr JOIN users u ON u.id = ucr.user_id
       WHERE ucr.user_id = $1 AND ucr.conjunto_id = $2 AND u.estado = TRUE
       AND u.fecha_eliminacion IS NULL LIMIT 1`, [userId, conjuntoId],
    );
    return records.length > 0;
  }

  async findUsersByConjunto(conjuntoId: number) {
    const users = await this.usersRepository.query(
      `SELECT u.id, u.cedula, u.nombres, u.apellidos, u.username, u.email, u.telefono, u.estado, u.fecha_nacimiento,
              ucr.id as asignacion_id, r.rol, ucr.estado as asignacion_estado,
              ucr.fecha_asignacion, ucr.asignado_por, ucr.fecha_baja, ucr.motivo_baja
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
      fechaNacimiento: u.fecha_nacimiento,
      estado: u.estado,
      asignacionId: u.asignacion_id,
      rol: u.rol,
      asignacionEstado: u.asignacion_estado,
      fechaAsignacion: u.fecha_asignacion,
      asignadoPor: u.asignado_por,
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
    const normalizedRole = roleName.toUpperCase().trim();
    const roleRows = await this.usersRepository.query(
      `SELECT id FROM roles WHERE rol = $1 LIMIT 1`,
      [normalizedRole],
    );
    if (!roleRows || roleRows.length === 0) {
      throw new NotFoundException(`Rol '${roleName}' no existe`);
    }
    const roleId = roleRows[0].id;

    try {
      await this.usersRepository.manager.transaction(async (manager) => {
        await assertUniqueConjuntoRoleAvailable(manager, conjuntoId, roleId, normalizedRole, userId);
        await manager.query(
          `INSERT INTO user_conjunto_roles (user_id, conjunto_id, role_id, estado, fecha_asignacion, asignado_por)
           VALUES ($1, $2, $3, TRUE, NOW(), $4)`,
          [userId, conjuntoId, roleId, assignedBy],
        );
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('El rol ya está asignado');
      throw error;
    }

    return { success: true, message: `Rol ${normalizedRole} asignado correctamente en el conjunto ${conjuntoId}` };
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

    await this.usersRepository.manager.transaction(async (manager) => {
      const updated = await manager.query(
        `UPDATE user_conjunto_roles SET estado = FALSE, fecha_baja = NOW(), motivo_baja = $4, baja_por = $5
         WHERE user_id = $1 AND conjunto_id = $2 AND role_id = $3 AND estado = TRUE RETURNING id`,
        [userId, conjuntoId, roleId, motivo, revokedBy],
      );
      // PostgreSQL/TypeORM retorna [filas, cantidad] para UPDATE ... RETURNING.
      const rows = Array.isArray(updated[0]) ? updated[0] : updated;
      if (!rows.length) throw new NotFoundException('No hay una asignación activa para revocar');
      await manager.query('UPDATE users SET token_version = token_version + 1 WHERE id = $1', [userId]);
    });

    return { success: true, message: `Rol ${roleName} revocado correctamente en el conjunto ${conjuntoId}` };
  }

  async deactivateMembership(userId: string, conjuntoId: number, motivo: string, actorId: string): Promise<void> {
    await this.usersRepository.manager.transaction(async (manager) => {
      const updated = await manager.query(
        `UPDATE user_conjunto_roles SET estado = FALSE, fecha_baja = NOW(), motivo_baja = $3, baja_por = $4
         WHERE user_id = $1 AND conjunto_id = $2 AND estado = TRUE RETURNING id`,
        [userId, conjuntoId, motivo, actorId],
      );
      const rows = Array.isArray(updated[0]) ? updated[0] : updated;
      if (!rows.length) throw new NotFoundException('No existe una pertenencia activa');
      await manager.query('UPDATE users SET token_version = token_version + 1 WHERE id = $1', [userId]);
    });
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
