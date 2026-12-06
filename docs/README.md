# Documentación Técnica de PrestaYA

> **Versión:** `2.0.0` (Arquitectura Monorepo + Monolito Modular aprobada; reglas de negocio `RN-P01`..`RN-P04` pendientes de definición legal/cliente)  
> **Última actualización:** 2026-12-01  
> **Alcance:** Auditoría integral, arquitectura Monolito Modular en Monorepo (`apps/backend`, `apps/web`, `apps/mobile`, `packages/shared`), stack tecnológico aprobado, base de datos PostgreSQL única, sincronización Web–Móvil y plan de saneamiento y continuidad.

---

## 1. Propósito de esta Documentación

Este índice centraliza la documentación técnica y funcional actualizada de **PrestaYA** (plataforma multiplataforma de gestión de préstamos personales en Colombia, moneda `COP`, zona horaria `America/Bogota`).

Decisiones arquitectónicas confirmadas tras la auditoría:
- **Organización de código:** Se mantiene el **Monorepo actual (`PrestaYA`)** con `pnpm workspaces` (`apps/backend`, `apps/web`, `apps/mobile`, `packages/shared`, `infra/`, `docs/`), permitiendo que Web, Móvil y Backend se desarrollen como aplicaciones independientes compartiendo contratos tipados.
- **Arquitectura de sistema:** Se adopta un **Monolito Modular en Backend + Procesamiento Asíncrono (Colas BullMQ/Outbox)** sobre una única base de datos **PostgreSQL 16+**, **descartando microservicios** para evitar complejidad distribuida innecesaria y garantizar consistencia ACID financiera con un desarrollador Full Stack.
- **Stack cliente aprobado:** **React + Vite + TypeScript** para Web (`apps/web`) y **React Native + Expo + TypeScript** para Móvil (`apps/mobile`).

