# Arquitectura del Sistema — PrestaYA

> **Código:** `DOC-PRESTAYA-ARCH-01`  
> **Versión:** `2.0.0` (Aprobada: Monorepo + Monolito Modular sin microservicios)  
> **Fecha:** 2026-12-01  
> **Documento Histórico Relacionado:** [`arquitectura_diagramas_y_gu_a_de_desarrollo_prestaya_old.md`](./arquitectura_diagramas_y_gu_a_de_desarrollo_prestaya_old.md) (`DOC-PRESTAYA-02`, `1.1.0-RC`)

---

## 1. Aclaración Conceptual y Decisión Arquitectónica

### 1.1 Monorepo vs. Monolito Modular (Conceptos Ortogonales)
Es fundamental distinguir dos planos distintos del diseño de software:
- **Monorepo (Organización del código fuente):** Es almacenar múltiples proyectos independientes (`apps/web`, `apps/mobile`, `apps/backend`, `packages/shared`) dentro de un mismo repositorio Git usando `pnpm workspaces`. Cada aplicación tiene su propio `package.json`, sus propios scripts de build, sus propias pantallas/rutas y su propio despliegue independiente, mientras comparten tipos en `packages/shared`.
- **Monolito Modular vs. Microservicios (Arquitectura en tiempo de ejecución):** Define cómo se despliega y ejecuta el backend. Un **Monolito Modular** ejecuta todos los dominios de negocio en un único servidor backend bien estructurado por módulos con límites estrictos (y opcionalmente un proceso worker para tareas en segundo plano sobre la misma base de código), evitando la complejidad de red y transacciones distribuidas de los microservicios.

### 1.2 Decisión Aprobada: Monorepo + Monolito Modular + Workers Asíncronos (Sin Microservicios)
Considerando que el proyecto será desarrollado inicialmente por un único desarrollador Full Stack y maneja operaciones financieras críticas en `COP`:
- **Se descarta el uso de microservicios** para no complicar innecesariamente la operación, el despliegue ni la consistencia transaccional.
- **Se mantiene el Monorepo (`PrestaYA`)** con separación estricta entre aplicaciones independientes:
  1. `apps/web` (Portal de Usuarios + Panel Administrativo).
  2. `apps/mobile` (Aplicación móvil Android e iOS exclusivamente para prestatarios).
  3. `apps/backend` (API REST centralizada + Worker BullMQ/Outbox).
  4. `packages/shared` (Enums de dominio, esquemas de formato Zod y contratos de API compartidos).

**Beneficios directos de esta arquitectura:**
1. **Integridad ACID garantizada:** Operaciones compuestas como desembolso -> creación de préstamo -> generación de cuotas, o conciliación de pago -> asignación a cuotas -> recálculo de saldo -> bitácora de auditoría, ocurren dentro de **una única transacción ACID en PostgreSQL**.
2. **Productividad y mantenibilidad:** Cero sobrecarga de Sagas distribuidas, múltiples bases de datos o descubrimiento de servicios.
3. **Independencia de clientes:** Web y Móvil son aplicaciones totalmente desacopladas del servidor; se comunican únicamente vía HTTP/REST (`/api/v1`) y pueden desplegarse en sus propios canales (CDN web vs. Play Store / App Store).

---

## 2. Arquitectura del Backend (`apps/backend` — Monolito Modular)

### 2.1 Capas Internas por Módulo de Dominio
Cada módulo dentro de `apps/backend/src/modules/<dominio>/` sigue una separación limpia de responsabilidades:
1. **`presentation/` (`Controllers`, `DTOs`, `Guards`, `Interceptors`):** Expone endpoints REST `/api/v1/*`, valida entradas, aplica autenticación JWT, autorización RBAC, anti-IDOR y control de `Idempotency-Key`.
2. **`application/` (`Use Cases` / `Application Services`):** Orquesta flujos, abre transacciones ACID en Prisma (`$transaction`), coordina adaptadores externos y registra eventos en `outbox_events`.
3. **`domain/` (`Entities`, `Value Objects`, `Policies`, `Domain Services`):** Contiene la lógica financiera pura (`Decimal.js`, `LegalRatePolicy`, máquinas de estado, cálculos de amortización y mora) sin acoplamiento a HTTP ni al ORM.
4. **`infrastructure/` (`Repositories`, `Adapters`):** Implementa persistencia PostgreSQL vía Prisma, acceso S3/MinIO y clientes de notificación.

### 2.2 Catálogo de Módulos Internos y Responsabilidades

