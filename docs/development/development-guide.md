# Guía de Desarrollo y Configuración Local — PrestaYA

> **Código:** `DOC-PRESTAYA-DEV-01`  
> **Versión:** `2.0.0` (Actualizada tras auditoría del monorepo e infraestructura)  
> **Fecha:** 2026-12-01  
> **Documento Histórico Relacionado:** [`arquitectura_diagramas_y_gu_a_de_desarrollo_prestaya_old.md`](../architecture/arquitectura_diagramas_y_gu_a_de_desarrollo_prestaya_old.md) (§6, §8–§10)

---

## 1. Estado Real Auditado del Monorepo Actual

Antes de ejecutar o continuar código nuevo, ten presentes las **brechas exactas detectadas en el código actual** (rama `feat/backend-scaffold`):

| Área | Estado Real Verificado | Acción Requerida Antes de Continuar |
| :--- | :--- | :--- |
| **Compilación (`pnpm build` / `pnpm typecheck`)** | ✅ Pasa (`packages/shared` y `apps/backend`). | Ninguna. |
| **Formato (`pnpm format:check`)** | ✅ Pasa con Prettier en todo el repo. | Ninguna. |
| **Linter (`pnpm lint`)** | ❌ **Falla** (`sh: eslint: command not found`). No hay `eslint` en `apps/backend/package.json` ni configuración ESLint. | Instalar `eslint` + `@typescript-eslint/*` + config en `apps/backend` (y raíz/clientes al crearlos). |
| **Pruebas (`pnpm test`)** | ⚠️ Sin suite de pruebas (`jest` no está instalado ni existen archivos `*.spec.ts`). | Instalar `jest`, `ts-jest`, `@types/jest`, `supertest` y crear pruebas del Módulo 1. |
| **Healthcheck (`/api/v1/health`)** | ⚠️ [`infra/docker/backend.Dockerfile`](../../infra/docker/backend.Dockerfile) lo consulta, pero aún **no está implementado** en `apps/backend/src/`. | Implementar `HealthModule` en Módulo 1. |
| **CORS en `main.ts`** | 🐛 [`apps/backend/src/main.ts`](../../apps/backend/src/main.ts) lee `process.env.CORS_ALLOWED_ORIGIN` (singular), mientras [`.env.example`](../../.env.example) define `CORS_ORIGINS`. | Corregir `main.ts` para leer `CORS_ORIGINS`. |
| **Throttler en `app.module.ts`** | 🐛 [`apps/backend/src/app.module.ts`](../../apps/backend/src/app.module.ts) configura `ttl: 6000` (6 segundos) en vez de `60000` (60 segundos). | Corregir a `ttl: 60000`. |
| **Node.js en `.nvmrc`** | ⚠️ [`.nvmrc`](../../.nvmrc) indica `26`, mientras [`package.json`](../../package.json) pide `>=22.12.0` y `backend.Dockerfile` usa `22-alpine`. | Estandarizar `.nvmrc` a `22` (Node 22 LTS). |
| **Migraciones Prisma** | ⚠️ No existe `apps/backend/prisma/migrations/` ni `prisma/seed.ts`. | Homologar enums en `packages/shared` + `schema.prisma` y generar migración inicial. |
| **Web y Móvil** | ⚠️ `apps/web` está vacía; `apps/mobile` no existe aún. | Inicializar según orden definido en [`migration-strategy.md`](./migration-strategy.md). |

---

## 2. Requisitos Previos de Herramientas

- **Node.js:** `22.x LTS` (`>= 22.12.0`).
- **pnpm:** `10.x` (`packageManager`: `pnpm@10.34.9` en `package.json`).
- **Docker Engine** `>= 24.0` y **Docker Compose** `>= 2.20`.
- **Git** `>= 2.40`.
- **Para `apps/mobile` (al inicializarla):** Xcode (en macOS para iOS Simulator) y/o Android Studio (SDK API 24+ / emulador Android) + Expo CLI (`npx expo`).

---

## 3. Configuración Local Paso a Paso

