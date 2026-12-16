# Flujo de Trabajo Git, GitHub y CI/CD — PrestaYA

> **Código:** `DOC-PRESTAYA-GIT-01`  
> **Versión:** `2.0.0` (Homologado para Monorepo `PrestaYA`)  
> **Fecha:** 2026-12-01  
> **Estado Actual Verificado en el Repo:** Ramas existentes: `main`, `develop`, `chore/docker-infra`, `feat/backend-scaffold` (activa). La rama `staging` aún no existe. No existen workflows en `.github/workflows/`. Ya están configurados `husky`, `lint-staged`, `commitlint.config.mjs` y `scripts/block-env-files.mjs`.

---

## 1. Estrategia de Ramas (GitHub Flow Adaptado)

El monorepo `PrestaYA` utiliza **3 ramas permanentes** y ramas efímeras por tarea:

| Rama | Tipo | Propósito | Despliegue Asociado |
| :--- | :--- | :--- | :--- |
| **`main`** | Permanente (Protegida) | Código estable en producción. Solo recibe PRs desde `staging` o `hotfix/*`. Cada release se etiqueta con tag SemVer. | Producción |
| **`staging`** | Permanente (Protegida) | Preproducción y pruebas UAT. Recibe merges desde `develop`. *(Nota: pendiente crear esta rama tras consolidar `feat/backend-scaffold`).* | Staging / QA |
| **`develop`** | Permanente (Protegida) | Rama principal de integración continua de nuevas funcionalidades. | Desarrollo integrado |
| **`feat/<alcance>-<descripcion>`** | Efímera (desde `develop`) | Nueva funcionalidad (ej. `feat/auth-jwt-mfa`, `feat/web-simulator`, `feat/mobile-payment-upload`). | Preview / Local |
| **`fix/<alcance>-<descripcion>`** | Efímera (desde `develop`) | Corrección de errores no productivos (ej. `fix/backend-cors-env`). | Local |
| **`hotfix/<alcance>-<descripcion>`** | Efímera (desde `main`) | Corrección urgente en producción. Tras merge a `main`, se retrointegra a `staging` y `develop`. | Producción |
| **`chore/...`, `docs/...`, `refactor/...`, `sec/...`** | Efímera (desde `develop`) | Infraestructura, documentación, refactorización o parches de seguridad. | Local |

---

## 2. Convenciones de Commits (Conventional Commits)

Se conserva la configuración ya auditada en [`commitlint.config.mjs`](../../commitlint.config.mjs):

**Formato:** `<tipo>(<alcance>): <descripción imperativa en minúsculas, máx. 100 caracteres>`

- **Tipos permitidos (`type-enum`):** `feat`, `fix`, `sec`, `perf`, `refactor`, `test`, `docs`, `build`, `ci`, `chore`, `style`, `revert`.
- **Alcances configurados (`scope-enum`):**
  - Dominios: `core`, `audit`, `auth`, `users`, `consents`, `documents`, `rates`, `simulator`, `applications`, `contracts`, `loans`, `disbursements`, `payments`, `notifications`, `scheduler`, `reporting`, `support`.
  - Capas/Workspace: `backend`, `web`, `mobile`, `shared`, `prisma`, `infra`, `docker`, `ci`, `deps`, `repo`, `architecture`, `docs`.

**Ejemplos válidos:**
- `feat(auth): implementar registro con otp y refresh token rotativo`
- `fix(backend): corregir ttl de throttler a 60000 ms y variable CORS_ORIGINS`
- `sec(documents): validar magic bytes y firma temporal s3`
- `docs(architecture): documentar enfoque monorepo y monolito modular`

---

## 3. Flujo de Pull Requests y Protección de Ramas

### 3.1 Reglas de Protección en GitHub (`main`, `staging`, `develop`)
1. Prohibido hacer `git push --force` o commits directos sobre `main`, `staging` y `develop`.
2. Todo cambio entra mediante **Pull Request** con **status checks verdes obligatorios**.
3. Exigir resolución de conversaciones abiertas y borrado automático de ramas efímeras tras el merge.
4. Preferir **Squash and Merge** hacia `develop` (historial limpio) y **Merge Commit** (sin squash) de `develop -> staging -> main` para trazabilidad de releases.

### 3.2 Checklist Mínimo de Pull Request
- [ ] Referencia al Issue (`Closes #<id>`) y trazabilidad con requisito (`RF-XXX` / `RN-XX`).
- [ ] Sin archivos `.env`, llaves privadas ni datos sensibles (respaldado localmente por [`scripts/block-env-files.mjs`](../../scripts/block-env-files.mjs)).
- [ ] `pnpm format:check`, `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm build` aprobados.
- [ ] Si se modificó `packages/shared`, se verificó compatibilidad en `apps/backend`, `apps/web` y `apps/mobile`.

---

## 4. Versionamiento, Tags y Gestión de Incidencias

### 4.1 Versionamiento Semántico (`SemVer`) y Tags
- Formato de tags en el monorepo: `vMAJOR.MINOR.PATCH` (ej. `v0.1.0` para hitos internos MVP, `v1.0.0` al lanzamiento productivo).
- Si se requiere etiquetar releases móviles independientes para tiendas, pueden usarse tags específicos como `mobile-v1.0.0`.

### 4.2 Gestión de Incidencias (GitHub Issues & Projects)
- **Plantillas sugeridas en `.github/ISSUE_TEMPLATE/`:**
  - `feature.yml`: Historia de usuario, `RF/RN` relacionado, criterios de aceptación e impacto en Backend/Web/Móvil.
  - `bug.yml`: Pasos de reproducción, plataforma, `correlationId` y logs redactados.
  - `decision.yml`: Definiciones de negocio pendientes (`RN-P01`..`RN-P04`).
- **Etiquetas estándar:** `type:feature`, `type:bug`, `type:security`, `priority:P0-critical`, `priority:P1-high`, `area:backend`, `area:web`, `area:mobile`, `area:infra`, `blocked:legal`.

---

## 5. Pipelines Iniciales CI/CD (GitHub Actions — Capa Gratuita)

Al mantener un monorepo, los workflows usan **filtros por ruta (`paths`)** para no gastar minutos gratuitos ejecutando pruebas de Móvil cuando solo cambió Web o Backend:

| Workflow (`.github/workflows/`) | Rutas que lo Disparan (`paths`) | Jobs del Pipeline |
| :--- | :--- | :--- |
| **`backend-ci.yml`** | `apps/backend/**`, `packages/shared/**`, `package.json`, `pnpm-lock.yaml` | `prettier --check`, `eslint`, `tsc --noEmit`, servicios `postgres:16` + `redis:7`, `prisma migrate deploy`, `jest` (unit + integration), `nest build` y validación de `backend.Dockerfile`. |
| **`web-ci.yml`** | `apps/web/**`, `packages/shared/**`, `package.json`, `pnpm-lock.yaml` | `prettier --check`, `eslint`, `tsc --noEmit`, `vitest`, `vite build` y despliegue preview/staging/prod (Vercel / Cloudflare Pages). |
| **`mobile-ci.yml`** | `apps/mobile/**`, `packages/shared/**`, `package.json`, `pnpm-lock.yaml` | `prettier --check`, `eslint`, `tsc --noEmit`, `jest`, `npx expo-doctor` y EAS preview/build bajo demanda o tag. |
| **`infra-ci.yml`** | `docker-compose.yaml`, `infra/**`, `.env.example` | `docker compose config -q`, `hadolint` en Dockerfiles y `node --check` en scripts. |
