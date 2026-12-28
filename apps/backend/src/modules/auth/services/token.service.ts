import type { UserRole } from '@prisma/client';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../core/prisma/prisma.service';
import { createHash, randomBytes } from 'node:crypto';

export interface JwtPayload {
  sub: string;
  role: UserRole;
  mfaVerified: boolean;
}
@Injectable()
export class TokenService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}
  hashToken(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }
  async issueTokens(params: {
    userId: string;
    role: UserRole;
    mfaVerified: boolean;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<{ accessToken: string; refreshToken: string }> {
    const payload: JwtPayload = {
      sub: params.userId,
      role: params.role,
      mfaVerified: params.mfaVerified,
    };
    const expiresIn = this.configService.get<JwtSignOptions['expiresIn']>(
      'JWT_ACCESS_EXPIRES_IN',
      '15m',
    );
    const accessToken = await this.jwtService.signAsync(payload, {
      secret: this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
      expiresIn,
    });
    const refreshToken = randomBytes(48).toString('hex');
    const refreshTokenHash = this.hashToken(refreshToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await this.prisma.userSession.create({
      data: {
        userId: params.userId,
        refreshTokenHash,
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
        expiresAt,
      },
    });
    return { accessToken, refreshToken };
  }
  async rotateRefreshToken(params: {
    refreshToken: string;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<{ accessToken: string; refreshToken: string; userId: string }> {
    const hash = this.hashToken(params.refreshToken);
    const session = await this.prisma.userSession.findUnique({
      where: { refreshTokenHash: hash },
      include: { user: true },
    });
    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      throw new UnauthorizedException('Session invalida');
    }
    await this.prisma.userSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });
    const tokens = await this.issueTokens({
      userId: session.userId,
      role: session.user.role,
      mfaVerified: !session.user.mfaEnabled,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
    });
    return { ...tokens, userId: session.userId };
  }
  async revokeSession(refreshToken: string): Promise<void> {
    const hash = this.hashToken(refreshToken);
    await this.prisma.userSession.updateMany({
      where: { refreshTokenHash: hash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
