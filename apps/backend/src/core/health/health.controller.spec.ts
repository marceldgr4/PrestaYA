import { HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import { HealthController } from './health.controller';
import type { HealthCheckReport, HealthService } from './health.service';

describe('HealthController', () => {
  const buildResponseMock = (): {
    status: jest.Mock;
    json: jest.Mock;
    res: Response;
  } => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    return { status, json, res: { status } as unknown as Response };
  };

  it('retorna 200 OK cuando PostgreSQL y Redis están UP', async () => {
    const report: HealthCheckReport = {
      status: 'healthy',
      timestamp: '2026-12-05T15:00:00.000Z',
      latencyMs: 5,
      checks: { api: 'UP', database: 'UP', redis: 'UP' },
    };
    const healthServiceMock = {
      check: jest.fn().mockResolvedValue(report),
    } as unknown as HealthService;

    const controller = new HealthController(healthServiceMock);
    const { status, json, res } = buildResponseMock();

    await controller.check(res);

    expect(status).toHaveBeenCalledWith(HttpStatus.OK);
    expect(json).toHaveBeenCalledWith(report);
  });

  it('retorna 503 SERVICE_UNAVAILABLE cuando alguna dependencia está DOWN', async () => {
    const report: HealthCheckReport = {
      status: 'unhealthy',
      timestamp: '2026-12-05T15:00:00.000Z',
      latencyMs: 12,
      checks: { api: 'UP', database: 'UP', redis: 'DOWN' },
    };
    const healthServiceMock = {
      check: jest.fn().mockResolvedValue(report),
    } as unknown as HealthService;

    const controller = new HealthController(healthServiceMock);
    const { status, json, res } = buildResponseMock();

    await controller.check(res);

    expect(status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
    expect(json).toHaveBeenCalledWith(report);
  });
});
