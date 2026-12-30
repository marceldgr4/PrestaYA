# Control de Avance por Módulos y Secciones — PrestaYA

> **Código:** `DOC-PRESTAYA-TRACK-01`  
> **Versión:** `2.0.0` (Alineado con Monorepo + Monolito Modular)  
> **Última actualización:** 2026-12-01  
> **Documento Histórico Predecesor:** [`CONTROL_DE_AVANCE_old.md`](./CONTROL_DE_AVANCE_old.md)  
> **Guía de Correcciones Inmediatas (Etapa 0 + `@prestaya/shared`):** [`stage-0-fixes-guide.md`](./stage-0-fixes-guide.md)  
> **Uso:** Marca `[x]` únicamente cuando el ítem esté implementado, compilando, probado y verificado en código real.

---

## 1. Tablero Resumen de Estado Global

| Bloque / Módulo | Área | Prioridad | Estado | Avance Estimado |
| :--- | :--- | :---: | :---: | :---: |
| **Etapa 0: Saneamiento del Scaffold y Reglas** | Repo / Config | **P0** | 🟡 En progreso (solo falta rama `staging`) | ~90% |
| **Paquete Compartido (`@prestaya/shared`)** | Shared | **P0** | ✅ Completado | 100% |
| **Módulo 1: `core` & `audit`** | Backend | **P0** | ✅ Completado | 100% |
| **Módulo 2: `auth`** | Backend | **P0** | ✅ Completado | 100% |
| **Módulo 3: `users` & `consents`** | Backend | **P0** | ✅ Completado | 100% |
| **Módulo 4: `documents`** | Backend | **P0** | ✅ Completado | 100% |
| **Módulo 5: `rates` & `simulator`** | Backend | **P0** | ✅ Completado | 100% |
| **Módulo 6: `applications`** | Backend | **P1** | ✅ Completado | 100% |
| **Módulo 7: `contracts`** | Backend | **P1** | ✅ Completado | 100% |
| **Módulo 8: `loans` & `disbursements`** | Backend | **P1** | ✅ Completado | 100% |
| **Módulo 9: `payments`** | Backend | **P1** | ✅ Completado | 100% |
| **Módulo 10: `notifications` & `scheduler`** | Backend Worker | **P2** | ⏳ Pendiente | 0% |
| **Módulo 11: `reporting` & `support`** | Backend | **P2** | ⏳ Pendiente | 0% |
| **Módulo 12: `user-history`** | Backend | **P1** | ⏳ Pendiente | 0% |
| **Frontend Web (`apps/web`)** | Web (React+Vite) | **P1** | ⏳ Pendiente (carpeta vacía) | 0% |
| **App Móvil (`apps/mobile`)** | Móvil (RN+Expo) | **P1–P2** | ⏳ Pendiente (no creada) | 0% |
| **CI/CD y Hardening Productivo** | DevOps / QA | **P1** | ⏳ Pendiente | 0% |

**Leyenda:** `✅ Completado` | `🟡 En progreso / Requiere ajustes` | `⏳ Pendiente` | `🚫 Bloqueado (dependencia externa/legal)`

---

## 2. Etapa 0 — Infraestructura Base y Saneamiento del Scaffold (Pre-requisito)

### 2.1 Lo que Ya Existe y Funciona
- [x] `docker-compose.yaml` endurecido (PostgreSQL 16, Redis 7, MinIO Chainguard, Mailpit).
- [x] `infra/docker/postgres/init/01-create-test-database.sql` (`prestaya_test`).
- [x] `infra/docker/backend.Dockerfile` (`NODE_VERSION=22-alpine`).
- [x] `infra/scripts/generate-secrets.mjs` y `.env.example`.
- [x] Hooks Git (`.husky/`, `commitlint.config.mjs`, `lint-staged`, `scripts/block-env-files.mjs`).
- [x] Compilación inicial `pnpm build`, `pnpm typecheck` y `pnpm format:check` en verde.

