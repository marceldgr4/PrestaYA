import { BadRequestException, Injectable } from '@nestjs/common';
import { generateSecret, generateURI, verifySync } from 'otplib';
import { PrismaService } from '../../../core/prisma/prisma.service';

@Injectable()
export class MfaService {
  constructor(private readonly prisma: PrismaService) {}
  async setup(userId: string, email: string): Promise<{ secret: string; otpauthUrl: string }> {
    const secret = generateSecret();
    const otpauthUrl = generateURI({
      issuer: 'PrestaYA',
      label: email,
      secret,
    });

    await this.prisma.user.update({
      where: { id: userId },
      data: { mfaSecretEncrypted: secret },
    });
    return { secret, otpauthUrl };
  }
  async verifyAndEnable(userId: string, totpCode: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user?.mfaSecretEncrypted) {
      throw new BadRequestException('MFA no inicializado');
    }
    const { valid } = verifySync({
      token: totpCode,
      secret: user.mfaSecretEncrypted,
    });
    if (!valid) {
      throw new BadRequestException('codigo totp invalido');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { mfaEnabled: true },
    });
  }
  verifyCode(secret: string, totpCode: string): boolean {
    return verifySync({ token: totpCode, secret }).valid;
  }
}