### 3.1 Instalación y Variables de Entorno
```bash
# 1. Instalar dependencias de todo el monorepo
pnpm install

# 2. Generar archivo .env local con secretos criptográficos aleatorios (permisos 600)
# NOTA: Si .env ya existe, no lo sobrescribas a menos que reinicies volúmenes Docker.
pnpm secrets:generate
```

> [!WARNING]
> Nunca edites `.env.example` con secretos reales ni intentes subir `.env` a Git. El hook `.husky/pre-commit` y `scripts/block-env-files.mjs` bloquean el commit si se detecta un `.env` real.

### 3.2 Levantamiento de Infraestructura Base en Docker
El archivo [`docker-compose.yaml`](../../docker-compose.yaml) levanta **4 servicios locales gratuitos** endurecidos (puertos enlazados exclusivamente a `127.0.0.1`):
- **PostgreSQL 16 (`prestaya-postgres`):** `127.0.0.1:5432` (crea automáticamente `prestaya_db` y `prestaya_test` mediante `infra/docker/postgres/init/01-create-test-database.sql`).
- **Redis 7 (`prestaya-redis`):** `127.0.0.1:6379` (con contraseña `REDIS_PASSWORD` y `maxmemory-policy noeviction` requerido por BullMQ).
- **MinIO S3 (`prestaya-minio` + `minio-init`):** API en `127.0.0.1:9000`, Consola Web en `127.0.0.1:9001` (crea automáticamente el bucket privado `prestaya-private-docs`).
- **Mailpit (`prestaya-mailpit`):** SMTP en `127.0.0.1:1025`, bandeja Web en `http://127.0.0.1:8025`.

```bash
# Levantar infraestructura base
pnpm infra:up

# Verificar que todos los contenedores estén saludables
pnpm infra:ps

# Consultar logs en vivo si algún contenedor falla
pnpm infra:logs

# Detener conservando datos
pnpm infra:down

# Resetear volúmenes locales (DESTRUCTIVO en local: borra DB y archivos MinIO)
pnpm infra:reset
```

### 3.3 Compilación, Ejecución y Pruebas por Workspace
```bash
# Compilar todos los paquetes y aplicaciones del monorepo
pnpm build

# Verificación estricta de tipos TypeScript en todo el monorepo
pnpm typecheck

# Verificar formato Prettier
pnpm format:check

# Ejecutar Backend API en desarrollo (http://localhost:3000/api/v1)
pnpm --filters @prestaya/backend start:dev

# Ejecutar Frontend Web en desarrollo (cuando se inicialice apps/web, http://localhost:5173)
pnpm --filters @prestaya/web dev

# Ejecutar App Móvil Expo (cuando se inicialice apps/mobile)
pnpm --filters @prestaya/mobile start
```

---

## 4. Convenciones de Código y Seguridad para Desarrolladores

1. **Precisión financiera (`RN-09`):** Todo cálculo de capital, interés, mora, cuotas o abonos en `apps/backend` debe usar `Decimal.js` y persistirse en `NUMERIC(18,2)`. Prohibido usar `number`/`float` de JS para aritmética monetaria.
2. **Validación estricta de entorno al arranque:** `apps/backend` debe validar con Zod todas las variables requeridas (`DATABASE_URL`, `REDIS_PASSWORD`, `JWT_*`, `PII_ENCRYPTION_KEY`, `S3_*`) en `ConfigModule` para fallar inmediatamente si falta alguna.
3. **Prohibido duplicar reglas de negocio en clientes:** `apps/web` y `apps/mobile` solo validan formato de entrada (Zod) y formatean visualización (`COP` y `America/Bogota`), nunca calculan intereses definitivos ni aprueban transiciones.
4. **Logs seguros:** Nunca imprimir `password`, tokens JWT, `document_number` sin enmascarar ni secretos en `Logger` o `console.log`. Todo error HTTP debe incluir `correlationId`.
5. **Pruebas obligatorias antes de PR:**
   - Unitarias en motor financiero y máquinas de estado (`>= 85%` cobertura).
   - Integración contra `prestaya_test` verificando restricciones `UNIQUE` de idempotencia, bloqueos `FOR UPDATE` y RBAC/anti-IDOR.
