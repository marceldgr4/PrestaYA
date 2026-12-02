# Estructura del Monorepo y Carpetas — PrestaYA

> **Código:** `DOC-PRESTAYA-STRUCT-01`  
> **Versión:** `2.0.0` (Estructura aprobada sobre Monorepo `PrestaYA` con `pnpm workspaces`)  
> **Fecha:** 2026-12-01  
> **Nota de Estado Real:** Actualmente existen `apps/backend` (scaffold mínimo), `packages/shared`, `infra/`, `docs/` y `apps/web` vacía. Las carpetas de módulos dentro de `apps/backend`, `apps/web`, `apps/mobile` y `.github/workflows/` aquí descritas representan la **estructura objetivo aprobada** para implementar progresivamente.

---

## 1. Organización General del Monorepo (`PrestaYA/`)

```text
PrestaYA/
├── .github/
│   └── workflows/                     # Pipelines CI/CD con filtros por ruta (path filters)
│       ├── backend-ci.yml             # Ejecuta solo si cambian apps/backend o packages/shared
│       ├── web-ci.yml                 # Ejecuta solo si cambian apps/web o packages/shared
│       ├── mobile-ci.yml              # Ejecuta solo si cambian apps/mobile o packages/shared
│       └── infra-ci.yml               # Valida Dockerfiles, Compose y scripts
├── .husky/                            # Hooks Git locales (pre-commit, commit-msg)
├── docs/                              # Documentación técnica y archivos históricos (*_old.md)
├── infra/                             # Infraestructura Docker, scripts y ambientes
├── packages/
│   └── shared/                        # @prestaya/shared (enums, contratos DTO, Zod básico)
├── apps/
│   ├── backend/                       # @prestaya/backend (NestJS Monolito Modular + Worker)
│   ├── web/                           # @prestaya/web (React + Vite + TS: Usuario + Admin)
│   └── mobile/                        # @prestaya/mobile (React Native + Expo + TS: Usuario)
├── scripts/                           # Utilidades de repo (ej. block-env-files.mjs)
├── .env.example                       # Plantilla sin secretos reales
├── commitlint.config.mjs
├── docker-compose.yaml                # PostgreSQL 16, Redis 7, MinIO, Mailpit
├── package.json                       # Scripts globales del monorepo
└── pnpm-workspace.yaml
```

**Ventaja clave en este monorepo:** `apps/web`, `apps/mobile` y `apps/backend` tienen ciclos de ejecución, librerías UI y despliegues independientes, pero consumen directamente `@prestaya/shared` mediante `workspace:*` sin publicar paquetes en registros externos ni desincronizar contratos.

---

## 2. Estructura de Carpetas: `apps/web` (React + Vite + TypeScript)

