# Guía de Pruebas Unitarias y de Seguridad — Backend (Módulos 2–9)

> **Código:** `DOC-PRESTAYA-TEST-01`  
> **Objetivo:** Validar en código real la lógica financiera (`Decimal.js`), reglas de negocio (`RN-02`..`RN-09`) y controles de seguridad (anti-IDOR, MFA, idempotencia, prelación de pagos) de los módulos implementados.  
> **Comando de ejecución:**
> ```bash
> pnpm --filter @prestaya/backend test
> ```

---

## 1. Módulo 5 (`rates` & `simulator`): `legal-rate.policy.spec.ts`

**Ubicación:** `apps/backend/src/modules/rates/legal-rate.policy.spec.ts`  
**¿Qué prueba?** Que el sistema bloquee tasas que superen la usura vigente (`RN-03`, `RN-04`) y convierta correctamente una tasa `E.A.` a tasa periódica usando `Decimal.js`.

```typescript
import { BadRequestException } from '@nestjs/common';
import { PaymentFrequency } from '@prisma/client';
import Decimal from 'decimal.js';
import { LegalRatePolicy } from './legal-rate.policy';

describe('LegalRatePolicy', () => {
  const policy = new LegalRatePolicy();

  it('permite una tasa efectiva anual menor o igual al tope de usura', () => {
    expect(() =>
      policy.validateWithinUsuryCap(new Decimal('0.25'), new Decimal('0.28')),
    ).not.toThrow();
    expect(() =>
      policy.validateWithinUsuryCap(new Decimal('0.28'), new Decimal('0.28')),
    ).not.toThrow();
  });

  it('bloquea una tasa efectiva anual que supere el tope legal de usura', () => {
    expect(() =>
      policy.validateWithinUsuryCap(new Decimal('0.29'), new Decimal('0.28')),
    ).toThrow(BadRequestException);
  });

  it('convierte tasa E.A. a tasa mensual equivalente con Decimal.js', () => {
    const monthly = policy.toPeriodicRate(new Decimal('0.26824179'), PaymentFrequency.MENSUAL);
    // (1 + 0.26824179)^(1/12) - 1 ≈ 0.02 (2% mensual)
    expect(monthly.toDecimalPlaces(4).toString()).toBe('0.02');
  });
});
```

---

## 2. Módulo 5 (`simulator`): `financial-calculator.service.spec.ts`

**Ubicación:** `apps/backend/src/modules/simulator/financial-calculator.service.spec.ts`  
**¿Qué prueba?** Que la tabla de amortización francesa cierre con saldo final `0`, sin decimales (`COP`) y con la suma de capitales igual al monto prestado (`RN-09`).

```typescript
import Decimal from 'decimal.js';
import { FinancialCalculatorService } from './financial-calculator.service';

describe('FinancialCalculatorService', () => {
  const calculator = new FinancialCalculatorService();

  it('genera una tabla de amortización en COP con saldo final exactamente en 0', () => {
    const principal = new Decimal('1000000');
    const periodicRate = new Decimal('0.02');
    const result = calculator.calculateSchedule({
      principal,
      periodicRate,
      termCount: 6,
    });

    expect(result.schedule).toHaveLength(6);
    const last = result.schedule[result.schedule.length - 1];
    expect(last.remainingBalanceCop).toBe('0');

    const totalPrincipal = result.schedule.reduce(
      (acc, row) => acc.plus(row.principalCop),
      new Decimal(0),
    );
    expect(totalPrincipal.toString()).toBe('1000000');
    expect(result.totalPayable.toString()).toBe(principal.plus(result.totalInterest).toString());
  });
});
```

---

## 3. Módulo 2 (`auth`): `mfa.guard.spec.ts`

**Ubicación:** `apps/backend/src/modules/auth/guards/mfa.guard.spec.ts`  
**¿Qué prueba?** Que un `ADMINISTRADOR` sin MFA verificado reciba `403 Forbidden`, mientras que uno con MFA verificado o un `USUARIO` normal puedan pasar.

```typescript
import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { MfaGuard } from './mfa.guard';

function mockContext(user: { role: UserRole; mfaVerified: boolean }): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as unknown as ExecutionContext;
}

describe('MfaGuard', () => {
  const guard = new MfaGuard();

  it('bloquea a un ADMINISTRADOR sin MFA verificado', () => {
    expect(() =>
      guard.canActivate(mockContext({ role: UserRole.ADMINISTRADOR, mfaVerified: false })),
    ).toThrow(ForbiddenException);
  });

  it('permite a un ADMINISTRADOR con MFA verificado', () => {
    expect(
      guard.canActivate(mockContext({ role: UserRole.ADMINISTRADOR, mfaVerified: true })),
    ).toBe(true);
  });

  it('permite a un USUARIO estándar', () => {
    expect(
      guard.canActivate(mockContext({ role: UserRole.USUARIO, mfaVerified: false })),
    ).toBe(true);
  });
});
```

---

## 4. Módulo 6 (`applications`): `applications.service.spec.ts`

**Ubicación:** `apps/backend/src/modules/applications/applications.service.spec.ts`  
**¿Qué prueba?** Regla de no autoaprobación por un administrador y protección contra colisión de `Idempotency-Key` entre dos usuarios distintos.

