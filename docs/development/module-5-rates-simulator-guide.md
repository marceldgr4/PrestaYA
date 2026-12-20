# Guía de Implementación: Módulo 5 (`rates` & `simulator` — Políticas de Tasa y Simulador Financiero)

> **Código:** `DOC-PRESTAYA-MOD5-01`  
> **Prioridad:** `P0` (`RF-006`, `RF-007`, `RN-03`, `RN-04`, `RN-09`)  
> **Pre-requisito:** Módulo 4 (`documents`) completado y compilando (`typecheck` en verde).  
> **Rama sugerida:** `feat/rates-simulator` (creada desde `develop`).  
> **Objetivo:** Implementar el modelo `LoanQuote` (`loan_quotes`), la política legal de tasas (`LegalRatePolicy` bloqueando tasas que superen la usura), el motor de cálculo financiero con `Decimal.js` (cero `float`/`number` en operaciones monetarias) y el endpoint `POST /api/v1/simulator`.

---

## 1. Actualización de Prisma (`apps/backend/prisma/schema.prisma`)

**¿Qué se está haciendo y para qué sirve?**  
Se agrega el modelo `LoanQuote` (`loan_quotes`) para guardar temporalmente las cotizaciones generadas por el simulador (con `scheduleSnapshot` en JSON y fecha de expiración `expiresAt`), de modo que al radicar una solicitud en el Módulo 6 se pueda validar la vigencia de la cotización.

```prisma
// -------------------------------------------------------------
// MÓDULO 5 (rates & simulator): COTIZACIONES DEL SIMULADOR
// -------------------------------------------------------------
model LoanQuote {
  id                  String           @id @default(uuid()) @db.Uuid
  ratePolicyId        String           @map("rate_policy_id") @db.Uuid
  requestedAmountCop  Decimal          @map("requested_amount_cop") @db.Decimal(14, 2)
  termCount           Int              @map("term_count")
  frequency           PaymentFrequency
  effectiveAnnualRate Decimal          @map("effective_annual_rate") @db.Decimal(6, 4)
  periodicRate        Decimal          @map("periodic_rate") @db.Decimal(8, 6)
  installmentAmount   Decimal          @map("installment_amount") @db.Decimal(14, 2)
  totalInterestCop    Decimal          @map("total_interest_cop") @db.Decimal(14, 2)
  totalPayableCop     Decimal          @map("total_payable_cop") @db.Decimal(14, 2)
  scheduleSnapshot    Json             @map("schedule_snapshot")
  expiresAt           DateTime         @map("expires_at") @db.Timestamptz
  createdAt           DateTime         @default(now()) @map("created_at") @db.Timestamptz

  ratePolicy          RatePolicy       @relation(fields: [ratePolicyId], references: [id])

  @@index([expiresAt], map: "idx_loan_quotes_expires_at")
  @@map("loan_quotes")
}
```

Dentro del modelo `RatePolicy`, agregar:

```prisma
  quotes               LoanQuote[]
```

Ejecutar la migración:

```bash
set -a && source .env && set +a && pnpm --filter @prestaya/backend exec prisma migrate dev --name add_loan_quotes
```

---

## 2. Política Legal de Tasas (`apps/backend/src/modules/rates/legal-rate.policy.ts`)

**¿Para qué sirve?**  
Garantiza el cumplimiento de la ley de usura colombiana (`RN-03`, `RN-04`):
- Bloquea cualquier cálculo o activación si `effectiveAnnualRate > legalUsuryCapEa`.
- Convierte la tasa Efectiva Anual (`E.A.`) a tasa periódica (`MENSUAL`, `QUINCENAL` o `SEMANAL`) usando `Decimal.js` con precisión exacta.

```typescript
import { BadRequestException, Injectable } from '@nestjs/common';
import { PaymentFrequency } from '@prisma/client';
import Decimal from 'decimal.js';

@Injectable()
export class LegalRatePolicy {
  validateWithinUsuryCap(effectiveAnnualRate: Decimal, legalUsuryCapEa: Decimal): void {
    if (effectiveAnnualRate.gt(legalUsuryCapEa)) {
      throw new BadRequestException(
        'La tasa efectiva anual supera el tope legal de usura vigente',
      );
    }
  }

  toPeriodicRate(effectiveAnnualRate: Decimal, frequency: PaymentFrequency): Decimal {
    const periodsPerYear =
      frequency === PaymentFrequency.MENSUAL
        ? 12
        : frequency === PaymentFrequency.QUINCENAL
          ? 24
          : 52;

    // i_p = (1 + EA)^(1 / n) - 1
    const base = new Decimal(1).plus(effectiveAnnualRate);
    const exponent = new Decimal(1).div(periodsPerYear);
    return base.pow(exponent).minus(1);
  }
}
```

