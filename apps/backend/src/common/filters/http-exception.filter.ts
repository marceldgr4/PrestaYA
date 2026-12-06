import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { ApiErrorResponse } from '@prestaya/shared';
import type { Request, Response } from 'express';
import { CORRELATION_ID_HEADER } from '../middleware/correlation-id.middleware';

@Catch()
export class GlobalHttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalHttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const headerVal = request.headers[CORRELATION_ID_HEADER];
    const correlationId = typeof headerVal === 'string' ? headerVal : 'N/A';

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Ocurrió un error interno en el servidor';
    let errorName = 'InternalServerError';
    let errorCode: string | undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const resObj = exceptionResponse as Record<string, unknown>;
        const rawMessage = resObj['message'];
        if (typeof rawMessage === 'string' || Array.isArray(rawMessage)) {
          message = rawMessage as string | string[];
        } else {
          message = exception.message;
        }
        errorName = typeof resObj['error'] === 'string' ? resObj['error'] : exception.name;
        if (typeof resObj['errorCode'] === 'string') {
          errorCode = resObj['errorCode'];
        }
      } else {
        message = String(exceptionResponse);
        errorName = exception.name;
      }
    } else if (exception instanceof Error) {
      this.logger.error(
        `[${correlationId}] Excepción no controlada en ${request.method} ${request.url}: ${exception.message}`,
        exception.stack,
      );
    }

    const errorPayload: ApiErrorResponse = {
      statusCode: status,
      ...(errorCode ? { errorCode } : {}),
      error: errorName,
      message,
      correlationId,
      timestamp: new Date().toISOString(),
      path: request.url,
    };

    response.status(status).json(errorPayload);
  }
}
