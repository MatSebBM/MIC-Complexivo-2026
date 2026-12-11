import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager, QueryFailedError } from 'typeorm';

export const UNIQUE_CONJUNTO_ROLE_LABELS: Record<string, string> = {
  ADMIN: 'Administrador',
  PRESIDENTE: 'Presidente',
  TESORERO: 'Tesorero',
  SECRETARIO: 'Secretario',
};

export async function assertUniqueConjuntoRoleAvailable(
  manager: EntityManager,
  conjuntoId: number,
  roleId: number,
  roleName: string,
  excludeUserId?: string,
): Promise<void> {
  const normalized = roleName.toUpperCase().trim();
  const label = UNIQUE_CONJUNTO_ROLE_LABELS[normalized];
  if (!label) return;

  // Bloquea la fila del conjunto para evitar carreras concurrentes al asignar cargos únicos.
  await manager.query('SELECT id FROM conjuntos WHERE id=$1 FOR UPDATE', [conjuntoId]);

  const existing = await manager.query(
    `SELECT u.id, u.nombres, u.apellidos, u.username
     FROM user_conjunto_roles ucr
     JOIN users u ON u.id = ucr.user_id
     WHERE ucr.conjunto_id = $1
       AND ucr.role_id = $2
       AND ucr.estado = TRUE
       AND u.estado = TRUE
       AND u.fecha_eliminacion IS NULL
       AND ($3::uuid IS NULL OR u.id <> $3::uuid)
     LIMIT 1`,
    [conjuntoId, roleId, excludeUserId ?? null],
  );

  if (existing.length > 0) {
    const holder = existing[0];
    const fullName = `${holder.nombres || ''} ${holder.apellidos || ''}`.trim() || holder.username;
    throw new ConflictException(
      `Ya existe un ${label} activo en este conjunto (${fullName}). Revoque o finalice la asignación vigente antes de asignar el cargo a otra persona.`,
    );
  }
}

function isUniqueViolation(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  return (error.driverError as { code?: string })?.code === '23505';
}

@Injectable()
export class MembershipService {
  constructor(private readonly dataSource: DataSource) {}

  async addRole(userId: string, conjuntoId: number, roleName: string, actorId: string) {
    const normalizedRole = roleName.toUpperCase().trim();
    try {
      await this.dataSource.transaction(async manager => {
        const user = await manager.query(
          'SELECT id FROM users WHERE id=$1 AND estado=TRUE AND fecha_eliminacion IS NULL FOR UPDATE',
          [userId],
        );
        if (!user.length) throw new NotFoundException('La cuenta no existe o está inactiva');
        const role = await manager.query(
          "SELECT id FROM roles WHERE rol=$1 AND estado=TRUE AND fecha_eliminacion IS NULL",
          [normalizedRole],
        );
        if (!role.length) throw new NotFoundException('Rol no disponible');
        const conjunto = await manager.query('SELECT id FROM conjuntos WHERE id=$1 AND estado=TRUE', [conjuntoId]);
        if (!conjunto.length) throw new NotFoundException('Conjunto no encontrado');
        await assertUniqueConjuntoRoleAvailable(manager, conjuntoId, role[0].id, normalizedRole, userId);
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
    return { success: true, userId, conjuntoId, roleName: normalizedRole };
  }
}