### 2.2 Correcciones Obligatorias Antes de Avanzar
- [x] Confirmar en Git la eliminación de `packages/shared/package-lock.json` (lockfile residual de `npm`).
- [x] Corregir variable CORS en `apps/backend/src/main.ts`: cambiar `CORS_ALLOWED_ORIGIN` a `CORS_ORIGINS` (según `.env.example`).
- [x] Corregir `ThrottlerModule` en `apps/backend/src/app.module.ts`: cambiar `ttl: 6000` a `ttl: 60000`.
- [x] Estandarizar `.nvmrc` de `26` a `22` (alineado con `package.json` `>=22.12.0` y `backend.Dockerfile`).
- [x] Instalar en `apps/backend` dependencias faltantes críticas: `eslint` + config TS (`pnpm lint` hoy falla), `jest` + `ts-jest` + `supertest`, `decimal.js` (`RN-09`) y `@nestjs/swagger`.
- [x] Alinear `tsconfig.json` de `apps/backend` (`strict: true`, coherencia de imports con `tsconfig.build.json`).
- [ ] Crear rama permanente `staging` y actualizar `README.md` raíz.
- [x] Confirmar por escrito reglas de negocio pendientes (`RN-P01`..`RN-P04`: tasa `E.A.`, amortización, redondeo `COP`, prelación de pagos, días de gracia/mora y textos legales).

---

## 3. Paquete Compartido (`packages/shared`)

- [x] Estructura base de `@prestaya/shared` (`package.json`, `tsconfig.json`, `src/index.ts`).
- [x] **Homologar `src/enums/index.ts`** con `DOC-PRESTAYA-01` / `RN-06`:
  - [x] Eliminar `LoanStatus.PENDING_DISBURSEMENT` (un préstamo nace solo tras desembolso).
  - [x] Restaurar estados completos de solicitud (`REQUIERE_INFORMACION`, `LISTA_PARA_DESEMBOLSO`, `DESEMBOLSADA`, `EXPIRADA`) y pago (`ACLARACION_SOLICITADA`).
  - [x] Unificar idioma y nombres exactos entre `@prestaya/shared` y `schema.prisma`.
- [x] Completar contratos en `src/contracts/index.ts` (auth, KYC, solicitudes, contratos, préstamos, cuotas, pagos, PQR).
- [x] Crear carpeta `src/schemas/` con validaciones Zod de formato básico (sin lógica financiera privada).
- [x] Verificar `pnpm --filter @prestaya/shared typecheck && pnpm --filter @prestaya/shared build`.

---

## 4. Módulos del Backend (`apps/backend`)

### Módulo 1: `core` & `audit` *(Prioridad P0 — Base)*
> **Guía de implementación paso a paso:** [`module-1-core-audit-guide.md`](./module-1-core-audit-guide.md)
- [x] Archivos iniciales `src/app.module.ts`, `src/main.ts` y `prisma/schema.prisma` (4 modelos base).
- [x] Validación estricta de variables de entorno al arranque con Zod (`src/config/env.schema.ts`).
- [x] `PrismaModule` y `PrismaService` (`src/core/prisma/`).
- [x] `HealthModule` y `GET /api/v1/health` verificando conectividad PostgreSQL/Redis (`src/core/health/`).
- [x] `CorrelationIdMiddleware` y `GlobalHttpExceptionFilter` alineado con `ApiErrorResponse`.
- [x] `AuditModule` y `AuditService` (*append-only* sin exponer PII ni secretos).
- [x] Configuración Swagger/OpenAPI en `/api/v1/docs`.
- [x] `prisma/seed.ts` seguro (sin tasas de producción activas por defecto ni hashes ficticios) y script `"prisma": { "seed": ... }`.
- [x] Primera migración versionada (`prisma migrate dev --name init_phase_1`) con restricciones SQL `CHECK`.
- [] Pruebas unitarias e integración del módulo (`Health`, `AuditService`).

