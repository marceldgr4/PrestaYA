import { AuditService, sanitizeAuditState } from './audit.service';
import type { PrismaService } from '../prisma/prisma.service';

describe('AuditService', () => {
  it('redacta campos sensibles y PII de forma recursiva', () => {
    const sanitized = sanitizeAuditState({
      email: 'user@prestaya.local',
      passwordHash: '$scrypt$secret',
      nested: {
        documentNumber: '123456789',
        accountIdentifier: '3001234567',
        city: 'Bogotá',
      },
    }) as Record<string, unknown>;

    expect(sanitized['email']).toBe('user@prestaya.local');
    expect(sanitized['passwordHash']).toBe('[REDACTED]');
    const nested = sanitized['nested'] as Record<string, unknown>;
    expect(nested['documentNumber']).toBe('[REDACTED]');
    expect(nested['accountIdentifier']).toBe('[REDACTED]');
    expect(nested['city']).toBe('Bogotá');
  });

  it('persiste evento append-only en auditLog con estado redactado', async () => {
    const createMock = jest.fn().mockResolvedValue({ id: 'audit-1' });
    const prismaMock = {
      auditLog: { create: createMock },
    } as unknown as PrismaService;

    const service = new AuditService(prismaMock);

    await service.logAction({
      actorId: '11111111-1111-4111-8111-111111111111',
      actorRole: 'ADMINISTRADOR',
      action: 'USER_UPDATED',
      entityType: 'users',
      entityId: '22222222-2222-4222-8222-222222222222',
      afterState: { status: 'ACTIVO', mfaSecretEncrypted: 'secret-value' },
      correlationId: '33333333-3333-4333-8333-333333333333',
    });

    expect(createMock).toHaveBeenCalledTimes(1);
    const callArg = createMock.mock.calls[0][0] as { data: Record<string, unknown> };
    expect(callArg.data['afterState']).toEqual({
      status: 'ACTIVO',
      mfaSecretEncrypted: '[REDACTED]',
    });
  });
});
