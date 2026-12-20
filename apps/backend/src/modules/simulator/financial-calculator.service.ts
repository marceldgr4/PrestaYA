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
  calculateSchedule(params: { principal: Decimal; periodicRate: Decimal; termCount: number }): {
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
      const principalPart = isLast ? balance : installmentAmount.minus(interest);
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