### Módulo 2: `auth` *(Prioridad P0 — `RF-001`, `RNF-05`)*
- [x] Registro de usuario (`USUARIO`, `ADMINISTRADOR`, `EMPLEADO`, `FINANCIERO`) con hash `Argon2id` o `bcrypt` (`cost >= 12`), sin permitir envío de `role` desde el cliente.
- [x] Verificación de cuenta mediante código OTP (correo/teléfono).
- [x] Modelo `user_sessions` en Prisma para `Refresh Tokens` rotativos con hash y revocación por sesión/usuario.
- [x] Login, renovación (`/refresh`), cierre de sesión y recuperación de contraseña.
- [x] MFA obligatorio (TOTP) para cuentas `ADMINISTRADOR`.
- [x] Guards y decoradores: `JwtAuthGuard`, `RolesGuard`, `OwnershipGuard` (anti-IDOR), `MfaGuard`.
- [x] Rate limiting específico en endpoints sensibles (`/login`, `/otp`, `/forgot-password`).
- [] Pruebas de seguridad negativas (escalamiento de privilegios, token expirado/revocado, acceso sin MFA).

### Módulo 3: `users` & `consents` *(Prioridad P0 — `RF-002`, `RF-004`, `RF-005`)*
- [x] Utilidad criptográfica PII (`AES-256-GCM` para cifrado en reposo + `HMAC-SHA256` para unicidad).
- [x] Endpoints de perfil KYC (`GET/PUT /api/v1/users/me/profile`) con enmascaramiento de documento en respuestas.
- [x] Gestión de destinos de desembolso (`payout_destinations`: cuenta bancaria, llave, Nequi, Daviplata) con validación de titularidad.
- [x] Gestión de consentimientos legales versionados (`consents`: privacidad, tratamiento Ley 1581/2012, términos) con registro de IP, timestamp y user-agent.
- [x] Validación de completitud KYC + consentimientos como precondición de solicitudes.
- [] Pruebas unitarias e integración (unicidad de documento por hash, bloqueo por consentimiento faltante).

### Módulo 4: `documents` *(Prioridad P0 — `RF-003`, `RN-10`)*
- [x] Adaptador S3 privado (`S3StorageAdapter`) compatible con MinIO local y Cloudflare R2 / AWS S3.
- [x] Validación estricta de archivos: extensión, *magic bytes* (MIME real), límite de tamaño y cálculo `SHA-256`.
- [x] Integración de escaneo antimalware (puerto `AntivirusScanner` + worker/adaptador).
- [x] Carga de soportes KYC (`ID_FRONT`, `ID_BACK`, `UTILITY_BILL`) y flujo de revisión administrativa (`APPROVED`/`REJECTED`).
- [x] Generación de URLs prefirmadas temporales (`5–15 min`) con auditoría obligatoria por cada descarga admin.
- [] Pruebas de seguridad (rechazo de ejecutables disfrazados, anti-IDOR en descarga).

### Módulo 5: `rates` & `simulator` *(Prioridad P0 — `RF-006`, `RF-007`, `RN-03`, `RN-04`, `RN-09`)*
- [x] Modelo `LoanQuote` (`loan_quotes`) en Prisma y migración con `CHECK` de tasas y montos.
- [x] `LegalRatePolicy` en dominio: conversión de tasas y bloqueo estricto si `effectiveAnnualRate > legalUsuryCapEa`.
- [x] Motor de cálculo financiero con `Decimal.js` (cero `float`/`number` en operaciones monetarias) y regla de redondeo `COP` aprobada.
- [x] Endpoints de administración versionada de políticas de tasa (`isEnabledForProduction` validado).
- [x] Endpoint `POST /api/v1/simulator` generando cotización `loan_quotes` temporal con `schedule_snapshot`.
- [] Pruebas unitarias (`>= 85%` cobertura) cubriendo tasas límite, redondeos y bloqueo de tasas ilustrativas ilegales.

