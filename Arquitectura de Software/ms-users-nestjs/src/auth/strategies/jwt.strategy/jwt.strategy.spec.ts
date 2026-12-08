import { describe, expect, it, vi } from 'vitest';
import { JwtStrategy } from './jwt.strategy.js';

describe('JwtStrategy: pertenencia al conjunto', () => {
  const user = { id: 'user-1', username: 'persona', email: 'p@example.com', tokenVersion: 1 };
  const membership = { id: 2, nombre: 'Conjunto', codigo: 'C2', rol: 'ADMIN', roles: ['ADMIN', 'TESORERO'] };
  const payload = { sub: user.id, username: user.username, tokenVersion: 1, typ: 'access' as const, conjuntoId: 2 };

  function strategy(active = membership) {
    const instance = Object.create(JwtStrategy.prototype) as JwtStrategy;
    Object.assign(instance, { usersService: {
      findActiveWithRoles: vi.fn().mockResolvedValue(user),
      findUserMembershipInConjunto: vi.fn().mockResolvedValue(active),
      findUserConjuntos: vi.fn().mockResolvedValue(active ? [active] : []),
    } });
    return instance;
  }

  it('devuelve todos los roles vigentes en el conjunto seleccionado', async () => {
    await expect(strategy().validate(payload)).resolves.toMatchObject({ roles: ['ADMIN', 'TESORERO'], activeConjunto: membership });
  });

  it('rechaza el token cuando la pertenencia fue revocada', async () => {
    await expect(strategy(null as unknown as typeof membership).validate(payload)).rejects.toThrow('pertenencia');
  });

  it('rechaza tokens sin conjunto', async () => {
    await expect(strategy().validate({ ...payload, conjuntoId: undefined })).rejects.toThrow('conjunto');
  });
});
