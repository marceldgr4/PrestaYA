import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ApplicationStatus, UserRole } from '@prisma/client';
import { AuditService } from '../../core/audit/audit.service';
import { PrismaService } from '../../core/prisma/prisma.service';

import type { CreateApplicationDto, DecideApplicationDto } from './dto/applications.dto';
import UsersService from '../users/users.service';

@Injectable()
export class ApplicationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
    private readonly auditService: AuditService,
  ) {}

  async createApplication(
    userId: string,
    dto: CreateApplicationDto,
    idempotencyKey: string,
    meta: { ipAddress?: string; correlationId: string },
  ) {
    const hasKyc = await this.usersService.hasCompletedKycAndConsents(userId);
    if (!hasKyc) {
      throw new BadRequestException(
        'Debes completar tu perfil KYC y aceptar todos los consentimientos legales antes de solicitar un crédito',
      );
    }

    const existingIdempotency = await this.prisma.loanApplication.findUnique({
      where: { idempotencyKey },
    });
    if (existingIdempotency) {
      if (existingIdempotency.userId !== userId) {
        throw new ConflictException('Idempotency-Key ya utilizada por otro usuario');
      }
      return existingIdempotency;
    }

    const quote = await this.prisma.loanQuote.findUnique({
      where: { id: dto.quoteId },
    });
    if (!quote || quote.expiresAt < new Date()) {
      throw new BadRequestException('La cotización seleccionada no existe o ha expirado');
    }

    const payout = await this.prisma.payoutDestination.findFirst({
      where: { id: dto.payoutDestinationId, userId },
    });
    if (!payout) {
      throw new NotFoundException('Destino de desembolso no encontrado o no pertenece al usuario');
    }

    const requestedAmountCop = quote.requestedAmountCop;
    const requiresPriorityReview = requestedAmountCop.greaterThan(500000);

    const application = await this.prisma.$transaction(async (tx) => {
      const app = await tx.loanApplication.create({
        data: {
          userId,
          quoteId: dto.quoteId,
          payoutDestinationId: dto.payoutDestinationId,
          idempotencyKey,
          requestedAmountCop,
          requiresPriorityReview,
          status: ApplicationStatus.RADICADA,
        },
      });

      await tx.applicationEvent.create({
        data: {
          applicationId: app.id,
          actorId: userId,
          toStatus: ApplicationStatus.RADICADA,
          comment: 'Solicitud radicada por el usuario',
        },
      });

      return app;
    });

    await this.auditService.logAction({
      actorId: userId,
      action: 'APPLICATION_CREATED',
      entityType: 'LoanApplication',
      entityId: application.id,
      afterState: {
        status: application.status,
        requestedAmountCop: application.requestedAmountCop.toString(),
      },
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });

    return application;
  }

  async listMyApplications(userId: string) {
    return this.prisma.loanApplication.findMany({
      where: { userId },
      include: {
        quote: true,
        payoutDestination: {
          select: {
            id: true,
            type: true,
            bankName: true,
            accountIdentifierMasked: true,
            holderName: true,
            isDefault: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async listAdminInbox(status?: ApplicationStatus) {
    return this.prisma.loanApplication.findMany({
      where: status ? { status } : undefined,
      include: {
        user: {
          select: {
            id: true,
            email: true,
            phone: true,
            role: true,
            accountStatus: true,
            profile: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                documentType: true,
                documentMasked: true,
                city: true,
                department: true,
                kycVerifiedAt: true,
              },
            },
          },
        },
        quote: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async decideApplication(
    applicationId: string,
    adminId: string,
    dto: DecideApplicationDto,
    meta: { ipAddress?: string; correlationId: string },
  ) {
    const app = await this.prisma.loanApplication.findUnique({
      where: { id: applicationId },
    });
    if (!app) {
      throw new NotFoundException('Solicitud no encontrada');
    }

    if (app.userId === adminId) {
      throw new ForbiddenException(
        'Un administrador no puede aprobar o rechazar su propia solicitud',
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const updatedApp = await tx.loanApplication.update({
        where: { id: applicationId },
        data: {
          status: dto.decision,
          decisionReason: dto.reason,
          decidedBy: adminId,
          decidedAt: new Date(),
        },
      });

      await tx.applicationEvent.create({
        data: {
          applicationId,
          actorId: adminId,
          fromStatus: app.status,
          toStatus: dto.decision,
          comment: dto.reason,
        },
      });

      return updatedApp;
    });

    await this.auditService.logAction({
      actorId: adminId,
      actorRole: UserRole.ADMINISTRADOR,
      action: 'APPLICATION_DECISION',
      entityType: 'LoanApplication',
      entityId: applicationId,
      beforeState: { status: app.status },
      afterState: { status: dto.decision, reason: dto.reason },
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });

    return updated;
  }
}