```text
apps/web/
├── public/                            # Favicon, manifest, assets estáticos
├── src/
│   ├── api/                           # Cliente HTTP y módulos de consumo REST
│   │   ├── http-client.ts             # Axios/Fetch con interceptor JWT + refresh rotativo + correlationId
│   │   ├── endpoints/                 # Funciones tipadas por recurso (auth.api.ts, loans.api.ts...)
│   │   └── query-keys.ts              # Llaves centralizadas de TanStack Query
│   ├── components/                    # Componentes UI genéricos reutilizables (WCAG 2.2 AA)
│   │   ├── ui/                        # Button, Input, Modal, Table, Badge, Alert
│   │   ├── feedback/                  # Loaders, ErrorBoundary, EmptyState
│   │   └── layout/                    # AppShell, UserLayout, AdminLayout, Sidebar
│   ├── config/                        # Lectura validada de env (VITE_API_URL, etc.)
│   ├── features/                      # Módulos funcionales aislados por dominio y rol
│   │   ├── auth/                      # Login, registro, OTP, recuperación, MFA admin
│   │   │   ├── components/
│   │   │   ├── hooks/
│   │   │   ├── pages/
│   │   │   └── schemas/               # Validaciones Zod de formulario (UI)
│   │   ├── borrower/                  # Portal de Usuarios (USUARIO)
│   │   │   ├── profile-kyc/           # Datos personales, documentos, destinos, consentimientos
│   │   │   ├── simulator/             # UI simulador (consume backend /api/v1/simulator)
│   │   │   ├── applications/          # Radicación, seguimiento, aceptación de contrato
│   │   │   ├── loans/                 # Préstamos activos, cuotas, saldo
│   │   │   ├── payments/              # Reporte de pago con comprobante y recibos
│   │   │   └── support/               # Bandeja notificaciones y tickets PQR
│   │   └── admin/                     # Panel Administrativo (ADMINISTRADOR)
│   │       ├── dashboard/             # KPIs ejecutivos y métricas de cartera
│   │       ├── applications-review/   # Bandeja paginada, revisión KYC/docs, decisión
│   │       ├── disbursements/         # Registro de desembolso efectivo y comprobante
│   │       ├── reconciliation/        # Bandeja de conciliación de pagos
│   │       ├── portfolio/             # Gestión de mora, usuarios y bloqueo
│   │       ├── rates-config/          # Administración versionada de tasas y topes
│   │       ├── reports/               # Exportaciones auditadas CSV/XLSX/PDF
│   │       └── audit/                 # Visor de bitácora inmutable
│   ├── guards/                        # ProtectedRoute, RoleGuard, MfaGuard (solo UX; auth real en backend)
│   ├── hooks/                         # Hooks transversales (useDebounce, usePagination, useAuth)
│   ├── pages/                         # Enrutadores de nivel superior y páginas de error (403, 404)
│   ├── routes/                        # Definición de React Router (/auth/*, /app/*, /admin/*)
│   ├── state/                         # Estado global ligero (Zustand: sesión UI, tema, toasts)
│   ├── types/                         # Tipos UI y re-exportación de @prestaya/shared
│   ├── utils/                         # Formateo moneda COP, fechas America/Bogota, máscaras
│   ├── validations/                   # Esquemas Zod reutilizables (email, teléfono CO, archivos)
│   ├── App.tsx
│   └── main.tsx
├── tests/
│   ├── unit/                          # Vitest + React Testing Library
│   └── e2e/                           # Playwright (flujos críticos usuario y admin)
├── .env.example
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## 3. Estructura de Carpetas: `apps/mobile` (React Native + Expo + TypeScript)

```text
apps/mobile/
├── assets/                            # Iconos, splash screen, fuentes
├── src/
│   ├── api/                           # Cliente HTTP, refresh token queue, upload multipart
│   │   ├── http-client.ts             # Interceptores con lectura de tokens desde SecureStore
│   │   ├── endpoints/                 # auth.api.ts, kyc.api.ts, simulator.api.ts, loans.api.ts...
│   │   └── query-keys.ts
│   ├── components/                    # Componentes nativos accesibles
│   │   ├── ui/                        # AppButton, AppInput, CurrencyDisplay, StatusBadge
│   │   ├── camera/                    # Visor y captura controlada de cédula y comprobantes
│   │   └── layout/                    # ScreenWrapper, SafeAreaHeader
│   ├── config/                        # Configuración Expo Constants / env (EXPO_PUBLIC_API_URL)
│   ├── features/                      # Dominios exclusivos del prestatario (SIN admin)
│   │   ├── auth/                      # Login, registro, OTP, biometría opcional local
│   │   ├── kyc/                       # Perfil, cámara documento, recibo público, destino desembolso
│   │   ├── simulator/                 # Simulador de cuotas conectado al backend
│   │   ├── applications/              # Solicitud con Idempotency-Key, estado, aceptación contrato
│   │   ├── loans/                     # Detalle de préstamo, calendario de cuotas, días de mora
│   │   ├── payments/                  # Subida de comprobante desde cámara/galería/PDF y recibos
│   │   └── support/                   # Bandeja de notificaciones y PQR
│   ├── navigation/                    # Stacks públicos vs. autenticados (Expo Router / React Navigation)
│   ├── notifications/                 # Registro de token FCM/APNs, listeners foreground/background
│   ├── screens/                       # Pantallas conectadas a navegación que componen features
│   ├── state/                         # TanStack Query + Zustand sesión
│   ├── storage/                       # Wrapper tipado de expo-secure-store (tokens) y AsyncStorage
│   ├── types/                         # Tipos móviles y re-exportación de @prestaya/shared
│   ├── utils/                         # Formateo COP, fechas America/Bogota, compresión segura de imágenes
│   └── validations/                   # Esquemas Zod de formularios e inputs
├── tests/
│   ├── unit/                          # Jest + React Native Testing Library
│   └── e2e/                           # Flujos Maestro (YAML)
├── app.json / app.config.ts
├── eas.json
├── package.json
└── tsconfig.json
```

---

## 4. Estructura de Carpetas: `apps/backend` (NestJS Monolito Modular + Worker)

```text
apps/backend/
├── prisma/                            # Esquema único PostgreSQL, migraciones y seeds
│   ├── schema.prisma                  # Ya existente (ampliar progresivamente a 21 tablas)
│   ├── migrations/                    # Migraciones SQL versionadas e inmutables
│   └── seed.ts                        # Datos semilla seguros (sin tasas ilegales activas en prod)
├── src/
│   ├── common/                        # Transversal a todos los módulos
│   │   ├── constants/                 # Límites COP, zonas horarias, headers (Idempotency-Key, Correlation-Id)
│   │   ├── decorators/                # @CurrentUser(), @Roles(), @RequireMfa()
│   │   ├── exceptions/                # Excepciones de dominio mapeadas a ApiErrorResponse
│   │   ├── filters/                   # GlobalHttpExceptionFilter
│   │   ├── guards/                    # JwtAuthGuard, RolesGuard, OwnershipGuard, MfaGuard
│   │   ├── interceptors/              # IdempotencyInterceptor, AuditInterceptor, LoggingSanitizer
│   │   ├── middleware/                # CorrelationIdMiddleware
│   │   └── utils/                     # DecimalMoneyHelper (Decimal.js), BogotaDateHelper, CryptoHelper
│   ├── config/                        # Validación estricta de env con Zod (fail-fast al arranque)
│   ├── core/                          # Módulos base globales (PrismaModule, HealthModule, AuditModule)
│   ├── infrastructure/                # Adaptadores técnicos compartidos
│   │   ├── messaging/                 # OutboxPublisher, BullMQModule, Schedulers (Cron 00:05)
│   │   ├── storage/                   # S3StorageAdapter (MinIO / Cloudflare R2 / AWS S3)
│   │   └── mail-push/                 # Adaptadores SMTP (Mailpit/Resend/SES) y FCM/APNs
│   ├── modules/                       # Dominios de negocio (Monolito Modular)
│   │   ├── auth/
│   │   ├── users/                     # Perfiles KYC, destinos de desembolso, consentimientos
│   │   ├── documents/                 # Metadatos, validación magic bytes, presigned URLs
│   │   ├── rates/                     # Tarifas versionadas, LegalRatePolicy, simulador
│   │   ├── applications/              # Solicitudes, alerta > 500k, decisiones admin
│   │   ├── contracts/                 # Oferta congelada, PDF, hash SHA-256, aceptación
│   │   ├── loans/                     # Desembolsos, préstamos, cuotas, cálculo de mora
│   │   ├── payments/                  # PaymentSubmissions, conciliación FOR UPDATE, allocations
│   │   ├── notifications/             # In-App, plantillas, reglas horarias Ley 2300/2023
│   │   ├── reporting/                 # KPIs, búsqueda paginada, exportaciones controladas
│   │   └── support/                   # PQR y disputas
│   │   # Cada módulo sigue estrictamente:
│   │   #   ├── presentation/          # Controllers REST (/api/v1) y DTOs validados
│   │   #   ├── application/           # Use Cases / Application Services
│   │   #   ├── domain/                # Entities, Value Objects, Domain Services, Policies
│   │   #   └── infrastructure/        # Prisma Repositories, External Adapters
│   ├── app.module.ts                  # Módulo raíz HTTP API
│   ├── main.ts                        # Entrypoint HTTP API REST + Swagger OpenAPI
│   ├── worker.module.ts               # Módulo raíz para colas BullMQ y Outbox (opcional separado en prod)
│   └── worker.main.ts                 # Entrypoint Worker asíncrono
├── test/
│   ├── unit/                          # Pruebas unitarias puras (rates, domain policies, allocations)
│   ├── integration/                   # Pruebas con PostgreSQL (prestaya_test) y Redis reales
│   └── e2e/                           # Flujos API completos con Supertest
├── nest-cli.json
├── package.json
├── tsconfig.build.json
└── tsconfig.json
```

---

## 5. Estructura de Carpetas: `packages/shared` e `infra/`

```text
packages/shared/
├── src/
│   ├── enums/                         # Enums homologados con DOC-PRESTAYA-01 y schema.prisma
│   ├── contracts/                     # Interfaces Request/Response API y PaginatedResult
│   ├── schemas/                       # Esquemas Zod de validación de formato reutilizables (UI + API)
│   └── index.ts
├── package.json
└── tsconfig.json

infra/
├── docker/
│   ├── postgres/
│   │   └── init/
│   │       └── 01-create-test-database.sql
│   ├── backend.Dockerfile             # Existente (multi-stage para API y Worker)
│   └── web.Dockerfile                 # Futuro: multi-stage build Vite -> Nginx sin privilegios
├── scripts/
│   ├── generate-secrets.mjs           # Existente
│   ├── backup-postgres.sh             # Futuro: dump cifrado y verificación
│   └── restore-postgres.sh            # Futuro: prueba de recuperación RTO
└── docs/
    └── deployment.md                  # Futuro: runbook de despliegue local y nube gratuita
```
