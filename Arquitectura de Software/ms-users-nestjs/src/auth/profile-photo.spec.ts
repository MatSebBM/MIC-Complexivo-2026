import { describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service.js';
import type { UsersService } from '../users/users.service.js';
import type { JwtService } from '@nestjs/jwt';
import type { ConfigService } from '@nestjs/config';

describe('profile photos', () => {
  const photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
  const users = { getProfilePhoto: vi.fn(), setProfilePhoto: vi.fn(), deleteProfilePhoto: vi.fn() };
  const service = new AuthService(users as unknown as UsersService, {} as JwtService, {} as ConfigService);
  it('saves and reads the authenticated user photo', async () => {
    users.getProfilePhoto.mockResolvedValueOnce(photo);
    await expect(service.updateProfilePhoto('user-1', photo)).resolves.toEqual({ photo });
    expect(users.setProfilePhoto).toHaveBeenCalledWith('user-1', photo);
    await expect(service.getProfilePhoto('user-1')).resolves.toEqual({ photo });
  });
  it('rejects malformed, incorrectly labeled and oversized images', async () => {
    for (const invalid of [null, 'data:image/png;base64,YWJj', 'data:image/svg+xml;base64,YWJj', `data:image/png;base64,${'A'.repeat(85001)}`]) {
      await expect(service.updateProfilePhoto('user-1', invalid)).rejects.toThrow();
    }
  });
  it('removes only the authenticated user photo', async () => {
    await service.deleteProfilePhoto('user-2');
    expect(users.deleteProfilePhoto).toHaveBeenCalledWith('user-2');
  });
});