```typescript
import { ConflictException, ForbiddenException } from '@nestjs/common';
import { ApplicationStatus } from '@prisma/client';
import type { AuditService } from '../../core/audit/audit.service';
import type { PrismaService } from '../../core/prisma/prisma.service';
import type UsersService from '../users/users.service';
import { ApplicationsService } from './applications.services';

describe('ApplicationsService (reglas de seguridad)', () => {
  it('impide que un administrador apruebe o rechace su propia solicitud', async () => {
    const prisma = {
      loanApplication: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'app-1',
          userId: 'admin-1',
          status: ApplicationStatus.RADICADA,
        }),
      },
    } as unknown as PrismaService;

    const service = new ApplicationsService(
      prisma,
      {} as UsersService,
      { logAction: jest.fn() } as unknown as AuditService,
    );

    await expect(
      service.decideApplication(
        'app-1',
        'admin-1',
        { decision: ApplicationStatus.APROBADA, reason: 'auto' },
        { ipAddress: '127.0.0.1', correlationId: 'cid-1' },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('lanza ConflictException si otro usuario reutiliza un Idempotency-Key', async () => {
    const prisma = {
      loanApplication: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'app-1',
          userId: 'otro-usuario',
        }),
      },
    } as unknown as PrismaService;
    const usersService = {
      hasCompletedKycAndConsents: jest.fn().mockResolvedValue(true),
    } as unknown as UsersService;

    const service = new ApplicationsService(
      prisma,
      usersService,
      { logAction: jest.fn() } as unknown as AuditService,
    );

    await expect(
      service.createApplication(
        'mi-usuario',
        { quoteId: 'q-1', payoutDestinationId: 'p-1' },
        'dup-key',
        { ipAddress: '127.0.0.1', correlationId: 'cid-2' },
      ),
    ).rejects.toThrow(ConflictException);
  });
});
```

---

## 5. Módulo 8 (`loans`): `loans.service.spec.ts`

**Ubicación:** `apps/backend/src/modules/loans/loans.service.spec.ts`  
**¿Qué prueba?** Control anti-IDOR en `getLoanDetail` y bloqueo de desembolso si el contrato no está `ACEPTADO`.

```typescript
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ApplicationStatus, ContractStatus, UserRole } from '@prisma/client';
import type { AuditService } from '../../core/audit/audit.service';
import type { PrismaService } from '../../core/prisma/prisma.service';
import { LoansService } from './loans.service';

describe('LoansService (seguridad y reglas RN-06)', () => {
  it('impide que un usuario consulte el préstamo de otro usuario (anti-IDOR)', async () => {
    const prisma = {
      loan: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'loan-1',
          userId: 'user-owner',
          installments: [],
        }),
      },
    } as unknown as PrismaService;

    const service = new LoansService(prisma, { logAction: jest.fn() } as unknown as AuditService);

    await expect(
      service.getLoanDetail('loan-1', {
        sub: 'otro-user',
        role: UserRole.USUARIO,
        mfaVerified: true,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('bloquea desembolso si el contrato no está electrónicamente ACEPTADO', async () => {
    const prisma = {
      disbursement: { findUnique: jest.fn().mockResolvedValue(null) },
      loanApplication: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'app-1',
          status: ApplicationStatus.LISTA_PARA_DESEMBOLSO,
          contract: { status: ContractStatus.PENDIENTE_ACEPTACION },
          disbursement: null,
        }),
      },
    } as unknown as PrismaService;

    const service = new LoansService(prisma, { logAction: jest.fn() } as unknown as AuditService);

    await expect(
      service.registerDisbursement(
        'app-1',
        'admin-1',
        { bankReference: 'TRF-1' },
        'idem-1',
        { ipAddress: '127.0.0.1', correlationId: 'cid-1' },
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
```

---

## 6. Módulo 9 (`payments`): `payments.service.spec.ts`

**Ubicación:** `apps/backend/src/modules/payments/payments.service.spec.ts`  
**¿Qué prueba?** Bloqueo de reporte de pago sobre préstamo ajeno (anti-IDOR) y rechazo de pago ya conciliado (`APROBADO`).

```typescript
import { ConflictException, ForbiddenException } from '@nestjs/common';
import { LoanStatus, PaymentSubmissionStatus } from '@prisma/client';
import type { AuditService } from '../../core/audit/audit.service';
import type { PrismaService } from '../../core/prisma/prisma.service';
import { PaymentsService } from './payments.service';

describe('PaymentsService (seguridad y reglas RN-07)', () => {
  it('impide reportar pagos en un préstamo ajeno (anti-IDOR)', async () => {
    const prisma = {
      loan: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'loan-1',
          userId: 'user-owner',
          status: LoanStatus.ACTIVO,
        }),
      },
    } as unknown as PrismaService;

    const service = new PaymentsService(
      prisma,
      { logAction: jest.fn() } as unknown as AuditService,
    );

    await expect(
      service.submitPayment(
        'loan-1',
        'otro-user',
        { reportedAmountCop: 100000, bankReference: 'REF-1', paidDate: '2026-12-28' },
        { ipAddress: '127.0.0.1', correlationId: 'cid-1' },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('impide rechazar un comprobante que ya fue APROBADO', async () => {
    const prisma = {
      paymentSubmission: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'sub-1',
          status: PaymentSubmissionStatus.APROBADO,
        }),
      },
    } as unknown as PrismaService;

    const service = new PaymentsService(
      prisma,
      { logAction: jest.fn() } as unknown as AuditService,
    );

    await expect(
      service.rejectOrRequestClarification(
        'sub-1',
        'admin-1',
        { status: PaymentSubmissionStatus.RECHAZADO, reason: 'tarde' },
        { ipAddress: '127.0.0.1', correlationId: 'cid-2' },
      ),
    ).rejects.toThrow(ConflictException);
  });
});
```

---

## 7. Siguiente Paso: Ejecutar la Suite

Una vez creados los archivos `.spec.ts`, ejecuta:

```bash
pnpm --filter @prestaya/backend test
```
