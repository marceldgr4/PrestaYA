import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service';
import { PiiCryptoService } from '../../core/crypto/pii-crypto.service';
import { ConsentType } from '@prisma/client';
import { AcceptConsentDto, CreatePayoutDestinationDto, UpsertProfileDto } from './dto/users.dto';
import { AuditService } from '../../core/audit/audit.service';

@Injectable()
class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly piiCrypto: PiiCryptoService,
    private readonly auditService: AuditService,
  ) {}

  async getProfile(userId: string) {
    const profile = await this.prisma.userProfile.findUnique({
      where: { userId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        documentType: true,
        documentMasked: true,
        address: true,
        city: true,
        department: true,
        kycVerifiedAt: true,
        updatedAt: true,
      },
    });
    if (!profile) {
      throw new NotFoundException('No profile found');
    }
    return profile;
  }
  async upsertProfile(
    userId: string,
    dto: UpsertProfileDto,
    meta: { ipAddress?: string; correlationId: string },
  ) {
    const documentNumberHash = this.piiCrypto.hmacHash(dto.documentNumber);
    const existingByDoc = await this.prisma.userProfile.findUnique({
      where: { documentNumberHash },
    });

    if (existingByDoc && existingByDoc.userId !== userId) {
      throw new ConflictException('El número de documento ya está registrado');
    }

    const documentNumberEncrypted = this.piiCrypto.encrypt(dto.documentNumber);
    const documentMasked = this.piiCrypto.mask(dto.documentNumber);

    const profile = await this.prisma.userProfile.upsert({
      where: { userId },
      create: {
        userId,
        firstName: dto.firstName,
        lastName: dto.lastName,
        documentType: dto.documentType,
        documentNumberEncrypted,
        documentNumberHash,
        documentMasked,
        address: dto.address,
        city: dto.city,
        department: dto.department,
      },
      update: {
        firstName: dto.firstName,
        lastName: dto.lastName,
        documentType: dto.documentType,
        documentNumberEncrypted,
        documentNumberHash,
        documentMasked,
        address: dto.address,
        city: dto.city,
        department: dto.department,
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        documentType: true,
        documentMasked: true,
        address: true,
        city: true,
        department: true,
        updatedAt: true,
      },
    });

    await this.auditService.logAction({
      actorId: userId,
      action: 'USER_PROFILE_UPSERT',
      entityType: 'UserProfile',
      entityId: profile.id,
      afterState: { documentType: profile.documentType, documentMasked: profile.documentMasked },
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });

    return profile;
  }

  async listPayoutDestinations(userId: string) {
    return this.prisma.payoutDestination.findMany({
      where: { userId },
      select: {
        id: true,
        type: true,
        bankName: true,
        accountIdentifierMasked: true,
        isDefault: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createPayoutDestination(userId: string, dto: CreatePayoutDestinationDto) {
    const accountIdentifierEncrypted = this.piiCrypto.encrypt(dto.accountIdentifier);
    const accountIdentifierMasked = this.piiCrypto.mask(dto.accountIdentifier);

    if (dto.isDefault) {
      await this.prisma.payoutDestination.updateMany({
        where: { userId, isDefault: true },
        data: { isDefault: false },
      });
    }
    return this.prisma.payoutDestination.create({
      data: {
        userId,
        type: dto.type,
        bankName: dto.bankName,
        accountIdentifierEncrypted,
        accountIdentifierMasked,
        holderName: dto.holderName,
        isDefault: dto.isDefault ?? false,
      },
      select: {
        id: true,
        type: true,
        bankName: true,
        accountIdentifierMasked: true,
        isDefault: true,
        createdAt: true,
      },
    });
  }

  async acceptConsent(
    userId: string,
    dto: AcceptConsentDto,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    return this.prisma.consent.upsert({
      where: {
        userId_type_version: {
          userId,
          type: dto.type,
          version: dto.version,
        },
      },
      create: {
        userId,
        type: dto.type,
        version: dto.version,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      update: {},
    });
  }

  async hasCompletedKycAndConsents(userId: string): Promise<boolean> {
    const [profile, consents] = await Promise.all([
      this.prisma.userProfile.findUnique({ where: { userId }, select: { id: true } }),
      this.prisma.consent.findMany({
        where: { userId },
        select: { type: true },
      }),
    ]);

    if (!profile) return false;
    const acceptedTypes = new Set(consents.map((c) => c.type));
    return (
      acceptedTypes.has(ConsentType.PRIVACY_POLICY) &&
      acceptedTypes.has(ConsentType.DATA_TREATMENT_LEY_1581) &&
      acceptedTypes.has(ConsentType.TERMS_AND_CONDITIONS)
    );
  }
}

export default UsersService;
