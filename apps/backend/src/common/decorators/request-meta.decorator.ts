import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { CORRELATION_ID_HEADER } from '../middleware/correlation-id.middleware';

export interface RequestMeta {
  ipAddress: string;
  userAgent?: string;
  correlationId: string;
}

/**
 * Extrae ipAddress, userAgent y correlationId de la petición actual.
 * Evita repetir @Ip(), @Headers('user-agent') y @Headers('x-correlation-id')
 * en cada controlador.
 */
export const ReqMeta = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): RequestMeta => {
    const req = ctx.switchToHttp().getRequest<Request>();
    const rawCorrelation = req.headers[CORRELATION_ID_HEADER];
    const correlationId = Array.isArray(rawCorrelation)
      ? (rawCorrelation[0] ?? 'unknown')
      : (rawCorrelation ?? 'unknown');

    return {
      ipAddress: req.ip ?? req.socket?.remoteAddress ?? 'unknown',
      userAgent: req.headers['user-agent'],
      correlationId,
    };
  },
);