| Módulo | Responsabilidad Principal | Datos que Administra | Tipo de Ejecución |
| :--- | :--- | :--- | :--- |
| **`core` & `audit`** | Configuración validada (Zod), conexión Prisma, `CorrelationIdMiddleware`, filtro de excepciones, healthcheck (`/api/v1/health`) y bitácora *append-only*. | `audit_logs` | Transversal en API |
| **`auth`** | Registro, verificación OTP, login, rotación de `Refresh Tokens`, MFA obligatorio para `ADMINISTRADOR` y RBAC. | `users`, `user_sessions`, `otp_challenges` | Síncrona REST |
| **`users` & `consents`** | Perfil KYC, cifrado AES-256-GCM y hash HMAC-SHA256 de cédula, destinos de desembolso y consentimientos Ley 1581/2012. | `user_profiles`, `payout_destinations`, `consents` | Síncrona REST |
| **`documents`** | Validación MIME/*magic bytes*, subida a S3/MinIO privado, URLs prefirmadas con TTL corto y auditoría de descargas. | `documents` (+ objetos S3) | Síncrona REST + Job scan AV |
| **`rates` & `simulator`** | Políticas de tasas versionadas, `LegalRatePolicy` (bloqueo de usura) y motor de amortización exacto (`Decimal.js`). | `rate_policies`, `loan_quotes` | Síncrona REST |
| **`applications`** | Radicación idempotente, alerta umbral `> COP $500.000`, bandeja administrativa paginada y decisión formal. | `loan_applications`, `application_events` | Síncrona REST + Outbox |
| **`contracts`** | Congelamiento de oferta, generación de PDF contractual, huella `SHA-256` y aceptación electrónica verificable. | `loan_contracts` | Síncrona REST + Job PDF |
| **`loans` & `disbursements`** | Registro idempotente de desembolso efectivo, activación atómica del préstamo, generación de cuotas y job diario de mora. | `loans`, `disbursements`, `installments` | Síncrona REST + Cron `00:05` |
| **`payments`** | Reporte de comprobantes (`EN_REVISION` sin descontar saldo) y conciliación administrativa con `SELECT FOR UPDATE`. | `payment_submissions`, `payments`, `payment_allocations` | Síncrona REST + Outbox |
| **`notifications` & `scheduler`** | Procesador de `outbox_events` y colas `BullMQ` (Email, Push FCM/APNs, In-App) con control estricto de horario **Ley 2300/2023**. | `outbox_events`, `notifications` | Asíncrona (Worker BullMQ) |
| **`reporting` & `support`** | Dashboard KPIs consistente con ledger, búsqueda global paginada, exportaciones auditadas (`CSV`/`XLSX`/`PDF`) y tickets PQR. | `support_cases` | Síncrona REST + Job exportes |

> [!NOTE]
> **Worker dentro del mismo backend:** El procesamiento asíncrono (`BullMQ` + lector de `outbox_events` + cron diario `00:05 America/Bogota`) vive dentro de `apps/backend`, pudiendo ejecutarse en desarrollo en el mismo proceso o arrancarse con un entrypoint dedicado (`worker.main.ts`) en producción para evitar que un fallo de email/push afecte la API HTTP, **sin necesidad de crear un microservicio aparte**.

---

## 3. Arquitectura de Clientes Independientes (Web y Móvil)

### 3.1 Aplicación Web (`apps/web`)
- **Tecnología:** React + Vite + TypeScript (`strict`).
- **Alcance:** Portal del Prestatario (`/app/*`), Panel Administrativo (`/admin/*`) y Auth (`/auth/*`), separados mediante rutas y guardias de rol en UI (la autorización real siempre se valida en `apps/backend`).
- **Estado y Datos:** `TanStack Query` para datos del servidor + `Zustand` para estado UI/sesión ligero + `React Hook Form` + `Zod`.
- **Regla financiera:** Cero cálculo de intereses o aprobación local; consume `/api/v1/simulator` y formatea valores recibidos en `COP` y `America/Bogota`.

### 3.2 Aplicación Móvil (`apps/mobile`)
- **Tecnología:** React Native + Expo + TypeScript (`strict`).
- **Alcance:** Exclusivamente experiencia del Prestatario (`USUARIO`) en Android e iOS. Prohibido incluir módulos administrativos.
- **Capacidades nativas:** Tokens JWT almacenados en Keychain/Keystore vía `expo-secure-store`, captura documental y de comprobantes con `expo-camera` / `expo-image-picker` / `expo-document-picker`, y notificaciones push vía `expo-notifications` (`FCM` / `APNs`).
- **Independencia:** Posee su propia navegación, pantallas nativas y ciclo de compilación/tiendas (EAS Build), consumiendo el mismo backend `/api/v1` que Web.

---

## 4. Estrategia de Sincronización entre Web y Móvil

Web y Móvil operan sincronizadamente sobre los mismos datos sin duplicar lógica de negocio:

1. **Única Fuente de Verdad:** Todas las reglas, validaciones críticas, cálculos financieros y estados residen en `apps/backend` sobre PostgreSQL.
2. **Contratos Compartidos en el Monorepo (`packages/shared`) + OpenAPI:**
   - `packages/shared` exporta enums de estado, interfaces DTO y esquemas de formato básicos consumidos directamente por `apps/backend`, `apps/web` y `apps/mobile` con seguridad de tipos en tiempo de compilación.
   - `apps/backend` expone adicionalmente documentación **OpenAPI 3.1** (`/api/v1/docs` en desarrollo/staging).
3. **APIs Versionadas (`/api/v1`):** Todos los clientes consumen rutas bajo `/api/v1/*`. Cambios incompatibles futuros requerirán `/api/v2/*`.
4. **Autenticación Centralizada Multi-Sesión:** JWT Access (`15 min`) + Refresh Token rotativo por sesión (`user_sessions`), con revocación inmediata al cerrar sesión o bloquear un usuario (`RF-024`).
5. **Idempotencia y Errores Estandarizados:** Las operaciones críticas (radicar solicitud, desembolsar, conciliar pago) exigen `Idempotency-Key` (UUID v4) y retornan respuestas de error unificadas con `correlationId`.
6. **Sincronización sin WebSockets en MVP:**
   - Para el MVP **no se requieren WebSockets**, reduciendo complejidad en backend y consumo de batería en móvil.
   - **Web -> Móvil:** Al aprobar una solicitud, confirmar desembolso o conciliar un pago en Web Admin, el backend registra `outbox_events` -> el Worker envía **Push Notification (`FCM`/`APNs`)** -> al tocar el push o volver la app a primer plano (`AppState`), `TanStack Query` en `apps/mobile` invalida caché y consulta el nuevo estado desde `/api/v1`.
   - **Móvil -> Web:** Al radicar solicitud o reportar pago desde Móvil, PostgreSQL persiste el cambio al instante; el Portal Web del usuario lo refleja de inmediato y la bandeja Admin lo actualiza mediante refetch al enfocar pestaña y *polling* ligero configurable (`30–60 s`) en colas activas.

---

## 5. Estrategia de Despliegue y Evolución Cloud (De Local Gratuito a Producción)

| Componente | Desarrollo Local (Gratuito) | Etapa Inicial Cloud (Capa Gratuita / Bajo Costo) | Etapa Escalada (Producción Administrada) |
| :--- | :--- | :--- | :--- |
| **PostgreSQL 16** | Docker Compose (`postgres:16-alpine`) | Neon / Supabase / Railway Postgres | AWS RDS PostgreSQL / Cloud SQL Multi-AZ + PITR |
| **Redis 7** | Docker Compose (`redis:7-alpine`) | Upstash Redis / Redis Cloud (tier gratuito) | ElastiCache / Memorystore Redis |
| **Object Storage S3** | MinIO (Chainguard en Docker) | Cloudflare R2 (10 GB gratis, sin egress) | Amazon S3 privado cifrado KMS |
| **Email Transaccional** | Mailpit (`localhost:8025`) | Resend / Brevo (capa gratuita) | Amazon SES / Postmark |
| **Push Móvil** | Expo Dev Client | Firebase FCM + Apple APNs | FCM + APNs |
| **Backend (`apps/backend`)** | Node 22 + pnpm en host o Docker | Render / Fly.io / Railway (imagen `backend.Dockerfile`) | Cloud Run / ECS Fargate + Auto-scaling |
| **Web (`apps/web`)** | Vite dev server (`:5173`) | Vercel / Cloudflare Pages (gratuito, CDN) | Cloudflare Pages / CloudFront + S3 |
| **Móvil (`apps/mobile`)** | Expo Go / Dev Client | Expo EAS Build (free tier) + Play/App Store | EAS Build + CI/CD automático a tiendas |

> [!TIP]
> Toda integración externa (`S3`, `SMTP`, `PostgreSQL`, `Redis`, `Push`) se abstrae tras puertos/adaptadores configurados exclusivamente mediante variables de entorno, permitiendo migrar de entorno local o capas gratuitas a cloud administrado sin reescribir código de negocio.
