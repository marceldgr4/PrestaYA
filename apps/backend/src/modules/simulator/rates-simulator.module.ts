import { Module } from '@nestjs/common';
import { SimulatorController } from './simulator.controller';
import { LegalRatePolicy } from '../rates/legal-rate.policy';
import { FinancialCalculatorService } from './financial-calculator.service';
import { SimulatorService } from './simulator.service';

@Module({
  controllers: [SimulatorController],
  providers: [LegalRatePolicy, FinancialCalculatorService, SimulatorService],
  exports: [LegalRatePolicy, FinancialCalculatorService],
})
export class RatesSimulatorModule {}
