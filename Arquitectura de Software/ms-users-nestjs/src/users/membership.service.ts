import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, QueryFailedError } from 'typeorm';

function isUniqueViolation(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  return (error.driverError as { code?: string })?.code === '23505';
}

@Injectable()
export class MembershipService {
  constructor(private readonly dataSource: DataSource) {}

  async addRole(userId: string, conjuntoId: number, roleName: string, actorId: string) {
    try {
      await this.dataSource.transaction(async manager => {
        const user = await manager.query(
          'SELECT id FROM users WHERE id=$1 AND estado=TRUE AND fecha_eliminacion IS NULL FOR UPDATE',
          [userId],
        );
        if (!user.length) throw new NotFoundException('La cuenta no existe o está inactiva');
        const role = await manager.query(
          "SELECT id FROM roles WHERE rol=$1 AND estado=TRUE AND fecha_eliminacion IS NULL",
          [roleName.toUpperCase()],
        );
        if (!role.length) throw new NotFoundException('Rol no disponible');
        const conjunto = await manager.query('SELECT id FROM conjuntos WHERE id=$1 AND estado=TRUE', [conjuntoId]);
        if (!conjunto.length) throw new NotFoundException('Conjunto no encontrado');
        await manager.query(
          `INSERT INTO user_conjunto_roles (user_id, conjunto_id, role_id, estado, fecha_asignacion, asignado_por)
           VALUES ($1,$2,$3,TRUE,NOW(),$4)`,
          [userId, conjuntoId, role[0].id, actorId],
        );
        await manager.query('UPDATE users SET token_version=token_version+1 WHERE id=$1', [userId]);
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('La cuenta ya tiene ese rol activo en el conjunto');
      throw error;
    }
    return { success: true, userId, conjuntoId, roleName: roleName.toUpperCase() };
  }
}
