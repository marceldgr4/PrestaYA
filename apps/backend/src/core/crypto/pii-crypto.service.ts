import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';

@Injectable()
export class PiiCryptoService {
  private readonly encryptionKey: Buffer;
  private readonly hmacSecret: string;

  constructor(configService: ConfigService) {
    const rawKey = configService.getOrThrow<string>('PII_ENCRYPTION_KEY');
    this.encryptionKey = Buffer.from(rawKey, 'hex');
    this.hmacSecret = configService.getOrThrow<string>('PII_HMAC_SECRET');
  }
  encrypt(plainText: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.encryptionKey, iv);
    const encrypted = Buffer.concat([cipher.update(plainText, 'utf-8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
  }
  decrypt(payload: string): string {
    const [ivHex, authTagHex, encryptedHex] = payload.split(':');
    const decipher = createDecipheriv('aes-256-gcm', this.encryptionKey, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(encryptedHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf-8');
  }
  hmacHash(value: string): string {
    return createHmac('sha256', this.hmacSecret).update(value.trim()).digest('hex');
  }
  mask(value: string, visibleLast = 4): string {
    const clear = value.trim();
    if (clear.length <= visibleLast) return '****';
    return `${'*'.repeat(clear.length - visibleLast)}${clear.slice(-visibleLast)}`;
  }
}
