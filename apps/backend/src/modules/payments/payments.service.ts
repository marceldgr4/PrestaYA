import {
  AllocationComponent,
  InstallmentStatus,
  LoanStatus,
  PaymentSubmissionStatus,
  UserRole,
  type Payment,
  type PaymentSubmission,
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
import { ReconcilePaymentDto, RejectPaymentDto, SubmitPaymentDto } from './dto/payments.dto';
import Decimal from 'decimal.js';
import type { RequestMeta } from '../../common/decorators/request-meta.decorator';
import { randomUUID } from 'node:crypto';

interface LockedLoanRow {
  id: string;
  outstanding_balance_cop: string;
  status: LoanStatus;
}

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async submitPayment(
    loanId: string,
    userId: string,
    dto: SubmitPaymentDto,
    meta: RequestMeta,
  ): Promise<PaymentSubmission> {
    const loan = await this.prisma.loan.findUnique({
      where: { id: loanId },
      select: { id: true, userId: true, status: true },
    });
    if (!loan) {
      throw new NotFoundException('Prestamo no encontrado');
    }
    if (loan.userId !== userId) {
      throw new ForbiddenException('No tiene permiso para reportar pagos en este préstamo');
    }
    if (loan.status === LoanStatus.PAGADO) {
      throw new BadRequestException('estado prestamo ya se encuentra pagado');
    }
    const submission = await this.prisma.paymentSubmission.create({
      data: {
        loanId: loan.id,
        userId,
        reportedAmountCop: new Decimal(dto.reportedAmountCop).toFixed(2),
        bankReference: dto.bankReference.trim(),
        receiptStorageKey: dto.receiptStorageKey,
        paidDate: new Date(dto.paidDate),
        status: PaymentSubmissionStatus.EN_REVISION,
      },
    });
    await this.auditService.logAction({
      actorId: userId,
      actorRole: UserRole.USUARIO,
      action: 'PAYMENT_SUBMITTED',
      entityType: submission.id,
      entityId: submission.id,
      afterState: {
        loanId: loan.id,
        reportedAmountCop: submission.reportedAmountCop.toString(),
        bankReference: submission.bankReference,
        status: submission.status,
      },
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });
    return submission;
  }
  async listMySubmissions(userId: string): Promise<PaymentSubmission[]> {
    return this.prisma.paymentSubmission.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async listAdminPending(status?: PaymentSubmissionStatus): Promise<unknown[]> {
    return this.prisma.paymentSubmission.findMany({
      where: status ? { status } : { status: PaymentSubmissionStatus.EN_REVISION },
      select: {
        id: true,
        loanId: true,
        reportedAmountCop: true,
        bankReference: true,
        receiptStorageKey: true,
        status: true,
        reviewReason: true,
        loan: {
          select: {
            loanNumber: true,
            outstandingBalanceCop: true,
            status: true,
          },
        },
        user: {
          select: {
            id: true,
            email: true,
            profile: {
              select: {
                firstName: true,
                lastName: true,
                documentMasked: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }
  async reconcilePayment(
    submissionId: string,
    adminId: string,
    dto: ReconcilePaymentDto,
    idempotencyKey: string,
    meta: RequestMeta,
  ): Promise<Payment> {
    const existingPayment = await this.prisma.payment.findUnique({
      where: { idempotencyKey },
      include: { allocations: true },
    });
    if (existingPayment) {
      if (existingPayment.submissionId !== submissionId) {
        throw new ConflictException(' Idempotency-key ya utilizado para comprobante');
      }
      return existingPayment;
    }
    const submission = await this.prisma.paymentSubmission.findUnique({
      where: { id: submissionId },
      include: { payment: true },
    });
    if (!submission) {
      throw new NotFoundException('Reporte de pago no encontrado');
    }
    if (submission.payment) {
      throw new ConflictException('este comprovante ya fue conciliado');
    }
    if (
      submission.status != PaymentSubmissionStatus.EN_REVISION &&
      submission.status != PaymentSubmissionStatus.ACLARACION_SOLICITADA
    ) {
      throw new BadRequestException(
        `el comprobante no puede conciliarse en estado ${submission.status}`,
      );
    }
    const amountToApply = new Decimal(
      dto.confirmedAmountCop != undefined
        ? dto.confirmedAmountCop
        : submission.reportedAmountCop.toString(),
    );
    const receiptNumber = `REC-${new Date().getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`;

    const payment = await this.prisma.$transaction(async (tx) => {
      const lockedLoans = await tx.$queryRaw<LockedLoanRow[]>`
        SELECT id, outstanding_balance_cop, status
        FROM loans
        WHERE id = ${submission.loanId}::uuid
      FOR
        UPDATE`;
      const lockedLoan = lockedLoans[0];
      if (!lockedLoan) {
        throw new NotFoundException('Préstamo asociado no encontrado');
      }
      if (lockedLoan.status === LoanStatus.PAGADO) {
        throw new BadRequestException('el préstamo ya esta pagado en su totalidad');
      }
      const currentSub = await tx.paymentSubmission.findUniqueOrThrow({
        where: { id: submission.id },
        select: { status: true },
      });
      if (
        currentSub.status !== PaymentSubmissionStatus.EN_REVISION &&
        currentSub.status !== PaymentSubmissionStatus.ACLARACION_SOLICITADA
      ) {
        throw new ConflictException('el comprobante ya fue procesado por otro administrador');
      }
      const pendingInstallments = await tx.installment.findMany({
        where: {
          loanId: submission.loanId,
          status: { not: InstallmentStatus.PAGADA },
        },
        orderBy: { installmentNumber: 'asc' },
      });

      let remaining = amountToApply;
      let totalPrincipalPaid = new Decimal(0);
      const allocationsToCreate: Array<{
        installmentId: string;
        component: AllocationComponent;
        amountCop: string;
      }> = [];

      for (const inst of pendingInstallments) {
        if (remaining.lte(0)) break;

        let alreadyPaid = new Decimal(inst.paidAmountCop.toString());
        const lateFeeDue = new Decimal(inst.lateFeeCop.toString());
        const interestDue = new Decimal(inst.interestCop.toString());
        const principalDue = new Decimal(inst.principalCop.toString());
        const totalDue = lateFeeDue.plus(interestDue).plus(principalDue);

        if (alreadyPaid.gte(totalDue)) continue;

        // Prelación: 1) mora, 2) interés, 3) capital
        const paidIntoLateFee = Decimal.min(alreadyPaid, lateFeeDue);
        const unpaidLateFee = lateFeeDue.minus(paidIntoLateFee);
        let leftFromAlreadyPaid = alreadyPaid.minus(paidIntoLateFee);

        const paidIntoInterest = Decimal.min(leftFromAlreadyPaid, interestDue);
        const unpaidInterest = interestDue.minus(paidIntoInterest);
        leftFromAlreadyPaid = leftFromAlreadyPaid.minus(paidIntoInterest);

        const paidIntoPrincipal = Decimal.min(leftFromAlreadyPaid, principalDue);
        const unpaidPrincipal = principalDue.minus(paidIntoPrincipal);

        const applyLateFee = Decimal.min(remaining, unpaidLateFee);
        if (applyLateFee.gt(0)) {
          allocationsToCreate.push({
            installmentId: inst.id,
            component: AllocationComponent.LATE_FEE,
            amountCop: applyLateFee.toFixed(2),
          });
          remaining = remaining.minus(applyLateFee);
          alreadyPaid = alreadyPaid.plus(applyLateFee);
        }

        const applyInterest = Decimal.min(remaining, unpaidInterest);
        if (applyInterest.gt(0)) {
          allocationsToCreate.push({
            installmentId: inst.id,
            component: AllocationComponent.INTEREST,
            amountCop: applyInterest.toFixed(2),
          });
          remaining = remaining.minus(applyInterest);
          alreadyPaid = alreadyPaid.plus(applyInterest);
        }

        const applyPrincipal = Decimal.min(remaining, unpaidPrincipal);
        if (applyPrincipal.gt(0)) {
          allocationsToCreate.push({
            installmentId: inst.id,
            component: AllocationComponent.PRINCIPAL,
            amountCop: applyPrincipal.toFixed(2),
          });
          remaining = remaining.minus(applyPrincipal);
          alreadyPaid = alreadyPaid.plus(applyPrincipal);
          totalPrincipalPaid = totalPrincipalPaid.plus(applyPrincipal);
        }

        const isFullyPaid = alreadyPaid.gte(totalDue);
        await tx.installment.update({
          where: { id: inst.id },
          data: {
            paidAmountCop: alreadyPaid.toFixed(2),
            status: isFullyPaid ? InstallmentStatus.PAGADA : InstallmentStatus.PAGADA_PARCIAL,
            paidAt: isFullyPaid ? new Date() : null,
          },
        });
      }

      const previousBalance = new Decimal(lockedLoan.outstanding_balance_cop);
      const newBalance = Decimal.max(previousBalance.minus(totalPrincipalPaid), new Decimal(0));
      const isPaidOff = newBalance.eq(0);

      await tx.loan.update({
        where: { id: submission.loanId },
        data: {
          outstandingBalanceCop: newBalance.toFixed(2),
          status: isPaidOff ? LoanStatus.PAGADO : lockedLoan.status,
          paidOffAt: isPaidOff ? new Date() : null,
        },
      });

      await tx.paymentSubmission.update({
        where: { id: submission.id },
        data: {
          status: PaymentSubmissionStatus.APROBADO,
          reviewedById: adminId,
          reviewedAt: new Date(),
        },
      });

      const createdPayment = await tx.payment.create({
        data: {
          receiptNumber,
          submissionId: submission.id,
          loanId: submission.loanId,
          reconciledById: adminId,
          idempotencyKey,
          amountCop: amountToApply.toFixed(2),
          allocations: {
            create: allocationsToCreate,
          },
        },
        include: { allocations: true },
      });

      return createdPayment;
    });

    await this.auditService.logAction({
      actorId: adminId,
      actorRole: UserRole.ADMINISTRADOR,
      action: 'PAYMENT_RECONCILED',
      entityType: 'Payment',
      entityId: payment.id,
      afterState: {
        receiptNumber: payment.receiptNumber,
        submissionId: submission.id,
        loanId: submission.loanId,
        amountCop: amountToApply.toFixed(2),
      },
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });

    return payment;
  }

  async rejectOrRequestClarification(
    submissionId: string,
    adminId: string,
    dto: RejectPaymentDto,
    meta: RequestMeta,
  ): Promise<PaymentSubmission> {
    if (
      dto.status !== PaymentSubmissionStatus.RECHAZADO &&
      dto.status !== PaymentSubmissionStatus.ACLARACION_SOLICITADA
    ) {
      throw new BadRequestException('Estado inválido para rechazo o aclaración');
    }

    const submission = await this.prisma.paymentSubmission.findUnique({
      where: { id: submissionId },
      select: { id: true, status: true },
    });
    if (!submission) {
      throw new NotFoundException('Reporte de pago no encontrado');
    }
    if (submission.status === PaymentSubmissionStatus.APROBADO) {
      throw new ConflictException('No se puede rechazar un pago ya conciliado');
    }

    const updated = await this.prisma.paymentSubmission.update({
      where: { id: submissionId },
      data: {
        status: dto.status,
        reviewReason: dto.reason.trim(),
        reviewedById: adminId,
        reviewedAt: new Date(),
      },
    });

    await this.auditService.logAction({
      actorId: adminId,
      actorRole: UserRole.ADMINISTRADOR,
      action: 'PAYMENT_REVIEWED',
      entityType: 'PaymentSubmission',
      entityId: submissionId,
      beforeState: { status: submission.status },
      afterState: { status: updated.status, reason: updated.reviewReason },
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });

    return updated;
  }
}
