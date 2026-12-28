import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DocumentModule } from '../documents/document.module';
import { ContractsService } from './contracts.service';
import { ContractPdfService } from './contract-pdf.service';
import { ContractsController } from './contracts.controller';

@Module({
  imports: [AuthModule, DocumentModule],
  controllers: [ContractsController],
  providers: [ContractsService, ContractPdfService],
  exports: [ContractsService],
})
export class ContractsModule {}
