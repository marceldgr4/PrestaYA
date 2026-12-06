import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface CreateAuditEntryInput {
  actorId?: string;
  actorRole?: string;
  action: string;
  entityType: string;
  entityId: string;
  beforeState?: Record<string, unknown>;
  afterState?: Record<string, unknown>;
  reason?: string;
  ipAddress?: string;
  correlationId: string;
}

const SENSITIVE_KEY_PATTERNS = [
  /password/i,
  /secret/i,
  /token/i,
  /mfa/i,
  /otp/i,
  /pin/i,
  /cvv/i,
  /documentnumber/i,
  /document_number/i,
  /accountidentifier/i,
  /account_identifier/i,
];

function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY_PATTERNS.some((pattern) => pattern.test(key));
}

export function sanitizeAuditState(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeAuditState(item));
  }

  if (value !== null && typeof value === 'object') {
    const sanitized: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      sanitized[key] = isSensitiveKey(key) ? '[REDACTED]' : sanitizeAuditState(nested);
    }
    return sanitized;
  }

  return value;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async logAction(input: CreateAuditEntryInput, tx?: Prisma.TransactionClient): Promise<void> {
    const client = tx ?? this.prisma;
    const beforeState = input.beforeState
      ? (sanitizeAuditState(input.beforeState) as Prisma.InputJsonValue)
      : undefined;
    const afterState = input.afterState
      ? (sanitizeAuditState(input.afterState) as Prisma.InputJsonValue)
      : undefined;

    try {
      await client.auditLog.create({
        data: {
          actorId: input.actorId ?? null,
          actorRole: input.actorRole ?? null,
          action: input.action,
          entityType: input.entityType,
          entityId: input.entityId,
          ...(beforeState !== undefined ? { beforeState } : {}),
          ...(afterState !== undefined ? { afterState } : {}),
          reason: input.reason ?? null,
          ipAddress: input.ipAddress ?? null,
          correlationId: input.correlationId,
        },
      });
    } catch (error) {
      this.logger.error(
        `[${input.correlationId}] Error al persistir auditoría para ${input.entityType}:${input.entityId}`,
        error instanceof Error ? error.stack : undefined,
      );
      // Si la auditoría ocurre dentro de una transacción ACID crítica, propagar el error para hacer rollback
      if (tx) {
        throw error;
      }
    }
  }
}
