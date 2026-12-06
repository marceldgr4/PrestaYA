import {
  AccountStatus,
  DocumentType,
  PaymentFrequency,
  PrismaClient,
  UserRole,
} from '@prisma/client';
import { config as loadEnv } from 'dotenv';
import { createCipheriv, createHmac, randomBytes, randomUUID, scryptSync } from 'node:crypto';
import { resolve } from 'node:path';

loadEnv({ path: resolve(__dirname, '../../../.env') });

const prisma = new PrismaClient();

function hashPasswordScrypt(plainPassword: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(plainPassword, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function encryptPiiValue(plainText: string, base64OrRawKey: string): string {
  const key = createHmac('sha256', 'prestaya-key-derivation').update(base64OrRawKey).digest();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

function hashPiiLookup(plainText: string, pepper: string): string {
  return createHmac('sha256', pepper).update(plainText.trim().toUpperCase()).digest('hex');
}

async function main(): Promise<void> {
  const piiKey = process.env.PII_ENCRYPTION_KEY;
  const piiPepper = process.env.PII_HASH_PEPPER;

  if (!piiKey || !piiPepper) {
    throw new Error('Faltan PII_ENCRYPTION_KEY o PII_HASH_PEPPER en .env');
  }

  const adminEmail = process.env.INITIAL_ADMIN_EMAIL || 'admin@prestaya.local';
  const adminRawPassword = process.env.INITIAL_ADMIN_PASSWORD || 'AdminDev!2026#PrestaYA';
  const adminDocNumber = '1000000001';

  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      phone: '+573001234567',
      passwordHash: hashPasswordScrypt(adminRawPassword),
      role: UserRole.ADMINISTRADOR,
      accountStatus: AccountStatus.ACTIVO,
      profile: {
        create: {
          firstName: 'Administrador',
          lastName: 'Principal',
          documentType: DocumentType.CC,
          documentNumberEncrypted: encryptPiiValue(adminDocNumber, piiKey),
          documentNumberHash: hashPiiLookup(adminDocNumber, piiPepper),
          documentMasked: 'CC ******0001',
          address: 'Calle 100 # 15-20 Oficina 501',
          city: 'Bogotá',
          department: 'Cundinamarca',
          kycVerifiedAt: new Date(),
        },
      },
    },
  });

  const referencePolicyId = '00000000-0000-0000-0000-000000000001';
  await prisma.ratePolicy.upsert({
    where: { id: referencePolicyId },
    update: {},
    create: {
      id: referencePolicyId,
      name: 'POLITICA_REFERENCIA_DEV_2026',
      frequency: PaymentFrequency.QUINCENAL,
      nominalPeriodRate: '0.009340',
      effectiveAnnualRate: '0.250000',
      legalUsuryCapEa: '0.283400',
      amortizationMethod: 'FRENCH_FIXED_FEE',
      graceDays: 0,
      isEnabledForProduction: false,
      effectiveFrom: new Date('2026-11-01T00:00:00Z'),
      legalSourceRef: 'Referencia DOC-PRESTAYA-01 (Pendiente validación jurídica)',
      approvedById: admin.id,
    },
  });

  await prisma.auditLog.create({
    data: {
      actorId: admin.id,
      actorRole: UserRole.ADMINISTRADOR,
      action: 'SYSTEM_SEED_EXECUTED',
      entityType: 'rate_policies',
      entityId: referencePolicyId,
      afterState: { policyName: 'POLITICA_REFERENCIA_DEV_2026', isEnabledForProduction: false },
      reason: 'Inicialización semilla de desarrollo',
      correlationId: randomUUID(),
    },
  });

  console.log(`Seed completado. Admin: ${admin.email}`);
}

main()
  .catch((error: unknown) => {
    console.error('Error ejecutando seed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