### Módulo 6: `applications` *(Prioridad P1 — `RF-008`, `RF-009`, `RF-010`, `RF-011`)*
> **Guía de implementación paso a paso:** [`module-6-applications-guide.md`](./module-6-applications-guide.md)
- [x] Modelos `LoanApplication` y `ApplicationEvent` en Prisma + migración.
- [x] `IdempotencyInterceptor` / restricción única `idempotency_key` en radicación.
- [x] Radicación de solicitud validando KYC, documentos, destino, consentimientos y vigencia de `quote_id`.
- [x] Regla de umbral `> COP $500.000` (`requiresPriorityReview` + mensaje explícito `RN-02`).
- [x] Bandeja administrativa con filtros combinables, búsqueda indexada y paginación *server-side*.
- [x] Decisión administrativa (`APROBADA`, `RECHAZADA`, `REQUIERE_INFORMACION`) con motivo obligatorio y registro en `application_events` + `audit_logs` + `outbox_events`.
- [x] Flujo de subsanación por el usuario cuando está en `REQUIERE_INFORMACION`.
- [x] Pruebas de integración (idempotencia, máquina de estados, imposibilidad de autoaprobación).

### Módulo 7: `contracts` *(Prioridad P1 — `RF-012`, `RN-06`)*
> **Guía de implementación paso a paso:** [`module-7-contracts-guide.md`](./module-7-contracts-guide.md)
- [x] Modelo `LoanContract` (`loan_contracts`) en Prisma + migración.
- [x] Congelamiento de oferta al aprobar solicitud y generación de PDF contractual/pagaré con plantilla aprobada.
- [x] Cálculo de huella criptográfica `SHA-256` del PDF y almacenamiento en S3 privado.
- [x] Endpoint de revisión y aceptación electrónica verificable (OTP/contraseña, IP, timestamp) -> transición a `LISTA_PARA_DESEMBOLSO`.
- [x] Job/regla de expiración automática de ofertas no aceptadas a tiempo (`EXPIRADA`).
- [x] Pruebas de integración (integridad hash, bloqueo de desembolso sin contrato aceptado).

### Módulo 8: `loans` & `disbursements` *(Prioridad P1 — `RF-013`, `RF-014`, `RF-017`, `RN-05`, `RN-06`)*
> **Guía de implementación paso a paso:** [`module-8-loans-disbursements-guide.md`](./module-8-loans-disbursements-guide.md)
- [x] Modelos `Loan`, `Disbursement` e `Installment` en Prisma + migración.
- [x] Endpoint admin de registro de desembolso efectivo (`Idempotency-Key` + comprobante S3 + referencia bancaria).
- [x] Transacción ACID atómica: crea `disbursements` + `loans` (`ACTIVO`) + `installments` definitivas + actualiza solicitud a `DESEMBOLSADA` + `audit_logs` + `outbox_events`.
- [x] Endpoints de consulta de préstamos, saldos y cuotas (usuario: solo propios; admin: paginados).
- [x] Job diario (`00:05 America/Bogota`) para actualizar `PROXIMO_A_VENCER`, `EN_MORA` y mora legal sin anatocismo (`RN-05`).
- [x] Pruebas de integración y concurrencia (cero cuotas duplicadas ante reintentos).