---

## 3. Motor de Cálculo Financiero (`apps/backend/src/modules/simulator/financial-calculator.service.ts`)

**¿Para qué sirve?**  
Calcula la cuota fija (sistema francés) y la tabla de amortización completa usando `Decimal.js` (`RN-09`, cero `float`/`number` en operaciones monetarias) con redondeo a pesos colombianos (`COP`, 0 decimales).

```typescript
import { Injectable } from '@nestjs/common';
import Decimal from 'decimal.js';

export interface InstallmentPreview {
  installmentNumber: number;
  principalCop: string;
  interestCop: string;
  totalCop: string;
  remainingBalanceCop: string;
}

@Injectable()
export class FinancialCalculatorService {
  calculateSchedule(params: {
    principal: Decimal;
    periodicRate: Decimal;
    termCount: number;
  }): {
    installmentAmount: Decimal;
    totalInterest: Decimal;
    totalPayable: Decimal;
    schedule: InstallmentPreview[];
  } {
    const { principal, periodicRate, termCount } = params;

    // Cuota fija = P * i / (1 - (1 + i)^-n)
    const onePlusI = new Decimal(1).plus(periodicRate);
    const denominator = new Decimal(1).minus(onePlusI.pow(-termCount));
    const rawInstallment = principal.mul(periodicRate).div(denominator);
    const installmentAmount = rawInstallment.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);

    let balance = principal;
    let totalInterest = new Decimal(0);
    const schedule: InstallmentPreview[] = [];

    for (let n = 1; n <= termCount; n += 1) {
      const interest = balance.mul(periodicRate).toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
      const isLast = n === termCount;
      const principalPart = isLast
        ? balance
        : installmentAmount.minus(interest);
      const totalPart = principalPart.plus(interest);

      balance = balance.minus(principalPart);
      totalInterest = totalInterest.plus(interest);

      schedule.push({
        installmentNumber: n,
        principalCop: principalPart.toFixed(0),
        interestCop: interest.toFixed(0),
        totalCop: totalPart.toFixed(0),
        remainingBalanceCop: balance.toFixed(0),
      });
    }

    return {
      installmentAmount,
      totalInterest,
      totalPayable: principal.plus(totalInterest),
      schedule,
    };
  }
}
```

---

## 4. Siguientes Pasos al Implementar

1. Crear `SimulatorDto` (`requestedAmountCop`, `termCount`, `frequency`) y `SimulatorService` (`POST /api/v1/simulator`) que consulte la `RatePolicy` activa (`isEnabledForProduction: true`), valide con `LegalRatePolicy`, calcule con `FinancialCalculatorService` y guarde `LoanQuote` con expiración de 24 horas.
2. Crear `SimulatorController` (marcado con `@Public()` para que cualquier visitante pueda simular antes de registrarse) y `RatesSimulatorModule`, registrándolo en `AppModule`.
3. Escribir pruebas unitarias (`>= 85%` cobertura) cubriendo tasas límite, redondeos a `COP` y bloqueo de tasas que superen la usura.

---

## 5. `SimulatorDto` (`apps/backend/src/modules/simulator/dto/simulator.dto.ts`)

**¿Para qué sirve?**  
Valida los parámetros de entrada del simulador: monto solicitado en COP (mínimo `$50.000`, máximo `$10.000.000`), número de cuotas (`1` a `60`) y frecuencia de pago (`SEMANAL`, `QUINCENAL`, `MENSUAL`).

```typescript
import { ApiProperty } from '@nestjs/swagger';
import { PaymentFrequency } from '@prisma/client';
import { IsEnum, IsInt, Max, Min } from 'class-validator';

export class SimulatorDto {
  @ApiProperty({ example: 500000 })
  @IsInt()
  @Min(50000)
  @Max(10000000)
  requestedAmountCop!: number;

  @ApiProperty({ example: 6 })
  @IsInt()
  @Min(1)
  @Max(60)
  termCount!: number;

  @ApiProperty({ enum: PaymentFrequency, example: PaymentFrequency.MENSUAL })
  @IsEnum(PaymentFrequency)
  frequency!: PaymentFrequency;
}
```

---

## 6. `SimulatorService` (`apps/backend/src/modules/simulator/simulator.service.ts`)

**¿Para qué sirve?**  
Orquesta la simulación:
1. Busca la `RatePolicy` activa con `isEnabledForProduction: true`.
2. Valida con `LegalRatePolicy` que la tasa no supere la usura vigente.
3. Convierte la tasa `E.A.` a tasa periódica y calcula la tabla de amortización con `FinancialCalculatorService` (`Decimal.js`).
4. Persiste la cotización en `loan_quotes` con vigencia de 24 horas para poder usarla al radicar una solicitud en el Módulo 6.

