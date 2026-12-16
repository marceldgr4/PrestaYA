import { PrismaService } from '../../../core/prisma/prisma.service';
import { createHash, randomInt } from 'node:crypto';
import { BadRequestException, Injectable } from '@nestjs/common';
import { OtpPurpose } from '@prisma/client';
@Injectable()
export class OtpService {
  private readonly MAX_ATTEMPTS = 5;
  private readonly TTL_MS = 10 * 60 * 1000;

  constructor(private readonly prisma: PrismaService) {}

  private hashCode(code: string): string {
    return createHash('sha256').update(code).digest('hex');
  }

  async generate(userId: string, purpose: OtpPurpose): Promise<string> {
    const code = randomInt(100000, 999999).toString();
    const codeHash = this.hashCode(code);

    await this.prisma.otpCode.create({
      data: {
        userId,
        purpose,
        codeHash,
        expiresAt: new Date(Date.now() + this.TTL_MS),
      },
    });

    return code;
  }

  async verifyAndConsume(userId: string, purpose: OtpPurpose, code: string): Promise<void> {
    const latest = await this.prisma.otpCode.findFirst({
      where: { userId, purpose, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });

    if (!latest || latest.expiresAt < new Date()) {
      throw new BadRequestException('Código OTP inválido o expirado');
    }

    if (latest.attempts >= this.MAX_ATTEMPTS) {
      throw new BadRequestException('Máximo de intentos OTP alcanzado');
    }

    if (latest.codeHash !== this.hashCode(code)) {
      await this.prisma.otpCode.update({
        where: { id: latest.id },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException('Código OTP incorrecto');
    }

    await this.prisma.otpCode.update({
      where: { id: latest.id },
      data: { consumedAt: new Date() },
    });
  }
}