### Módulo 9: `payments` *(Prioridad P1 — `RF-015`, `RF-016`, `RN-07`)*
> **Guía de implementación paso a paso:** [`module-9-payments-guide.md`](./module-9-payments-guide.md)
- [x] Modelos `PaymentSubmission`, `Payment` y `PaymentAllocation` en Prisma + migración.
- [x] Endpoint de reporte de pago con comprobante por el usuario (`EN_REVISION`; el saldo **no** cambia).
- [x] Bandeja administrativa de conciliación de pagos pendientes.
- [x] Conciliación atómica bajo transacción ACID + `SELECT ... FOR UPDATE` sobre `loans` + `Idempotency-Key`:
  - [x] Imputación por prelación aprobada (`payment_allocations`).
  - [x] Actualización de `installments` (`PAGADA_PARCIAL`/`PAGADA`) y saldo insoluto del préstamo (`PAGADO` si llega a `0.00`).
  - [x] Generación de número de recibo, PDF de recibo, `audit_logs` y `outbox_events`.
- [x] Flujo de rechazo o solicitud de aclaración (`RECHAZADO` / `ACLARACION_SOLICITADA`) con motivo.
- [x] Pruebas de concurrencia (dos administradores conciliando el mismo comprobante simultáneamente).

### Módulo 10: `notifications` & `scheduler` *(Prioridad P2 — `RF-018`, `RF-019`)*
- [ ] Modelos `OutboxEvent` y `Notification` en Prisma + migración.
- [ ] Configuración `BullMQ` sobre Redis + poller/procesador de `outbox_events` (`SKIP LOCKED`) + cola DLQ.
- [ ] Deduplicación estricta por `dedupe_key`.
- [ ] Adaptador de correo (Mailpit local -> Resend/SES) y Push (`FCM`/`APNs`).
- [ ] Bandeja de notificaciones *in-app* (`GET /notifications`, marcar como leída).
- [ ] Scheduler de recordatorios preventivos y control horario estricto **Ley 2300 de 2023** (L–V 7:00–19:00, Sáb 8:00–15:00, prohibido domingos/festivos Colombia y límite semanal).
- [ ] Pruebas unitarias de calendario festivos/horarios Ley 2300 y pruebas de reintento Outbox.

### Módulo 11: `reporting` & `support` *(Prioridad P2 — `RF-020`..`RF-025`)*
- [ ] Modelo `SupportCase` (`support_cases`) en Prisma + migración.
- [ ] Dashboard ejecutivo (`KPIs` consistentes con ledger: colocación, cartera vigente, mora por tramos, recaudo, próximos vencimientos).
- [ ] Búsqueda global paginada indexada con enmascaramiento de datos sensibles.
- [ ] Exportación controlada (`CSV`, `XLSX`, `PDF`) con minimización de datos y registro en `audit_logs`.
- [ ] Gestión administrativa de usuarios (`ACTIVO`/`BLOQUEADO` con revocación inmediata de `Refresh Tokens`).
- [ ] Canal PQR / Hábeas Data / disputas de pago con SLA y seguimiento.
- [ ] Pruebas de consistencia de totales y control de acceso admin.

### Módulo 12: `user-history` *(Prioridad P1 — `RF-022` ampliado)*
- [ ] Endpoint propio del usuario `GET /api/v1/history/me` (solo su propio historial; control anti-IDOR estricto).
- [ ] Endpoint administrativo `GET /api/v1/history/admin/users/:userId` protegido con `@AdminMfa()` y auditoría obligatoria en `audit_logs` por cada consulta.
- [ ] Resumen de comportamiento calculado con `Decimal.js`:
  - [ ] Total de solicitudes realizadas (desglosadas en `RADICADA`, `APROBADA`, `RECHAZADA`, `EXPIRADA`).
  - [ ] Total desembolsado, cantidad de préstamos (activos, pagados, en mora) y saldo insoluto actual.
  - [ ] Total pagado, cantidad de pagos puntuales vs. en mora y comprobantes rechazados.
- [ ] Línea de tiempo unificada y cronológica (*timeline*) con fechas exactas de: solicitudes, cambios de estado, contratos aceptados, desembolsos, pagos reportados y pagos conciliados.
- [ ] Pruebas de seguridad negativas (un usuario no puede consultar el historial de otro; un admin sin MFA recibe `403`).

---

