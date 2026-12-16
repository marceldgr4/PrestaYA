# Plan de Saneamiento y Continuidad del Desarrollo — PrestaYA

> **Código:** `DOC-PRESTAYA-MIG-01`  
> **Versión:** `2.0.0` (Plan de continuidad sobre el Monorepo + Monolito Modular — **Pendiente de ejecución**)  
> **Fecha:** 2026-12-01  
> **Principio Rector:** Preservar el 100% del trabajo existente (`apps/backend`, `packages/shared`, `infra/`, `docker-compose.yaml`, hooks, `pnpm-lock.yaml` y documentos históricos `*_old.md`) y corregir los defectos del scaffold antes de desarrollar nuevas funcionalidades.

---

## 1. Línea Base Actual Verificada (Punto de Partida)

El repositorio `PrestaYA` (rama `feat/backend-scaffold`, basada en `develop` `6c57835`) cuenta con:
- Infraestructura Docker local lista (`docker-compose.yaml`, `backend.Dockerfile`, `generate-secrets.mjs`).
- `packages/shared` compilando (con `packages/shared/package-lock.json` eliminado localmente sin commit aún).
- `apps/backend` con scaffold inicial (`main.ts`, `app.module.ts`, `prisma/schema.prisma` con 4 modelos).
- `apps/web` vacía; `apps/mobile` sin crear.
- Documentación histórica preservada (`*_old.md`) y documentación v2.0.0 actualizada al enfoque Monorepo + Monolito Modular.

---

## 2. Plan de Trabajo por Etapas (Sin Pérdida de Avances)

### Etapa 0 — Saneamiento del Monorepo y Cierre de Reglas Pendientes
**Objetivo:** Dejar limpio y estable el scaffold actual antes de programar módulos de negocio.
1. **Confirmar limpieza en Git (`feat/backend-scaffold`):**
   - Consolidar la eliminación de `packages/shared/package-lock.json` (lockfile residual de npm).
   - Integrar la nueva documentación `docs/` junto con los archivos `*_old.md` preservados y actualizar el `README.md` raíz.
   - Crear la rama `staging` en el repositorio remoto cuando se fusione la base a `develop`.
2. **Corregir defectos detectados en el scaffold actual:**
   - En `apps/backend/src/main.ts`: cambiar `CORS_ALLOWED_ORIGIN` a `CORS_ORIGINS` (coincidiendo con `.env.example`).
   - En `apps/backend/src/app.module.ts`: corregir `ThrottlerModule` de `ttl: 6000` a `ttl: 60000`.
   - En `.nvmrc`: cambiar `26` a `22` (alineado con `backend.Dockerfile` y `package.json`).
   - Instalar en `apps/backend`: `eslint` + config TS (para que `pnpm lint` pase), `jest` + `ts-jest` + `supertest` (para `pnpm test`), `decimal.js` (`RN-09`) y `@nestjs/swagger`.
3. **Cerrar definiciones de negocio con el propietario (`RN-P01`..`RN-P04`):**
   - Confirmar tasa `E.A.` dentro de usura Superfinanciera, sistema de amortización y redondeo `COP`, prelación de pagos y días de gracia/mora.

---

### Etapa 1 — Homologación de Contratos y Módulo 1 (`Core`, `Health` y `Audit`)
**Objetivo:** Establecer la base confiable del backend y contratos compartidos en `@prestaya/shared`.
1. **Homologar enums en `packages/shared/src/enums/index.ts` y `apps/backend/prisma/schema.prisma`:**
   - Eliminar `LoanStatus.PENDING_DISBURSEMENT` (contradice `RN-06`).
   - Incorporar los estados completos aprobados en `DOC-PRESTAYA-01` (`REQUIERE_INFORMACION`, `LISTA_PARA_DESEMBOLSO`, `DESEMBOLSADA`, `ACLARACION_SOLICITADA`).
   - Implementar esquemas Zod reutilizables de formato básico en `packages/shared/src/schemas/`.
