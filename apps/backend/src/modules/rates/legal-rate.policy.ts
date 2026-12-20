import { BadRequestException, Injectable } from '@nestjs/common';
import Decimal from 'decimal.js';
import { PaymentFrequency } from '@prisma/client';

@Injectable()
export class LegalRatePolicy {
  validateWithinUsuryCap(effectiveAnnualRate: Decimal, legaUseryCapEa: Decimal): void {
    if (effectiveAnnualRate.gt(legaUseryCapEa)) {
      throw new BadRequestException(
        'La tasa efectivo anual supera el tope legal del usuario vigente',
      );
    }
  }
  toPeriodicRate(effectiveAnnualRate: Decimal, frequency: PaymentFrequency): Decimal {
    const periodsPerYear =
      frequency === PaymentFrequency.MENSUAL
        ? 12
        : frequency === PaymentFrequency.QUINCENAL
          ? 24
          : 36;

    // formula  i_p = (1 + EA)^(1 / n) - 1
    const base = new Decimal(1).plus(effectiveAnnualRate);
    const exponent = new Decimal(1).div(periodsPerYear);
    return base.pow(exponent).minus(1);
  }
}