Todos los documentos originales previos a esta reorganización se conservan intactos bajo el sufijo `_old.md` y se listan en la [Sección 4 (Documentación Histórica)](#4-documentación-histórica-preservada-_old).

---

## 2. Orden Recomendado de Lectura

| Orden | Documento | Propósito Principal | Audiencia |
| :---: | :--- | :--- | :--- |
| **1** | [`requirements/requirements.md`](./requirements/requirements.md) | Fuente consolidada de requerimientos funcionales (`RF-001` a `RF-025`), no funcionales (`RNF-01` a `RNF-14`), reglas de negocio (`RN-01` a `RN-10`), reglas pendientes (`RN-P01` a `RN-P04`), marco legal y auditoría de consistencia. | Producto, Negocio, Legal, Arquitectura, QA |
| **2** | [`architecture/technology-stack.md`](./architecture/technology-stack.md) | Comparativa **React Native vs. Flutter**, justificación de **React + Vite + TypeScript** (Web), **React Native + Expo + TypeScript** (Móvil), **NestJS + TypeScript** (Backend), **PostgreSQL** y servicios gratuitos/locales. | Arquitectura, Full Stack, Tech Lead |
| **3** | [`architecture/architecture.md`](./architecture/architecture.md) | Distinción entre **Monorepo** y **Monolito Modular**, módulos de dominio en `apps/backend`, workers asíncronos (Outbox/BullMQ), arquitectura independiente de Web y Móvil, sincronización entre plataformas y despliegue. | Arquitectura, Backend, Frontend, Móvil |
| **4** | [`database/database-design.md`](./database/database-design.md) | Auditoría de `schema.prisma`, modelo entidad-relación completo (20 tablas) en una única instancia PostgreSQL 16+, integridad ACID, restricciones `CHECK`, índices y homologación de enums. | Arquitectura de Datos, Backend, DBA |
| **5** | [`diagrams/system-diagrams.md`](./diagrams/system-diagrams.md) | Diagramas Mermaid coherentes con la arquitectura: contexto, Monorepo + Monolito Modular, sincronización Web–Móvil, flujos de solicitud/desembolso/pago y ERD. | Todo el equipo técnico |
| **6** | [`development/project-structure.md`](./development/project-structure.md) | Estructura detallada de carpetas del Monorepo `PrestaYA`: `apps/backend`, `apps/web`, `apps/mobile`, `packages/shared`, `infra/` y `.github/workflows/`. | Full Stack, Frontend, Móvil, DevOps |
| **7** | [`development/git-workflow.md`](./development/git-workflow.md) | Estrategia de ramas (`main`, `staging`, `develop`), Pull Requests, Conventional Commits, tags SemVer, protección de ramas y CI/CD con filtros por ruta en el monorepo. | Todo el equipo técnico |
| **8** | [`development/development-guide.md`](./development/development-guide.md) | Guía práctica de instalación local, Docker Compose, variables de entorno, scripts, pruebas y hallazgos reales detectados en el scaffold actual. | Desarrolladores, QA |
| **9** | [`development/migration-strategy.md`](./development/migration-strategy.md) | Plan de transición por etapas para sanear los defectos detectados en el scaffold actual, homologar `packages/shared` + Prisma y construir los módulos de Backend, Web y Móvil sin perder avances. | Tech Lead, Full Stack, DevOps |
| **10** | [`development/module-progress.md`](./development/module-progress.md) | Tablero y checklist detallado módulo por módulo (Etapa 0, `@prestaya/shared`, Módulos 1–11 del Backend, Web, Móvil y CI/CD) para llevar control real del desarrollo. | Todo el equipo técnico |
| **11** | [`development/stage-0-fixes-guide.md`](./development/stage-0-fixes-guide.md) | Guía práctica paso a paso con código exacto para aplicar las correcciones obligatorias de Etapa 0 y homologar `packages/shared` (`enums`, `schemas`, `contracts`). | Desarrollador Full Stack |
| **12** | [`development/module-1-core-audit-guide.md`](./development/module-1-core-audit-guide.md) | Guía completa con código, migración `CHECK` SQL, `seed.ts` seguro y pruebas unitarias/integración para completar el Módulo 1 (`core` & `audit`) al 100%. | Desarrollador Full Stack |

---

## 3. Resumen Rápido de Hallazgos de Auditoría (Estado Real al 2026-12-01)

- **Fuente principal de requerimientos:** El documento histórico `DOC-PRESTAYA-01` (`1.1.0-RC`, 27/11/2026), hoy preservado como [`documentaci_n_t_cnica_y_especificaci_n_de_requisitos_prestaya_old.md`](./requirements/documentaci_n_t_cnica_y_especificaci_n_de_requisitos_prestaya_old.md).
- **Estado del código fuente en el Monorepo (`feat/backend-scaffold`):**
  - `apps/backend`: Scaffold inicial mínimo en NestJS 10 + Prisma 6 (`src/main.ts`, `src/app.module.ts`, `prisma/schema.prisma` con 4 modelos de Fase 1: `User`, `UserProfile`, `RatePolicy`, `AuditLog`). Sin módulos de negocio, sin endpoint `/api/v1/health` implementado, sin carpeta `prisma/migrations/`, sin `seed.ts` ni pruebas automatizadas.
  - `packages/shared`: Enums de dominio y contratos base TypeScript compilables (`tsc`). Contiene `zod` como dependencia sin esquemas implementados aún. Se detectó divergencia de nomenclatura e idiomas de enums respecto a la documentación (`RN-06`).
  - `apps/web`: Directorio vacío (0 archivos).
  - `apps/mobile`: No existe aún en el monorepo.
  - `infra/` y `docker-compose.yaml`: Infraestructura Docker local endurecida y funcional (PostgreSQL 16, Redis 7, MinIO Chainguard, Mailpit) y script `generate-secrets.mjs`. Sin carpeta `.github/workflows/` de CI/CD.
  - **Validación ejecutada:** `pnpm typecheck`, `pnpm build` y `pnpm format:check` pasan; `pnpm lint` falla porque `eslint` no está instalado en `apps/backend/package.json`.

---

## 4. Documentación Histórica Preservada (`*_old`)

Todos los documentos previos se mantienen íntegros sin edición de su contenido original:

| Archivo Histórico (`*_old.md`) | Nombre Original | Propósito Original | Versión / Fecha | Estado |
| :--- | :--- | :--- | :--- | :--- |
| [`requirements/documentaci_n_t_cnica_y_especificaci_n_de_requisitos_prestaya_old.md`](./requirements/documentaci_n_t_cnica_y_especificaci_n_de_requisitos_prestaya_old.md) | `documentaci_n_t_cnica_y_especificaci_n_de_requisitos_prestaya.md` | SRS consolidado (`DOC-PRESTAYA-01`) con 25 RF, 14 RNF, 10 RN, conflictos y riesgos. | `1.1.0-RC` / 27-11-2026 | Histórico preservado |
| [`architecture/arquitectura_diagramas_y_gu_a_de_desarrollo_prestaya_old.md`](./architecture/arquitectura_diagramas_y_gu_a_de_desarrollo_prestaya_old.md) | `arquitectura_diagramas_y_gu_a_de_desarrollo_prestaya.md` | Arquitectura monolito modular, diagramas Mermaid, 20 tablas SQL, monorepo, Docker y Git (`DOC-PRESTAYA-02`). | `1.1.0-RC` / 27-11-2026 | Histórico preservado |
| [`development/prompt_maestro_operativo_para_asistentes_ia_prestaya_old.md`](./development/prompt_maestro_operativo_para_asistentes_ia_prestaya_old.md) | `prompt_maestro_operativo_para_asistentes_ia_prestaya.md` | Protocolo operativo y reglas de gobernanza para asistentes de IA. | Sin versión / Sin fecha | Histórico preservado |
| [`development/CONTROL_DE_AVANCE_old.md`](./development/CONTROL_DE_AVANCE_old.md) | `CONTROL_DE_AVANCE.md` | Checklist de avance del scaffolding en rama `feat/backend-scaffold`. | `2026-11-27` (con edición local `[x]`) | Histórico preservado |
| [`development/GUIA_EXPLICATIVA_SCAFFOLDING_old.md`](./development/GUIA_EXPLICATIVA_SCAFFOLDING_old.md) | `GUIA_EXPLICATIVA_SCAFFOLDING.md` | Guía temporal pedagógica para transcribir `packages/shared` y `apps/backend`. | Sin versión / Sin fecha | Histórico preservado |
| [`development/GUIA_MODULO_CORE_Y_AUDITORIA_old.md`](./development/GUIA_MODULO_CORE_Y_AUDITORIA_old.md) | `GUIA_MODULO_CORE_Y_AUDITORIA.md` | Guía temporal no integrada (*untracked*) para Módulo 1 (`PrismaService`, `Health`, `AuditService`, `seed.ts`). | Sin versión / Sin fecha | Histórico preservado |

> [!NOTE]
> Los documentos externos citados dentro de `DOC-PRESTAYA-01` (`Propuesta_PrestaYa_v1.1.docx`, `Documento_ERS_Arquitectura_Plataforma_Prestamos_Multiplataforma.docx` y `SRS_Plataforma_Prestamos_Multiplataforma_Colombia.docx`) **no existen dentro del repositorio Git**; su contenido relevante fue consolidado en `DOC-PRESTAYA-01`.