2. **Implementar Módulo 1 (`core`, `prisma`, `health`, `audit`):**
   - Usar como referencia `GUIA_MODULO_CORE_Y_AUDITORIA_old.md`, **corrigiendo**: `CORS_ORIGINS`, consistencia de imports en `tsconfig.json`, `seed.ts` sin tasas activas en producción (`isEnabledForProduction: false`) y sin hashes falsos, usando `ts-node` (ya instalado) o agregando `tsx`.
   - Exponer `GET /api/v1/health` (validando `HEALTHCHECK` de `backend.Dockerfile`) y `/api/v1/docs` (OpenAPI/Swagger).
3. **Generar primera migración versionada de Prisma (`prisma migrate dev --name init_phase_1`)** y crear pruebas unitarias/integración iniciales contra `prestaya_test`.
4. **Crear pipelines CI en `.github/workflows/`** (`backend-ci.yml`, `infra-ci.yml`).

---

### Etapa 2 — Construcción Incremental del Backend + Inicialización de `apps/web` y `apps/mobile`
**Objetivo:** Desarrollar el MVP de forma modular dentro del monorepo manteniendo Web y Móvil sincronizados con el mismo backend.
1. **Bloque A (Identidad y Expediente):**
   - Backend: `auth` (JWT rotativo + MFA admin + RBAC) -> `users` & `consents` (KYC cifrado AES-256-GCM + Ley 1581) -> `documents` (S3/MinIO privado + *magic bytes* + URLs prefirmadas).
   - Inicializar **`apps/web`** (React + Vite + TS + Tailwind + TanStack Query + `web-ci.yml`) con pantallas de Auth, Perfil KYC y carga de documentos.
   - Inicializar **`apps/mobile`** (React Native + Expo + TS + SecureStore + `mobile-ci.yml`) con Auth, KYC y captura de cámara.
2. **Bloque B (Motor Financiero, Solicitudes y Contratos):**
   - Backend: `rates` & `simulator` (`Decimal.js` + `LegalRatePolicy`) -> `applications` (`Idempotency-Key`, alerta `> COP $500.000`, bandeja Admin) -> `contracts` (PDF + SHA-256 + aceptación).
   - Web & Móvil: Simulador conectado al backend, radicación de solicitudes y aceptación de contrato; en Web Admin, bandeja de revisión y decisión.
3. **Bloque C (Desembolso, Cartera, Pagos, Notificaciones y Analítica):**
   - Backend: `loans` & `disbursements` (activación atómica + cuotas + cron `00:05`) -> `payments` (reporte `EN_REVISION` + conciliación `SELECT FOR UPDATE`) -> `notifications` (Worker BullMQ + Outbox + FCM/APNs + Ley 2300/2023) -> `reporting` & `support` (KPIs, exportes CSV/XLSX/PDF, PQR).
   - Web & Móvil: Consulta de cuotas/saldos, carga de comprobantes, recibos, notificaciones push y PQR; en Web Admin, registro de desembolso, conciliación y dashboard.

---

### Etapa 3 — Hardening, Pruebas E2E y Salida a Staging / Producción
1. Pruebas E2E automatizadas con Playwright (`apps/web`) y Maestro (`apps/mobile`) contra backend y PostgreSQL reales.
2. Pruebas de concurrencia/idempotencia (`k6`) y auditoría de seguridad (OWASP API Top 10, anti-IDOR, MFA obligatorio).
3. Validación UAT en rama `staging` y despliegue productivo con backups PITR (`RPO <= 15 min`, `RTO <= 4 h`).

---

## 3. Riesgos Principales y Mitigaciones

| Riesgo | Impacto | Mitigación |
| :--- | :---: | :--- |
| **Iniciar `rates`/`loans` sin reglas legales confirmadas (`RN-P01`..`P04`)** | Crítico | Congelar parámetros de tasas, amortización, prelación y mora por escrito con el propietario antes de implementar Bloque B. |
| **Aplicar `GUIA_MODULO_CORE_Y_AUDITORIA_old.md` sin corregir errores detectados** | Alto | Aplicar las correcciones documentadas en Etapa 0/1 (`CORS_ORIGINS`, `ttl: 60000`, `isEnabledForProduction: false`, imports TS). |
| **Lógica financiera duplicada en Web o Móvil** | Alto | Mantener todo cálculo en `apps/backend`; `apps/web` y `apps/mobile` solo consumen `/api/v1` y formatean moneda/fechas. |
