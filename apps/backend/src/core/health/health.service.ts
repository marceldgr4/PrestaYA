import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createConnection } from 'node:net';
import { PrismaService } from '../prisma/prisma.service';

export type DependencyState = 'UP' | 'DOWN';

export interface HealthCheckReport {
  status: 'healthy' | 'unhealthy';
  timestamp: string;
  latencyMs: number;
  checks: {
    api: DependencyState;
    database: DependencyState;
    redis: DependencyState;
  };
}

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  async check(): Promise<HealthCheckReport> {
    const startedAt = Date.now();
    const [database, redis] = await Promise.all([this.checkPostgres(), this.checkRedis()]);
    const isHealthy = database === 'UP' && redis === 'UP';

    return {
      status: isHealthy ? 'healthy' : 'unhealthy',
      timestamp: new Date().toISOString(),
      latencyMs: Date.now() - startedAt,
      checks: {
        api: 'UP',
        database,
        redis,
      },
    };
  }

  async checkPostgres(): Promise<DependencyState> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return 'UP';
    } catch {
      return 'DOWN';
    }
  }

  async checkRedis(): Promise<DependencyState> {
    const host = this.configService.get<string>('REDIS_HOST', 'localhost');
    const port = this.configService.get<number>('REDIS_PORT', 6379);
    const password = this.configService.get<string>('REDIS_PASSWORD', '');

    return new Promise<DependencyState>((resolve) => {
      const socket = createConnection({ host, port });
      let settled = false;
      let buffer = '';

      const finish = (result: DependencyState): void => {
        if (settled) return;
        settled = true;
        socket.destroy();
        resolve(result);
      };

      socket.setTimeout(1500);
      socket.on('timeout', () => finish('DOWN'));
      socket.on('error', () => finish('DOWN'));

      socket.on('connect', () => {
        if (password) {
          const safePass = password.replace(/["\\\r\n]/g, '');
          socket.write(`AUTH "${safePass}"\r\nPING\r\n`);
        } else {
          socket.write('PING\r\n');
        }
      });

      socket.on('data', (chunk: Buffer) => {
        buffer += chunk.toString('utf8');
        if (buffer.includes('+PONG')) {
          finish('UP');
        } else if (buffer.includes('-ERR') || buffer.includes('-WRONGPASS')) {
          finish('DOWN');
        }
      });
    });
  }
}