```typescript
import { Injectable, NotFoundException } from '@nestjs/common';
import Decimal from 'decimal.js';
import { PrismaService } from '../../core/prisma/prisma.service';
import { LegalRatePolicy } from '../rates/legal-rate.policy';
import type { SimulatorDto } from './dto/simulator.dto';
import { FinancialCalculatorService } from './financial-calculator.service';

@Injectable()
export class SimulatorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly legalRatePolicy: LegalRatePolicy,
    private readonly calculator: FinancialCalculatorService,
  ) {}

  async simulate(dto: SimulatorDto) {
    const policy = await this.prisma.ratePolicy.findFirst({
      where: { isActive: true, isEnabledForProduction: true },
      orderBy: { effectiveFrom: 'desc' },
    });

    if (!policy) {
      throw new NotFoundException('No hay una política de tasas activa configurada');
    }

    const eaRate = new Decimal(policy.effectiveAnnualRate.toString());
    const usuryCap = new Decimal(policy.legalUsuryCapEa.toString());
    this.legalRatePolicy.validateWithinUsuryCap(eaRate, usuryCap);

    const periodicRate = this.legalRatePolicy.toPeriodicRate(eaRate, dto.frequency);
    const principal = new Decimal(dto.requestedAmountCop);
    const result = this.calculator.calculateSchedule({
      principal,
      periodicRate,
      termCount: dto.termCount,
    });

    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const quote = await this.prisma.loanQuote.create({
      data: {
        ratePolicyId: policy.id,
        requestedAmountCop: principal.toFixed(2),
        termCount: dto.termCount,
        frequency: dto.frequency,
        effectiveAnnualRate: eaRate.toFixed(4),
        periodicRate: periodicRate.toFixed(6),
        installmentAmount: result.installmentAmount.toFixed(2),
        totalInterestCop: result.totalInterest.toFixed(2),
        totalPayableCop: result.totalPayable.toFixed(2),
        scheduleSnapshot: result.schedule as unknown as object,
        expiresAt,
      },
    });

    return {
      quoteId: quote.id,
      requestedAmountCop: principal.toFixed(0),
      termCount: dto.termCount,
      frequency: dto.frequency,
      effectiveAnnualRate: eaRate.toFixed(4),
      installmentAmountCop: result.installmentAmount.toFixed(0),
      totalInterestCop: result.totalInterest.toFixed(0),
      totalPayableCop: result.totalPayable.toFixed(0),
      expiresAt: quote.expiresAt,
      schedule: result.schedule,
    };
  }
}
```

---

## 7. `SimulatorController` (`apps/backend/src/modules/simulator/simulator.controller.ts`)

**¿Para qué sirve?**  
Expone `POST /api/v1/simulator` marcado con `@Public()` para que cualquier usuario (incluso antes de iniciar sesión) pueda simular su crédito.

```typescript
import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/decorators/public.decorator';
import { SimulatorDto } from './dto/simulator.dto';
import { SimulatorService } from './simulator.service';

@ApiTags('Rates & Simulator')
@Controller('simulator')
export class SimulatorController {
  constructor(private readonly simulatorService: SimulatorService) {}

  @Public()
  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Simular crédito y generar cotización temporal' })
  simulate(@Body() dto: SimulatorDto) {
    return this.simulatorService.simulate(dto);
  }
}
```

---

## 8. `RatesSimulatorModule` (`apps/backend/src/modules/simulator/rates-simulator.module.ts`)

**¿Para qué sirve?**  
Empaqueta `LegalRatePolicy`, `FinancialCalculatorService`, `SimulatorService` y `SimulatorController` en un módulo de NestJS, y exporta `LegalRatePolicy` y `FinancialCalculatorService` para que el Módulo 6 (`applications`) y el Módulo 8 (`loans`) puedan reutilizarlos al registrarse en `AppModule`.

```typescript
import { Module } from '@nestjs/common';
import { LegalRatePolicy } from '../rates/legal-rate.policy';
import { FinancialCalculatorService } from './financial-calculator.service';
import { SimulatorController } from './simulator.controller';
import { SimulatorService } from './simulator.service';

@Module({
  controllers: [SimulatorController],
  providers: [LegalRatePolicy, FinancialCalculatorService, SimulatorService],
  exports: [LegalRatePolicy, FinancialCalculatorService],
})
export class RatesSimulatorModule {}
```

Registrar `RatesSimulatorModule` en `apps/backend/src/app.module.ts`.
