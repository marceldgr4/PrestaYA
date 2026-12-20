import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { DocumentReviewStatus, KycDocumentType, UserRole } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import { AuditService } from '../../core/audit/audit.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import type { JwtPayload } from '../auth/services/token.service';
import { S3StorageAdapter } from './s3-storage.adapter';

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'application/pdf']);

export interface UploadedFilePayload {
  buffer: Buffer;
  size: number;
}

function detectAllowedFileType(buffer: Buffer): { mime: string; ext: string } | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { mime: 'image/png', ext: 'png' };
  }
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46
  ) {
    return { mime: 'application/pdf', ext: 'pdf' };
  }
  return null;
}

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3StorageAdapter,
    private readonly auditService: AuditService,
  ) {}

  async uploadDocument(userId: string, type: KycDocumentType, file: UploadedFilePayload) {
    if (!file || file.size === 0) {
      throw new BadRequestException('Archivo vacio o no enviado');
    }
    if (file.size > MAX_FILE_SIZE) {
      throw new BadRequestException('el archivo supera los 10MB permitido');
    }
    const detected = detectAllowedFileType(file.buffer);
    if (!detected || !ALLOWED_MIME_TYPES.has(detected.mime)) {
      throw new BadRequestException('tipo de archivo no permitido');
    }
    const sha256Hash = createHash('sha256').update(file.buffer).digest('hex');
    const storageKey = `kcy/${userId}/${type}/${randomUUID()}.${detected.ext}`;

    await this.s3.uploadPrivate({
      key: storageKey,
      body: file.buffer,
      contentType: detected.mime,
    });
    return this.prisma.kycDocument.create({
      data: {
        userId,
        type,
        storageKey,
        mimeType: detected.mime,
        sizeBytes: file.size,
        sha256Hash,
        reviewStatus: DocumentReviewStatus.PENDIENTE,
      },
      select: {
        id: true,
        type: true,
        mimeType: true,
        sizeBytes: true,
        reviewStatus: true,
        createdAt: true,
      },
    });
  }
  async getPresignedUrl(
    documentId: string,
    actor: JwtPayload,
    meta: { ipAddress?: string; correlationId: string },
  ): Promise<{ url: string; expiresInSeconds: number }> {
    const doc = await this.prisma.kycDocument.findUnique({
      where: { id: documentId },
    });
    if (!doc) {
      throw new BadRequestException('Document not found');
    }
    const isAdmin = actor.role === UserRole.ADMINISTRADOR;
    if (!isAdmin && doc.userId !== actor.sub) {
      throw new ForbiddenException('No tiene permiso para acceder a estos documentos');
    }
    const expiresInSeconds = 600;
    const url = await this.s3.getPresignedDownloadUrl(doc.storageKey, expiresInSeconds);
    if (isAdmin) {
      await this.auditService.logAction({
        actorId: actor.sub,
        actorRole: actor.role,
        action: 'DOCUMENT_PRESIGNE_DOWNLOAD',
        entityType: 'KycDocument',
        entityId: doc.id,
        ipAddress: meta.ipAddress,
        correlationId: meta.correlationId,
      });
    }
    return { url, expiresInSeconds };
  }
  async reviewDocument(
    documentId: string,
    adminId: string,
    status: DocumentReviewStatus,
    rejectionReason: string | undefined,
    meta: { ipAddress?: string; correlationId: string },
  ) {
    if (status === DocumentReviewStatus.RECHAZADO && !rejectionReason?.trim()) {
      throw new BadRequestException('El motivo de rechazo es obligatorio');
    }
    const doc = await this.prisma.kycDocument.update({
      where: { id: documentId },
      data: {
        reviewStatus: status,
        rejectionReason: status === DocumentReviewStatus.RECHAZADO ? rejectionReason : null,
        reviewedBy: adminId,
        reviewedAt: new Date(),
      },
    });
    await this.auditService.logAction({
      actorId: adminId,
      actorRole: UserRole.ADMINISTRADOR,
      action: 'Document review',
      entityType: 'KycDocument',
      entityId: doc.id,
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });
    return doc;
  }
}
