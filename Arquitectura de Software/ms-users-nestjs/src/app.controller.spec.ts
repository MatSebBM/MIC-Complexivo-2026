import { describe, expect, it } from 'vitest';
import { AppController } from './app.controller.js';

describe('estado del servicio', () => {
  it('informa que el servicio responde', () => {
    expect(new AppController().health()).toMatchObject({ status: 'ok', service: 'user-service' });
  });
});
