import { describe, expect, it, vi } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user/authenticated-user.interface.js';

const actor: AuthenticatedUser = {
  userId: 'actor', username: 'admin', email: 'admin@example.com', roles: ['ADMIN'],
  activeConjunto: { id: 1, nombre: 'Uno', codigo: 'UNO', rol: 'ADMIN', roles: ['ADMIN'] },
};

describe('administración aislada de usuarios', () => {
  const service = {
    findUsersByConjunto: vi.fn(), findUserMembershipInConjunto: vi.fn(), hasConjuntoHistory: vi.fn(),
    assignConjuntoRole: vi.fn(), deactivateMembership: vi.fn(), assertOnlyConjunto: vi.fn(), update: vi.fn(),
  };
  const controller = new UsersController(service as unknown as UsersService);

  it('rechaza el listado de otro conjunto antes de consultar', () => {
    expect(() => controller.findByConjunto(2, actor)).toThrow(ForbiddenException);
    expect(service.findUsersByConjunto).not.toHaveBeenCalled();
  });
  it('rechaza asignaciones a otro conjunto', async () => {
    await expect(controller.assignRole('target', { conjuntoId: 2, roleName: 'ADMIN' }, actor)).rejects.toThrow(ForbiddenException);
    expect(service.assignConjuntoRole).not.toHaveBeenCalled();
  });
  it('rechaza usuarios sin pertenencia al conjunto activo', async () => {
    service.hasConjuntoHistory.mockResolvedValueOnce(false);
    await expect(controller.assignRole('target', { conjuntoId: 1, roleName: 'ADMIN' }, actor)).rejects.toThrow(ForbiddenException);
  });
  it('desactiva solo la pertenencia del conjunto activo', async () => {
    service.findUserMembershipInConjunto.mockResolvedValueOnce({ id: 1 });
    await controller.deactivate('target', { motivo: 'Cambio de vivienda' }, actor);
    expect(service.deactivateMembership).toHaveBeenCalledWith('target', 1, 'Cambio de vivienda', 'actor');
  });
});
