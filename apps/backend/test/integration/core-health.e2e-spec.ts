import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { GlobalHttpExceptionFilter } from '../../src/common/filters/http-exception.filter';
import { CORRELATION_ID_HEADER } from '../../src/common/middleware/correlation-id.middleware';
import { AuditService } from '../../src/core/audit/audit.service';
import { PrismaService } from '../../src/core/prisma/prisma.service';

loadEnv({ path: resolve(__dirname, '../../../../.env') });
if (process.env.DATABASE_URL_TEST) {
  process.env.DATABASE_URL = process.env.DATABASE_URL_TEST;
}

describe('Core & Audit (Integración)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let auditService: AuditService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalFilters(new GlobalHttpExceptionFilter());
    await app.init();

    prisma = app.get(PrismaService);
    auditService = app.get(AuditService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/health responde 200 healthy y propaga x-correlation-id UUID', async () => {
    const res = await request(app.getHttpServer() as App)
      .get('/api/v1/health')
      .expect(200);

    expect(res.headers[CORRELATION_ID_HEADER]).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(res.body).toMatchObject({
      status: 'healthy',
      checks: {
        api: 'UP',
        database: 'UP',
        redis: 'UP',
      },
    });
  });

  it('GET /api/v1/ruta-inexistente devuelve ApiErrorResponse estándar con correlationId', async () => {
    const res = await request(app.getHttpServer() as App)
      .get('/api/v1/ruta-inexistente')
      .expect(404);

    expect(res.body).toMatchObject({
      statusCode: 404,
      path: '/api/v1/ruta-inexistente',
    });
    const body = res.body as { correlationId?: unknown };
    expect(typeof body.correlationId).toBe('string');
  });

  it('AuditService escribe evento real en PostgreSQL sin exponer secretos', async () => {
    const entityId = '44444444-4444-4444-8444-444444444444';
    const correlationId = '55555555-5555-4555-8555-555555555555';

    await auditService.logAction({
      action: 'INTEGRATION_TEST_EVENT',
      entityType: 'system_check',
      entityId,
      afterState: { ok: true, password: 'plain-should-be-redacted' },
      correlationId,
    });

    const record = await prisma.auditLog.findFirst({
      where: { entityId, correlationId },
    });

    expect(record).not.toBeNull();
    expect(record?.afterState).toEqual({ ok: true, password: '[REDACTED]' });
  });
});
