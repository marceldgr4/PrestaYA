import {
  ApplicationStatus,
  ContractStatus,
  PaymentFrequency,
  UserRole,
  type Loan,
} from '@prisma/client';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service';
import { AuditService } from '../../core/audit/audit.service';
import { RegisterDisbursementDto } from './dto/loans.dto';
import type { RequestMeta } from '../../common/decorators/request-meta.decorator';
import Decimal from 'decimal.js';
import { InstallmentPreview } from '../simulator/financial-calculator.service';
import { randomUUID } from 'node:crypto';
import { InstallmentStatus, LoanStatus } from '@prestaya/shared';
import { JwtPayload } from '../auth/services/token.service';

function addPeriod(baseDate: Date, frequency: PaymentFrequency, step: number): Date {
  const date = new Date(baseDate.getTime());
  if (frequency === PaymentFrequency.SEMANAL) {
    date.setUTCDate(date.getUTCDate() + 7 * step);
  } else if (frequency === PaymentFrequency.QUINCENAL) {
    date.setUTCDate(date.getUTCMonth() + 15 * step);
  } else {
    date.setUTCMonth(date.getUTCMonth() + step);
  }
  return date;
}

@Injectable()
export class LoansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}
  async registerDisbursement(
    applicationId: string,
    adminId: string,
    dto: RegisterDisbursementDto,
    idempotencyKey: string,
    meta: RequestMeta,
  ): Promise<Loan> {
    const existingByKey = await this.prisma.disbursement.findUnique({
      where: { idempotencyKey },
      include: { loan: true },
    });
    if (existingByKey) {
      if (existingByKey.applicationId !== applicationId) {
        throw new ConflictException('Idempotency-key ya utilizada para otra solicitud');
      }
      if (existingByKey.loan) {
        return existingByKey.loan;
      }
    }
    const application = await this.prisma.loanApplication.findUnique({
      where: { id: applicationId },
      include: {
        quote: { include: { ratePolicy: true } },
        contract: true,
        disbursement: true,
      },
    });
    if (!application) {
      throw new NotFoundException('Solicitud no encontrada');
    }
    if (application.status !== ApplicationStatus.LISTA_PARA_DESEMBOLSO) {
      throw new BadRequestException(
        'Solo se puede desembolsar solicitudes en estado LISTA_PARA_DESEMBOLSO',
      );
    }
    if (!application.contract || application.contract.status !== ContractStatus.ACEPTADO) {
      throw new BadRequestException('La solicitud no tiene un contrato electronico aceptado ');
    }
    if (application.disbursement) {
      throw new ConflictException('esta solicitud ya fue desembolsada ');
    }
    const disbursedAt = dto.disbursedAt ? new Date(dto.disbursedAt) : new Date();
    const principalCop = new Decimal(application.quote.requestedAmountCop.toString());
    const schedule = application.quote.scheduleSnapshot as unknown as InstallmentPreview[];
    const loanNumber = `LOAN-${new Date().getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`;

    const loan = await this.prisma.$transaction(async (tx) => {
      const disbursement = await tx.disbursement.create({
        data: {
          applicationId: application.id,
          payoutDestinationId: application.payoutDestinationId,
          recordedById: adminId,
          idempotencyKey,
          bankReference: dto.bankReference,
          amountCop: principalCop.toFixed(2),
          receiptStorageKey: dto.receiptStorageKey,
          disbursedAt,
        },
      });
      const createdLoan = await tx.loan.create({
        data: {
          loanNumber,
          userId: application.userId,
          applicationId: application.id,
          disbursementId: disbursement.id,
          principalCop: principalCop.toFixed(2),
          outstandingBalanceCop: principalCop.toFixed(2),
          effectiveAnnualRate: application.quote.effectiveAnnualRate,
          frequency: application.quote.frequency,
          termCount: application.quote.termCount,
          graceDays: application.quote.ratePolicy.graceDays,
          status: LoanStatus.ACTIVO,
          disbursedAt,
        },
      });

      await tx.installment.createMany({
        data: schedule.map((item) => ({
          loanId: createdLoan.id,
          installmentNumber: item.installmentNumber,
          dueDate: addPeriod(disbursedAt, application.quote.frequency, item.installmentNumber),
          principalCop: new Decimal(item.principalCop).toFixed(2),
          interestCop: new Decimal(item.interestCop).toFixed(2),
          totalCop: new Decimal(item.totalCop).toFixed(2),
          status: InstallmentStatus.PENDIENTE,
        })),
      });

      await tx.loanApplication.update({
        where: { id: application.id },
        data: { status: ApplicationStatus.DESEMBOLSADA },
      });

      await tx.applicationEvent.create({
        data: {
          applicationId: application.id,
          actorId: adminId,
          fromStatus: application.status,
          toStatus: ApplicationStatus.DESEMBOLSADA,
          comment: `Desembolso registrado (Ref: ${dto.bankReference}, Préstamo: ${loanNumber})`,
        },
      });

      return createdLoan;
    });

    await this.auditService.logAction({
      actorId: adminId,
      actorRole: UserRole.ADMINISTRADOR,
      action: 'LOAN_DISBURSED',
      entityType: 'Loan',
      entityId: loan.id,
      afterState: {
        loanNumber: loan.loanNumber,
        applicationId: application.id,
        bankReference: dto.bankReference,
        principalCop: principalCop.toFixed(2),
      },
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });

    return loan;
  }

  async listMyLoans(userId: string): Promise<Loan[]> {
    return this.prisma.loan.findMany({
      where: { userId },
      include: { installments: { orderBy: { installmentNumber: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getLoanDetail(loanId: string, actor: JwtPayload): Promise<Loan> {
    const loan = await this.prisma.loan.findUnique({
      where: { id: loanId },
      include: { installments: { orderBy: { installmentNumber: 'asc' } } },
    });
    if (!loan) {
      throw new NotFoundException('Préstamo no encontrado');
    }
    if (actor.role !== UserRole.ADMINISTRADOR && loan.userId !== actor.sub) {
      throw new ForbiddenException('No tienes permiso para acceder a este préstamo');
    }
    return loan;
  }

  async listAdminLoans(status?: LoanStatus): Promise<unknown[]> {
    return this.prisma.loan.findMany({
      where: status ? { status } : undefined,
      select: {
        id: true,
        loanNumber: true,
        principalCop: true,
        outstandingBalanceCop: true,
        effectiveAnnualRate: true,
        frequency: true,
        termCount: true,
        status: true,
        disbursedAt: true,
        user: {
          select: {
            id: true,
            email: true,
            profile: {
              select: { firstName: true, lastName: true, documentMasked: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async updateOverdueStatuses(): Promise<{ updatedUpcoming: number; updatedOverdue: number }> {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    const threeDaysFromNow = new Date(today.getTime());
    threeDaysFromNow.setUTCDate(threeDaysFromNow.getUTCDate() + 3);

    const upcomingResult = await this.prisma.installment.updateMany({
      where: {
        status: InstallmentStatus.PENDIENTE,
        dueDate: { gte: today, lte: threeDaysFromNow },
      },
      data: { status: InstallmentStatus.PROXIMO_A_VENCER },
    });

    const overdueResult = await this.prisma.installment.updateMany({
      where: {
        status: { in: [InstallmentStatus.PENDIENTE, InstallmentStatus.PROXIMO_A_VENCER] },
        dueDate: { lt: today },
      },
      data: { status: InstallmentStatus.EN_MORA },
    });

    return {
      updatedUpcoming: upcomingResult.count,
      updatedOverdue: overdueResult.count,
    };
  }
}