## 5. Frontend Web (`apps/web` — React + Vite + TypeScript)

- [ ] **5.1 Inicialización base:** Scaffold Vite + React + TS (`strict`), Tailwind CSS, React Router, TanStack Query, Zustand, React Hook Form + Zod, conexión `@prestaya/shared`, cliente HTTP con refresh token rotativo y formateadores `COP` / `America/Bogota`.
- [ ] **5.2 Autenticación y Guardias:** Registro, verificación OTP, login, recuperación, MFA admin, `ProtectedRoute` y `RoleGuard` (`/app/*` vs. `/admin/*`).
- [ ] **5.3 Portal del Prestatario (`/app/*`):**
  - [ ] Perfil KYC, carga segura de cédula/recibo, destinos de desembolso y consentimientos.
  - [ ] Simulador conectado a `/api/v1/simulator` y radicación de solicitudes.
  - [ ] Seguimiento de solicitudes, subsanación (`REQUIERE_INFORMACION`) y aceptación de contrato.
  - [ ] Mis préstamos, calendario de cuotas, reporte de pago con comprobante y descarga de recibos.
  - [ ] Bandeja de notificaciones y tickets PQR.
- [ ] **5.4 Panel Administrativo (`/admin/*`):**
  - [ ] Dashboard ejecutivo de KPIs y búsqueda global.
  - [ ] Cola de solicitudes, visor de expediente con URLs prefirmadas y modal de decisión.
  - [ ] Registro de desembolso efectivo con comprobante.
  - [ ] Bandeja de conciliación de pagos.
  - [ ] Gestión de cartera/mora, usuarios, configuración de tasas, exportaciones y visor de auditoría.
- [ ] **5.5 Calidad Web:** Accesibilidad WCAG 2.2 AA, pruebas unitarias (`Vitest`) y E2E (`Playwright`).

---

## 6. Aplicación Móvil (`apps/mobile` — React Native + Expo + TypeScript)

- [ ] **6.1 Inicialización base:** Scaffold Expo + TS (`strict`), navegación (`Expo Router` o `React Navigation`), `TanStack Query`, `@prestaya/shared`, `expo-secure-store` (Keychain/Keystore), cliente HTTP con refresh rotativo y `Idempotency-Key`.
- [ ] **6.2 Autenticación:** Registro, OTP, login, recuperación de cuenta y desbloqueo biométrico local opcional.
- [ ] **6.3 KYC y Documentos:** Perfil, destinos de desembolso, consentimientos y captura guiada de documento/recibo con `expo-camera` / `expo-image-picker` / `expo-document-picker`.
- [ ] **6.4 Simulador, Solicitudes y Contratos:** Simulador conectado al backend, radicación, alerta `> COP $500.000`, seguimiento de estados y aceptación electrónica de contrato.
- [ ] **6.5 Préstamos, Pagos y Push:** Detalle de cuotas/mora, subida de comprobante de pago, recibos, registro de token `FCM`/`APNs` (`expo-notifications`), invalidación de caché al recibir push y PQR.
- [ ] **6.6 Calidad Móvil:** Pruebas unitarias (`Jest` + RNTL), flujos E2E (`Maestro`) y configuración `eas.json` para Android/iOS.

---

## 7. CI/CD, Infraestructura y Calidad Final

- [ ] Crear workflows en `.github/workflows/`: `backend-ci.yml`, `web-ci.yml`, `mobile-ci.yml`, `infra-ci.yml` con filtros `paths`.
- [ ] Crear `infra/docker/web.Dockerfile` y scripts `backup-postgres.sh` / `restore-postgres.sh`.
- [ ] Ejecutar pruebas de carga y concurrencia (`k6`: 500 usuarios concurrentes, `100 RPS`, doble conciliación simultánea).
- [ ] Ejecutar auditoría de seguridad previa a producción (OWASP ZAP / `pnpm audit` / revisión legal tasas y textos).
