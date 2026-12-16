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
