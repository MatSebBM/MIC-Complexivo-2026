import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';

describe('Estado del servicio (e2e)', () => {
  let app: INestApplication;
  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
  });
  it('responde en health', async () => {
    await request(app.getHttpServer()).get('/health').expect(200).expect(({ body }) => {
      expect(body).toMatchObject({ status: 'ok', service: 'user-service' });
    });
  });
  afterAll(async () => { if (app) await app.close(); });
});
