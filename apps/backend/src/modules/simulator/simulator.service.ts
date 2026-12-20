import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service';
import { LegalRatePolicy } from '../rates/legal-rate.policy';
import { FinancialCalculatorService } from './financial-calculator.service';
import type { SimulatorDto } from './dto/simulator.dto';
import Decimal from 'decimal.js';

@Injectable()
export class SimulatorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly legalRatePolicy: LegalRatePolicy,
    private readonly calculator: FinancialCalculatorService,
  ) {}
  async simulate(dto: SimulatorDto) {
    const policy = await this.prisma.ratePolicy.findFirst({
      where: { isEnabledForProduction: true, frequency: dto.frequency },
      orderBy: { effectiveFrom: 'desc' },
    });
    if (!policy) {
      throw new NotFoundException('No hay política de tasa activa configurada');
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
