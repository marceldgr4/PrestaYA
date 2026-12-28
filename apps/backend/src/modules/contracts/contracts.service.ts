import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service';
import { ContractPdfService } from './contract-pdf.service';
import { S3StorageAdapter } from '../documents/s3-storage.adapter';
import { AuditService } from '../../core/audit/audit.service';
import { randomUUID } from 'node:crypto';
import { ApplicationStatus, ContractStatus, UserRole } from '@prisma/client';
import { JwtPayload } from '../auth/services/token.service';
import type { AcceptContractDto } from './dto/contracts.dto';

import { PasswordService } from '../auth/services/password.service';

const CONTRACT_TEMPLATE_VERSION = 'v1.0.0';
const CONTRACT_EXPIRATION_HOURS = 72;

@Injectable()
export class ContractsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pdfService: ContractPdfService,
    private readonly s3: S3StorageAdapter,
    private readonly passwordService: PasswordService,
    private readonly auditService: AuditService,
  ) {}

  async generateForApplication(
    applicationId: string,
    adminId: string,
    meta: { ipAddress: string; correlationId: string },
  ) {
    const application = await this.prisma.loanApplication.findUnique({
      where: { id: applicationId },
      include: {
        quote: true,
        user: { include: { profile: true } },
        contract: true,
      },
    });
    if (!application) {
      throw new NotFoundException('Solicitud no encontrada');
    }
    if (application.status !== ApplicationStatus.APROBADA) {
      throw new BadRequestException(
        'Solo se puede generar contrato para solicitudes en estado APROBADA',
      );
    }
    if (application.contract) {
      throw new ConflictException('Esta solicitud ya tiene un contrato generado');
    }
    const contractNumber = `PY-${new Date().getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`;
    const borrowerName = application.user.profile
      ? `${application.user.profile.firstName} ${application.user.profile.lastName}`
      : application.user.email;
    const documentMasked = application.user.profile?.documentMasked ?? 'N/A';

    const termsSnapshot = {
      contractNumber,
      templateVersion: CONTRACT_TEMPLATE_VERSION,
      borrowerName,
      documentMasked,
      requestedAmountCop: application.quote.requestedAmountCop.toFixed(0),
      termCount: application.quote.termCount,
      frequency: application.quote.frequency,
      effectiveAnnualRate: application.quote.effectiveAnnualRate.toFixed(4),
      installmentAmountCop: application.quote.installmentAmount.toFixed(0),
      totalInterestCop: application.quote.totalInterestCop.toFixed(0),
      totalPayableCop: application.quote.totalPayableCop.toFixed(0),
      generatedAt: new Date().toISOString(),
    };
    const { buffer, sha256 } = this.pdfService.generate(termsSnapshot);
    const storageKey = `contracts/${application.userId}/${contractNumber}.pdf`;
    await this.s3.uploadPrivate({
      key: storageKey,
      body: buffer,
      contentType: `application/pdf`,
    });
    const expiresAt = new Date(Date.now() + CONTRACT_EXPIRATION_HOURS * 60 * 60 * 1000);

    const contract = await this.prisma.loanContract.create({
      data: {
        applicationId: application.id,
        contractNumber,
        templateVersion: CONTRACT_TEMPLATE_VERSION,
        storageKey,
        contractHashSha256: sha256,
        termsSnapshot,
        status: ContractStatus.PENDIENTE_ACEPTACION,
        expiresAt,
      },
    });

    await this.auditService.logAction({
      actorId: adminId,
      actorRole: UserRole.ADMINISTRADOR,
      action: 'CONTRACT_GENERATED',
      entityType: 'LoanContract',
      entityId: contract.id,
      afterState: {
        applicationId: application.id,
        contractNumber,
        contractHashSha256: sha256,
        expiresAt: expiresAt.toISOString(),
      },
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });

    return contract;
  }

  async getContractDownloadUrl(
    contractId: string,
    actor: JwtPayload,
    meta: { ipAddress?: string; correlationId: string },
  ) {
    const contract = await this.prisma.loanContract.findUnique({
      where: { id: contractId },
      include: { application: { select: { userId: true } } },
    });

    if (!contract) {
      throw new NotFoundException('Contrato no encontrado');
    }

    const isAdmin = actor.role === UserRole.ADMINISTRADOR;
    if (!isAdmin && contract.application.userId !== actor.sub) {
      throw new ForbiddenException('No tienes permiso para acceder a este contrato');
    }

    const expiresInSeconds = 600;
    const url = await this.s3.getPresignedDownloadUrl(contract.storageKey, expiresInSeconds);

    if (isAdmin) {
      await this.auditService.logAction({
        actorId: actor.sub,
        actorRole: actor.role,
        action: 'CONTRACT_PRESIGNED_DOWNLOAD',
        entityType: 'LoanContract',
        entityId: contract.id,
        ipAddress: meta.ipAddress,
        correlationId: meta.correlationId,
      });
    }

    return {
      contractId: contract.id,
      contractHashSha256: contract.contractHashSha256,
      url,
      expiresInSeconds,
    };
  }

  async acceptContract(
    contractId: string,
    userId: string,
    dto: AcceptContractDto,
    meta: { ipAddress?: string; userAgent?: string; correlationId: string },
  ) {
    if (!dto.accepted) {
      throw new BadRequestException('Debes aceptar expresamente los términos del contrato');
    }

    const contract = await this.prisma.loanContract.findUnique({
      where: { id: contractId },
      include: { application: { include: { user: true } } },
    });

    if (!contract) {
      throw new NotFoundException('Contrato no encontrado');
    }
    if (contract.application.userId !== userId) {
      throw new ForbiddenException('No tienes permiso para aceptar este contrato');
    }
    if (contract.status !== ContractStatus.PENDIENTE_ACEPTACION) {
      throw new ConflictException(
        `El contrato no está pendiente de aceptación (${contract.status})`,
      );
    }
    if (contract.expiresAt < new Date()) {
      throw new BadRequestException('La oferta contractual ha expirado');
    }

    const validPassword = await this.passwordService.verify(
      contract.application.user.passwordHash,
      dto.verificationSecret,
    );
    if (!validPassword) {
      throw new ForbiddenException('Verificación de identidad fallida');
    }

    const now = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      const acceptedContract = await tx.loanContract.update({
        where: { id: contract.id },
        data: {
          status: ContractStatus.ACEPTADO,
          acceptedAt: now,
          acceptedIp: meta.ipAddress,
          acceptedUserAgent: meta.userAgent,
        },
      });

      await tx.loanApplication.update({
        where: { id: contract.applicationId },
        data: { status: ApplicationStatus.LISTA_PARA_DESEMBOLSO },
      });

      await tx.applicationEvent.create({
        data: {
          applicationId: contract.applicationId,
          actorId: userId,
          fromStatus: contract.application.status,
          toStatus: ApplicationStatus.LISTA_PARA_DESEMBOLSO,
          comment: `Contrato ${contract.contractNumber} aceptado electrónicamente (SHA-256: ${contract.contractHashSha256})`,
        },
      });

      return acceptedContract;
    });

    await this.auditService.logAction({
      actorId: userId,
      actorRole: UserRole.USUARIO,
      action: 'CONTRACT_ACCEPTED',
      entityType: 'LoanContract',
      entityId: contract.id,
      afterState: {
        status: updated.status,
        contractHashSha256: contract.contractHashSha256,
        acceptedAt: now.toISOString(),
      },
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });

    return updated;
  }

  async expireOverdueContracts(): Promise<{ expiredCount: number }> {
    const now = new Date();
    const overdue = await this.prisma.loanContract.findMany({
      where: {
        status: ContractStatus.PENDIENTE_ACEPTACION,
        expiresAt: { lt: now },
      },
      select: { id: true, applicationId: true },
    });

    if (overdue.length === 0) {
      return { expiredCount: 0 };
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.loanContract.updateMany({
        where: { id: { in: overdue.map((c) => c.id) } },
        data: { status: ContractStatus.EXPIRADO },
      });

      await tx.loanApplication.updateMany({
        where: { id: { in: overdue.map((c) => c.applicationId) } },
        data: { status: ApplicationStatus.EXPIRADA },
      });
    });

    return { expiredCount: overdue.length };
  }
}
