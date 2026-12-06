◊# Guía Paso a Paso: Correcciones Etapa 0 y Homologación de `@prestaya/shared` — PrestaYA

> **Código:** `DOC-PRESTAYA-FIX0-01`  
> **Versión:** `1.0.0`  
> **Fecha:** 2026-12-01  
> **Objetivo:** Aplicar de forma ordenada las **Correcciones Obligatorias Antes de Avanzar** (Etapa 0) y dejar homologado el paquete compartido **`packages/shared`** (`enums`, `schemas` Zod y `contracts`) antes de implementar el Módulo 1 (`core & audit`) y generar la primera migración de Prisma.  
> **Checklist asociado:** [`module-progress.md`](./module-progress.md) (§2.2 y §3)

---

## Índice de Pasos

1. [Paso 1: Estandarizar `.nvmrc` y confirmar limpieza de `package-lock.json`](#paso-1-estandarizar-nvmrc-y-confirmar-limpieza-de-package-lockjson)
2. [Paso 2: Corregir variable CORS en `apps/backend/src/main.ts`](#paso-2-corregir-variable-cors-en-appsbackendsrcmaints)
3. [Paso 3: Corregir `ThrottlerModule` (`ttl: 60000`) en `apps/backend/src/app.module.ts`](#paso-3-corregir-throttlermodule-ttl-60000-en-appsbackendsrcappmodulets)
4. [Paso 4: Activar modo estricto en `apps/backend/tsconfig.json`](#paso-4-activar-modo-estricto-en-appsbackendtsconfigjson)
5. [Paso 5: Instalar dependencias faltantes (`eslint`, `jest`, `decimal.js`, `swagger`) y configurar Linter + Jest](#paso-5-instalar-dependencias-faltantes-eslint-jest-decimaljs-swagger-y-configurar-linter--jest)
6. [Paso 6: Completar el `README.md` raíz del Monorepo](#paso-6-completar-el-readmemd-raíz-del-monorepo)
7. [Paso 7: Homologar `packages/shared` (Enums, Schemas Zod y Contratos) y sincronizar `schema.prisma`](#paso-7-homologar-packagesshared-enums-schemas-zod-y-contratos-y-sincronizar-schemaprisma)
8. [Paso 8: Comandos de verificación, commit y creación de rama `staging`](#paso-8-comandos-de-verificación-commit-y-creación-de-rama-staging)

---

## Paso 1: Estandarizar `.nvmrc` y confirmar limpieza de `package-lock.json`

### ¿Por qué?
- El archivo [`.nvmrc`](../../.nvmrc) indica `26`, mientras [`package.json`](../../package.json) exige `"node": ">=22.12.0"` y [`infra/docker/backend.Dockerfile`](../../infra/docker/backend.Dockerfile) usa `ARG NODE_VERSION=22-alpine` (Node 22 LTS).
- En un workspace `pnpm`, no debe existir `packages/shared/package-lock.json` (lockfile residual de `npm` ya eliminado del disco, pendiente de confirmar en Git).

### Archivo: `.nvmrc`
Reemplaza el contenido actual por:
```text
22
```

---

## Paso 2: Corregir variable CORS en `apps/backend/src/main.ts`

### ¿Por qué?
[`apps/backend/src/main.ts`](../../apps/backend/src/main.ts) leía `process.env.CORS_ALLOWED_ORIGIN` (singular), mientras [`.env.example`](../../.env.example) define `CORS_ORIGINS`. Si no coinciden, al configurar orígenes en `.env` el backend los ignorará silenciosamente.

### Archivo: `apps/backend/src/main.ts`
```typescript
import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const logger = new Logger('PrestaYABootstrap');
  const app = await NestFactory.create(AppModule);

  app.use(helmet());

  const allowedOrigins = process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean)
    : ['http://localhost:5173'];

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  app.setGlobalPrefix('api/v1');

  const port = Number(process.env.PORT) || 3000;
  await app.listen(port);
  logger.log(`API escuchando en el puerto ${port} (prefijo: /api/v1)`);
}

bootstrap();
```

---

## Paso 3: Corregir `ThrottlerModule` (`ttl: 60000`) en `apps/backend/src/app.module.ts`

### ¿Por qué?
[`apps/backend/src/app.module.ts`](../../apps/backend/src/app.module.ts) tenía `ttl: 6000` (6 segundos en lugar de 60 segundos, ya que `@nestjs/throttler` v6 mide `ttl` en milisegundos).

### Archivo: `apps/backend/src/app.module.ts`
```typescript
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60000, // 60 segundos en milisegundos
        limit: 100,
      },
    ]),
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
```

---

## Paso 4: Activar modo estricto en `apps/backend/tsconfig.json`

### ¿Por qué?
El requerimiento `RNF-11` exige `TypeScript` en modo estricto (`strict: true`). Actualmente [`apps/backend/tsconfig.json`](../../apps/backend/tsconfig.json) solo activaba tres banderas parciales y además incluía `prisma/**/*` (lo cual puede mezclar scripts CLI como `seed.ts` en el build).

### Archivo: `apps/backend/tsconfig.json`
```json
{
  "compilerOptions": {
    "module": "commonjs",
    "moduleResolution": "node",
    "declaration": true,
    "removeComments": true,
    "emitDecoratorMetadata": true,
    "experimentalDecorators": true,
    "allowSyntheticDefaultImports": true,
    "target": "ES2022",
    "sourceMap": true,
    "outDir": "./dist",
    "baseUrl": "./",
    "incremental": true,
    "skipLibCheck": true,
    "strict": true,
    "strictPropertyInitialization": false,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "forceConsistentCasingInFileNames": true
  },
  "include": ["src/**/*", "test/**/*"]
}
```
*(Nota: Se deja `"strictPropertyInitialization": false` únicamente porque los DTOs de NestJS/Swagger y entidades suelen declararse sin constructor explícito; el resto de verificaciones estrictas de `strict: true` quedan activas.)*

---

## Paso 5: Instalar dependencias faltantes (`eslint`, `jest`, `decimal.js`, `swagger`) y configurar Linter + Jest

### ¿Por qué?
- `pnpm lint` falla actualmente con `sh: eslint: command not found`.
- `pnpm test` no tiene `jest` ni configuración instalada.
- `RN-09` exige aritmética decimal exacta (`decimal.js`) para cálculos monetarios `COP`.
- El contrato OpenAPI (`/api/v1/docs`) requiere `@nestjs/swagger`.

### 5.1 Instalar paquetes desde la raíz del monorepo
```bash
# Dependencias de producción para @prestaya/backend
# Nota: @nestjs/swagger@^7.4.2 es la versión compatible con NestJS 10
pnpm --filters @prestaya/backend add decimal.js @nestjs/swagger@^7.4.2

# Dependencias de desarrollo (Linter + Pruebas) para @prestaya/backend
pnpm --filters @prestaya/backend add -D \
  eslint @eslint/js typescript-eslint eslint-config-prettier \
  jest ts-jest @types/jest supertest @types/supertest
```

### 5.2 Actualizar scripts en `apps/backend/package.json`
En ESLint v9/v10 (*Flat Config*), `--ext .ts` ya no es válido, y si la carpeta `test/` aún no tiene archivos `.ts`, ESLint falla salvo que agregues `--no-error-on-unmatched-pattern`. Además, asegúrate de **conservar** `"test": "jest"` junto a `"test:e2e"`:
```json
    "lint": "eslint \"src/**/*.ts\" \"test/**/*.ts\" --no-error-on-unmatched-pattern",
    "typecheck": "tsc --noEmit",
    "test": "jest",
    "test:e2e": "jest --config ./jest-e2e.json",
```

### 5.3 Crear `apps/backend/eslint.config.mjs`
```javascript
import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';
import eslintConfigPrettier from 'eslint-config-prettier';

export default tseslint.config(
  {
    ignores: ['dist/**', 'node_modules/**', 'prisma/**'],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  eslintConfigPrettier,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/explicit-function-return-type': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
);
```

### 5.4 Crear `apps/backend/jest.config.ts`
```typescript
import type { Config } from 'jest';

const config: Config = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  testRegex: '.*\\.spec\\.ts$',
  transform: {
    '^.+\\.ts$': 'ts-jest',
  },
  collectCoverageFrom: ['src/**/*.ts', '!src/main.ts', '!src/**/*.module.ts'],
  coverageDirectory: './coverage',
  testEnvironment: 'node',
};

export default config;
```

---

## Paso 6: Completar el `README.md` raíz del Monorepo

### ¿Por qué?
Actualmente [`README.md`](../../README.md) contiene una sola línea (`# PrestaYA`).

### Archivo: `README.md`
```markdown
# PrestaYA

Plataforma multiplataforma (Web, Android e iOS) para la gestión integral de préstamos personales en Colombia (`COP`, zona horaria `America/Bogota`).

## Arquitectura

- **Organización:** Monorepo gestionado con `pnpm workspaces`.
- **Backend (`apps/backend`):** Monolito Modular en NestJS + TypeScript + Prisma ORM + PostgreSQL 16 + BullMQ (Redis 7).
- **Web (`apps/web`):** React + Vite + TypeScript (Portal de Prestatarios y Panel Administrativo).
- **Móvil (`apps/mobile`):** React Native + Expo + TypeScript (solo Prestatarios).
- **Contratos (`packages/shared`):** Enums, interfaces DTO y esquemas Zod compartidos (`@prestaya/shared`).

## Inicio Rápido

```bash
pnpm install
pnpm secrets:generate
pnpm infra:up
pnpm infra:ps
pnpm build
```

## Documentación

Consulta el índice completo en [`docs/README.md`](./docs/README.md).
```

---

## Paso 7: Homologar `packages/shared` (Enums, Schemas Zod y Contratos) y sincronizar `schema.prisma`

### ¿Qué corrige este paso?
1. **Elimina `LoanStatus.PENDING_DISBURSEMENT`**, ya que contradice la regla **`RN-06`** (un préstamo y su calendario nacen únicamente después de aprobación admin + aceptación contractual + desembolso efectivo).
2. **Restaura los estados completos** definidos en [`requirements.md`](../requirements/requirements.md) y [`system-diagrams.md`](../diagrams/system-diagrams.md):
   - Solicitud (`ApplicationStatus`): `BORRADOR`, `EN_REVISION`, `REQUIERE_INFORMACION`, `APROBADA`, `RECHAZADA`, `EXPIRADA`, `CANCELADA`, `LISTA_PARA_DESEMBOLSO`, `DESEMBOLSADA`.
   - Préstamo (`LoanStatus`): `ACTIVO`, `PAGADO`.
   - Cartera (`PortfolioStatus`): `AL_DIA`, `PROXIMO_A_VENCER`, `EN_MORA`, `REPORTADO`, `PAGADO`.
   - Cuota (`InstallmentStatus`): `PENDIENTE`, `PAGADA_PARCIAL`, `PAGADA`, `VENCIDA`.
   - Reporte de pago (`PaymentSubmissionStatus`): `EN_REVISION`, `ACLARACION_SOLICITADA`, `CONFIRMADO`, `RECHAZADO`.
   - Cuenta (`AccountStatus`): `ACTIVO`, `VERIFICACION_PENDIENTE`, `SUSPENDIDO`, `BLOQUEADO`.
3. **Agrega `packages/shared/src/schemas/index.ts`** aprovechando que `zod` ya está instalado en `packages/shared/package.json`.
4. **Limpia `packages/shared/src/contracts/index.ts`** eliminando importaciones comentadas y añadiendo contratos base de API consistentes con los enums homologados.

### 7.1 Archivo: `packages/shared/src/enums/index.ts`
```typescript
/**
 * Enums centrales del dominio de negocio PrestaYA.
 * Fuente única homologada con DOC-PRESTAYA-01 (RF/RN) y schema.prisma.
 */

/** Roles del sistema para control de acceso RBAC */
export enum UserRole {
  USUARIO = 'USUARIO',
  ADMINISTRADOR = 'ADMINISTRADOR',
}

/** Estados de acceso de la cuenta de usuario (separados del estado de cartera) */
export enum AccountStatus {
  VERIFICACION_PENDIENTE = 'VERIFICACION_PENDIENTE',
  ACTIVO = 'ACTIVO',
  SUSPENDIDO = 'SUSPENDIDO',
  BLOQUEADO = 'BLOQUEADO',
}

/** Tipos de documento de identidad reconocidos en Colombia */
export enum DocumentType {
  CC = 'CC',
  CE = 'CE',
  PASAPORTE = 'PASAPORTE',
  PEP = 'PEP',
  PPT = 'PPT',
}

/** Canales o destinos de desembolso soportados */
export enum PayoutDestinationType {
  CUENTA_BANCARIA = 'CUENTA_BANCARIA',
  LLAVE = 'LLAVE',
  NEQUI = 'NEQUI',
  DAVIPLATA = 'DAVIPLATA',
}

/** Consentimientos legales obligatorios (Ley 1581 de 2012) */
export enum ConsentType {
  PRIVACY_POLICY = 'PRIVACY_POLICY',
  DATA_TREATMENT = 'DATA_TREATMENT',
  TERMS_OF_USE = 'TERMS_OF_USE',
}

/** Categorías de archivos y documentos en almacenamiento privado S3 */
export enum DocumentCategory {
  ID_FRONT = 'ID_FRONT',
  ID_BACK = 'ID_BACK',
  UTILITY_BILL = 'UTILITY_BILL',
  DISBURSEMENT_PROOF = 'DISBURSEMENT_PROOF',
  PAYMENT_PROOF = 'PAYMENT_PROOF',
  CONTRACT_PDF = 'CONTRACT_PDF',
}

/** Estado del análisis antimalware de documentos */
export enum DocumentScanStatus {
  PENDING = 'PENDING',
  CLEAN = 'CLEAN',
  INFECTED = 'INFECTED',
  FAILED = 'FAILED',
}

/** Estado de revisión administrativa de documentos KYC */
export enum DocumentReviewStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

/** Frecuencia o periodicidad de pago del crédito */
export enum PaymentFrequency {
  SEMANAL = 'SEMANAL',
  QUINCENAL = 'QUINCENAL',
  MENSUAL = 'MENSUAL',
}

/** Métodos de amortización configurables (RN-P02) */
export enum AmortizationMethod {
  FRENCH_FIXED_FEE = 'FRENCH_FIXED_FEE',
  FIXED_PRINCIPAL = 'FIXED_PRINCIPAL',
  SINGLE_PAYMENT = 'SINGLE_PAYMENT',
}

/** Ciclo de vida de una solicitud de préstamo (DOC-PRESTAYA-01 / RN-06) */
export enum ApplicationStatus {
  BORRADOR = 'BORRADOR',
  EN_REVISION = 'EN_REVISION',
  REQUIERE_INFORMACION = 'REQUIERE_INFORMACION',
  APROBADA = 'APROBADA',
  RECHAZADA = 'RECHAZADA',
  EXPIRADA = 'EXPIRADA',
  CANCELADA = 'CANCELADA',
  LISTA_PARA_DESEMBOLSO = 'LISTA_PARA_DESEMBOLSO',
  DESEMBOLSADA = 'DESEMBOLSADA',
}

/** Estado operativo del préstamo (nace únicamente tras confirmar desembolso — RN-06) */
export enum LoanStatus {
  ACTIVO = 'ACTIVO',
  PAGADO = 'PAGADO',
}

/** Clasificación de cartera del préstamo activo */
export enum PortfolioStatus {
  AL_DIA = 'AL_DIA',
  PROXIMO_A_VENCER = 'PROXIMO_A_VENCER',
  EN_MORA = 'EN_MORA',
  REPORTADO = 'REPORTADO',
  PAGADO = 'PAGADO',
}

/** Estado individual de cada cuota del calendario definitivo */
export enum InstallmentStatus {
  PENDIENTE = 'PENDIENTE',
  PAGADA_PARCIAL = 'PAGADA_PARCIAL',
  PAGADA = 'PAGADA',
  VENCIDA = 'VENCIDA',
}

/** Estado de comprobante de pago reportado por el prestatario (RN-07) */
export enum PaymentSubmissionStatus {
  EN_REVISION = 'EN_REVISION',
  ACLARACION_SOLICITADA = 'ACLARACION_SOLICITADA',
  CONFIRMADO = 'CONFIRMADO',
  RECHAZADO = 'RECHAZADO',
}

/** Canales de notificación soportados */
export enum NotificationChannel {
  IN_APP = 'IN_APP',
  EMAIL = 'EMAIL',
  PUSH = 'PUSH',
  SMS = 'SMS',
}

/** Estado de entrega de notificaciones */
export enum NotificationStatus {
  PENDING = 'PENDING',
  SENT = 'SENT',
  FAILED = 'FAILED',
  READ = 'READ',
}

/** Estado de eventos en la tabla Transactional Outbox */
export enum OutboxEventStatus {
  PENDING = 'PENDING',
  PROCESSED = 'PROCESSED',
  FAILED = 'FAILED',
}

/** Categorías de casos de soporte y PQR */
export enum SupportCaseCategory {
  PAYMENT_DISPUTE = 'PAYMENT_DISPUTE',
  DATA_CORRECTION_ARCO = 'DATA_CORRECTION_ARCO',
  FINANCIAL_CLAIM = 'FINANCIAL_CLAIM',
  TECHNICAL_SUPPORT = 'TECHNICAL_SUPPORT',
}

/** Estados de tickets PQR */
export enum SupportCaseStatus {
  ABIERTO = 'ABIERTO',
  EN_GESTION = 'EN_GESTION',
  ESPERANDO_USUARIO = 'ESPERANDO_USUARIO',
  RESUELTO = 'RESUELTO',
  CERRADO = 'CERRADO',
}
```

### 7.2 Nuevo archivo: `packages/shared/src/schemas/index.ts`
Esquemas Zod de validación de formato (sin reglas financieras privadas ni cálculos de tasas):
```typescript
import { z } from 'zod';
import { DocumentType, PaymentFrequency, PayoutDestinationType } from '../enums/index.js';

/** Formato estándar de UUID v4 */
export const uuidSchema = z.string().uuid('Identificador UUID inválido');

/** Teléfono celular colombiano (formato +573XXXXXXXXX o 3XXXXXXXXX) */
export const colombianPhoneSchema = z
  .string()
  .trim()
  .regex(/^(\+57)?3\d{9}$/, 'Número celular colombiano inválido');

/** Parámetros de paginación estándar para bandejas server-side */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

/** Validación de entrada de perfil KYC básico (RF-002) */
export const userProfileInputSchema = z.object({
  firstName: z.string().trim().min(2).max(100),
  lastName: z.string().trim().min(2).max(100),
  documentType: z.nativeEnum(DocumentType),
  documentNumber: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{5,20}$/, 'Número de documento inválido'),
  documentIssueDate: z.string().date().optional(),
  address: z.string().trim().min(5).max(300),
  city: z.string().trim().min(2).max(100),
  department: z.string().trim().min(2).max(100),
});

/** Validación de entrada de destino de desembolso (RF-004) */
export const payoutDestinationInputSchema = z.object({
  destinationType: z.nativeEnum(PayoutDestinationType),
  institutionName: z.string().trim().min(2).max(100),
  holderName: z.string().trim().min(3).max(200),
  accountIdentifier: z.string().trim().min(4).max(60),
});

/** Validación de entrada para simular préstamo (RF-006) */
export const loanSimulationRequestSchema = z.object({
  principalAmount: z.number().positive('El capital debe ser mayor a 0'),
  frequency: z.nativeEnum(PaymentFrequency),
  termCount: z.number().int().min(1).max(120),
});

export type PaginationQueryInput = z.infer<typeof paginationQuerySchema>;
export type UserProfileInput = z.infer<typeof userProfileInputSchema>;
export type PayoutDestinationInput = z.infer<typeof payoutDestinationInputSchema>;
export type LoanSimulationRequestInput = z.infer<typeof loanSimulationRequestSchema>;
```

### 7.3 Actualizar `packages/shared/src/contracts/index.ts`
```typescript
import {
  AccountStatus,
  AmortizationMethod,
  ApplicationStatus,
  DocumentCategory,
  DocumentReviewStatus,
  DocumentType,
  InstallmentStatus,
  LoanStatus,
  PaymentFrequency,
  PaymentSubmissionStatus,
  PortfolioStatus,
  UserRole,
} from '../enums/index.js';

/** Carga útil del usuario autenticado en sesión JWT */
export interface AuthUserPayload {
  userId: string;
  email: string;
  role: UserRole;
  accountStatus: AccountStatus;
  mfaVerified?: boolean;
}

/** Respuesta de autenticación y renovación de tokens */
export interface AuthTokensResponse {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
}

/** Resumen público/enmascarado del perfil del prestatario */
export interface UserProfileSummary {
  userId: string;
  firstName: string;
  lastName: string;
  documentType: DocumentType;
  documentMasked: string;
  city: string;
  department: string;
  kycVerified: boolean;
}

/** Metadatos públicos de documento privado */
export interface DocumentSummary {
  id: string;
  category: DocumentCategory;
  mimeType: string;
  fileSizeBytes: number;
  reviewStatus: DocumentReviewStatus;
  rejectionReason?: string | null;
  uploadedAt: string;
}

/** Parámetros de entrada para simulación de crédito */
export interface LoanSimulationRequest {
  principalAmount: number;
  frequency: PaymentFrequency;
  termCount: number;
}

/** Detalle proyectado de una cuota en la simulación (valores en COP) */
export interface SimulatedInstallment {
  installmentNumber: number;
  dueDate: string; // YYYY-MM-DD (America/Bogota)
  principalFee: string; // Representación decimal exacta en transporte
  interestFee: string;
  totalFee: string;
  remainingBalance: string;
}

/** Resultado completo emitido exclusivamente por el motor financiero del backend */
export interface LoanSimulationResult {
  quoteId: string;
  expiresAt: string;
  principalAmount: string;
  frequency: PaymentFrequency;
  termCount: number;
  amortizationMethod: AmortizationMethod;
  periodicInterestRate: string;
  effectiveAnnualRate: string;
  legalUsuryCapEa: string;
  isWithinLegalLimit: boolean;
  totalInterestAmount: string;
  totalRepaymentAmount: string;
  schedule: SimulatedInstallment[];
}

/** Resumen de solicitud de préstamo */
export interface LoanApplicationSummary {
  id: string;
  radicadoCode: string;
  requestedPrincipal: string;
  frequency: PaymentFrequency;
  termCount: number;
  requiresPriorityReview: boolean;
  status: ApplicationStatus;
  submittedAt: string;
}

/** Resumen de préstamo activo o pagado */
export interface LoanSummary {
  id: string;
  loanCode: string;
  principal: string;
  outstandingPrincipal: string;
  outstandingInterest: string;
  outstandingMora: string;
  status: LoanStatus;
  portfolioStatus: PortfolioStatus;
  disbursedAt: string;
  maturityDate: string;
}

/** Detalle de cuota definitiva */
export interface InstallmentSummary {
  id: string;
  sequenceNumber: number;
  dueDate: string;
  principalDue: string;
  interestDue: string;
  moraDue: string;
  totalDue: string;
  amountPaid: string;
  status: InstallmentStatus;
}

/** Resumen de reporte de comprobante de pago */
export interface PaymentSubmissionSummary {
  id: string;
  loanId: string;
  declaredAmount: string;
  declaredPaymentDate: string;
  channel: string;
  status: PaymentSubmissionStatus;
  reviewNotes?: string | null;
  submittedAt: string;
}

/** Formato unificado de error de la API REST */
export interface ApiErrorResponse {
  statusCode: number;
  errorCode?: string;
  error: string;
  message: string | string[];
  correlationId?: string;
  timestamp: string;
  path: string;
}

/** Contenedor estándar para listados paginados server-side */
export interface PaginatedResult<T> {
  data: T[];
  meta: {
    totalItems: number;
    itemCount: number;
    itemsPerPage: number;
    totalPages: number;
    currentPage: number;
  };
}
```
*(Nota técnica: En contratos de respuesta monetaria se usa `string` decimal —ej. `"500000.00"`— para transportar valores exactos desde PostgreSQL `NUMERIC(18,2)` / `Decimal.js` sin pérdida de precisión en JSON).*

### 7.4 Actualizar `packages/shared/src/index.ts`
```typescript
/**
 * Punto de entrada unificado para @prestaya/shared.
 */

export * from './enums/index.js';
export * from './contracts/index.js';
export * from './schemas/index.js';
```

### 7.5 Sincronizar `enum AccountStatus` en `apps/backend/prisma/schema.prisma`
Antes de generar la primera migración de Prisma en el Módulo 1, actualiza el bloque `enum AccountStatus` y el `@default` de `User.accountStatus` en [`apps/backend/prisma/schema.prisma`](../../apps/backend/prisma/schema.prisma) para que coincidan exactamente con `@prestaya/shared`:
```prisma
enum AccountStatus {
  VERIFICACION_PENDIENTE
  ACTIVO
  SUSPENDIDO
  BLOQUEADO
}
```
Y en `model User`:
```prisma
  accountStatus        AccountStatus @default(VERIFICACION_PENDIENTE) @map("account_status")
```

---

## Paso 8: Comandos de Verificación, Commit y Rama `staging`

Ejecuta estos comandos desde la raíz de `PrestaYA` tras aplicar los pasos 1 al 7:

```bash
# 1. Validar formato, tipos, linter y compilación completa
pnpm format:check
pnpm typecheck
pnpm lint
pnpm build

# 2. Validar esquema Prisma (sin ejecutar migración aún)
pnpm --filters @prestaya/backend exec prisma validate

# 3. Revisar estado Git antes de commitear (verifica que no haya .env en staging)
git status
```

Cuando todo pase en verde, realiza commits ordenados bajo *Conventional Commits* (puedes marcar cada ítem completado en [`module-progress.md`](./module-progress.md)):
```bash
git add .nvmrc README.md apps/backend packages/shared
git commit -m "fix(backend): corregir cors, throttler, tsconfig y agregar eslint/jest/decimal"
```
*(Y posteriormente crear la rama `staging` desde `develop` cuando fusiones la rama actual).*
