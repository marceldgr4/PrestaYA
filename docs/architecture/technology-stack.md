# Stack Tecnológico y Evaluación Móvil (React Native vs. Flutter) — PrestaYA

> **Código:** `DOC-PRESTAYA-TECH-01`  
> **Versión:** `2.0.0` (Stack aprobado por el responsable del proyecto)  
> **Fecha:** 2026-12-01  
> **Contexto:** Monorepo `PrestaYA` (`pnpm workspaces`); equipo inicial de 1 desarrollador Full Stack; arquitectura Monolito Modular sin microservicios; arranque local/capas gratuitas con portabilidad a nube administrada.

---

## 1. Resumen Ejecutivo del Stack Tecnológico Aprobado

| Capa / Workspace | Tecnología Elegida | Estado | Alternativa Evaluada |
| :--- | :--- | :---: | :--- |
| **Web (`apps/web`)** | **React 18+ + TypeScript + Vite** + TanStack Query + Zustand + React Router + Zod + Tailwind CSS | **Aprobado** | Next.js (App Router) |
| **Móvil (`apps/mobile`)** | **React Native + Expo (TypeScript)** + TanStack Query + Expo Router / React Navigation + `expo-secure-store` + Zod | **Aprobado** | Flutter (Dart) |
| **Backend (`apps/backend`)** | **NestJS 10+ + TypeScript (`strict`)** + Prisma 6 + `Decimal.js` + BullMQ + OpenAPI/Swagger | **Aprobado (Scaffold existente)** | Node.js + Express puro / Microservicios |
| **Contratos (`packages/shared`)** | **TypeScript + Zod** (enums de dominio, tipos de respuesta API y validaciones de formato compartidas) | **Aprobado (Scaffold existente)** | Generación duplicada manual |
| **Base de Datos Principal** | **PostgreSQL 16+** (única instancia relacional ACID, `NUMERIC(18,2)`, `TIMESTAMPTZ`, `SELECT FOR UPDATE`) | **Aprobado** | Bases separadas / NoSQL |
| **Colas y Rate Limit** | **Redis 7+** (`maxmemory-policy noeviction` para BullMQ) | **Aprobado (Configurado en Docker)** | RabbitMQ / SQS |
| **Object Storage** | **S3 Compatible** (MinIO local -> Cloudflare R2 / AWS S3) | **Aprobado (Configurado en Docker)** | Almacenamiento local en disco |
| **CI/CD e Infraestructura** | **Docker + Docker Compose + GitHub Actions** | **Aprobado (Docker listo; CI por crear)** | Kubernetes |

---

## 2. Evaluación Comparativa: React Native vs. Flutter para PrestaYA

El análisis evalúa objetivamente ambas tecnologías para `apps/mobile` (aplicación Android e iOS independiente para el prestatario `USUARIO`), considerando un único desarrollador Full Stack y los requerimientos funcionales de PrestaYA (`RF-001` a `RF-025`).

### 2.1 Matriz Comparativa por Criterio

| Criterio | React Native (con Expo + TypeScript) | Flutter (con Dart) | Ventaja para PrestaYA |
| :--- | :--- | :--- | :--- |
| **1. Experiencia de desarrollo (DX)** | Hot Reload / Fast Refresh inmediato; mismo lenguaje (`TypeScript`), mismos linters (`Prettier`/`ESLint`) y consumo directo de `@prestaya/shared` dentro del monorepo sin publicar paquetes externos. | Excelente Hot Reload con estado; sin embargo exige cambiar constantemente entre TypeScript (Backend/Web) y Dart (Móvil), duplicando DTOs, enums y validaciones. | **React Native** |
| **2. Rendimiento** | Arquitectura Nueva (JSI / Fabric / Hermes) elimina el cuello de botella del bridge clásico. Rendimiento fluido y suficiente para formularios KYC, tablas de cuotas, simulador y carga de comprobantes. | Compilación AOT nativa con motor propio (Impeller/Skia) a 60/120 fps constantes. Superior en animaciones personalizadas complejas o gráficos intensivos. | **Flutter** (en gráficos pesados), **Empate práctico** en flujos fintech CRUD |
| **3. Mantenimiento** | Un solo desarrollador mantiene Backend, Web, Móvil y contratos en TypeScript. Expo simplifica actualizaciones de SDK nativo Android/iOS. | Requiere mantener código Dart separado, toolchain Flutter SDK y sincronizar manualmente contratos de API con TypeScript. | **React Native** |
| **4. Ecosistema** | Amplio ecosistema JS/TS y Expo SDK oficial curado (`expo-secure-store`, `expo-camera`, `expo-notifications`, `expo-local-authentication`), evitando librerías comunitarias abandonadas. | Ecosistema `pub.dev` sólido y coherente mantenido por Google y comunidad, con menor fragmentación UI. | **Empate** (Expo iguala estabilidad en módulos core) |
| **5. Integración con APIs REST** | Importación directa de tipos y enums desde `@prestaya/shared` + mismo cliente `Axios/Fetch` + `TanStack Query` + `Zod` que en `apps/web`. | Excelente soporte (`Dio` + `freezed`), pero sin reutilización directa de `@prestaya/shared`. | **React Native** |
| **6. Compatibilidad Android e iOS** | Soporta Android (API 24+) e iOS (15+) cumpliendo `RNF-09`. Con **Expo EAS Build** compila binarios iOS en la nube y automatiza firma de tiendas. | Soporta Android e iOS con alta fidelidad visual entre plataformas. Requiere macOS/Xcode o CI macOS para compilar/firmar iOS. | **Ligera ventaja React Native** (EAS Build integrado) |
| **7. Acceso a cámara, archivos y notificaciones** | Soporte oficial con `expo-camera`, `expo-image-picker`, `expo-document-picker` (PDF/JPG/PNG), `expo-secure-store` (Keychain/Keystore) y `expo-notifications` (FCM/APNs). | Soporte maduro vía `image_picker`, `file_picker`, `flutter_secure_storage`, `firebase_messaging`. | **Empate técnico** |
| **8. Escalabilidad del proyecto** | Escalable por *features*; permite código nativo Swift/Kotlin mediante *Expo Modules* si algún requerimiento futuro lo exige. | Excelente escalabilidad arquitectónica (Clean Architecture / Riverpod / BLoC) en equipos móviles dedicados. | **Empate** |
| **9. Curva de aprendizaje** | Mínima para un desarrollador Full Stack que trabaja con React + TypeScript en `apps/web` y NestJS en `apps/backend`. | Media-alta inicial: requiere aprender Dart, árbol de widgets inmutable y ecosistema propio. | **React Native** |
| **10. Organización de componentes** | Comparte filosofía exacta con React Web (componentes funcionales, hooks personalizados, separación vista/lógica), aunque usa primitivos nativos (`View`, `Text`, `Pressable`). | Árbol de widgets muy estructurado con Material 3 / Cupertino de fábrica. | **Empate** (React Native alinea patrones con Web) |
| **11. Facilidad de contratación / incorporación** | Alta disponibilidad de perfiles React/TypeScript capaces de colaborar transversalmente en Web y Móvil. | Comunidad Flutter en crecimiento, pero más aislada del stack TypeScript/NestJS del resto del proyecto. | **React Native** |
| **12. Compatibilidad con arquitectura backend** | Máxima afinidad: consume `/api/v1` de NestJS compartiendo `@prestaya/shared`, autenticación JWT rotativa y formatos `COP` / `America/Bogota`. | Compatible vía HTTP/JSON REST, pero sin compartir código de tipos ni validadores con `packages/shared`. | **React Native** |

### 2.2 Decisión Tecnológica Móvil (Aprobada)

> **Decisión:** Adoptar **React Native + Expo + TypeScript (`strict`)** en `apps/mobile` dentro del monorepo `PrestaYA`.

**Fundamento técnico:**
1. **Máxima eficiencia para 1 desarrollador Full Stack:** Unifica lenguaje (`TypeScript`), validaciones de formato (`Zod`), gestión de caché HTTP (`TanStack Query`) y contratos (`@prestaya/shared`) entre Backend, Web y Móvil.
2. **Cobertura exacta de requerimientos:** Las necesidades móviles de PrestaYA (KYC, cámara/PDF, simulación vía API, consulta de cuotas, subida de comprobantes, `SecureStore` y push `FCM/APNs`) están resueltas de forma nativa y estable por el SDK oficial de Expo.
3. **Independencia operativa:** Aunque convive en el monorepo, `apps/mobile` tiene su propio `package.json`, sus propias pantallas exclusivas de prestatario y su propio pipeline de compilación móvil (`EAS Build`) sin acoplarse al código DOM de `apps/web`.

---

## 3. Justificación de Web, Backend y Base de Datos

### 3.1 Proyecto Web (`apps/web`): React + Vite + TypeScript
Se adopta **React 18+ + TypeScript + Vite + React Router + TanStack Query + Zustand + React Hook Form + Zod + Tailwind CSS** frente a Next.js porque:
- La plataforma Web es una aplicación autenticada (Portal Usuario `/app/*` + Panel Admin `/admin/*`) sin necesidad de SSR complejo ni BFF intermedio que duplique la capa de `apps/backend`.
- Compila a archivos estáticos ligeros desplegables gratuitamente en CDN (Cloudflare Pages / Vercel / Nginx).
- Coincide con la configuración ya existente en [`../../.env.example`](../../.env.example) (`CORS_ORIGINS=http://localhost:5173,http://localhost:8081`).

### 3.2 Proyecto Backend (`apps/backend`): NestJS + TypeScript (Monolito Modular)
Se confirma **NestJS 10+ + TypeScript + Prisma 6 + BullMQ** (ya iniciado en `apps/backend`):
- Estructura modular estricta (`Controller -> UseCase -> Domain -> Repository/Adapter`) sin necesidad de dividir el proyecto en microservicios.
- **Pendiente de instalar al retomar implementación:** `decimal.js` (exigido por `RN-09`), `eslint` + plugins TS (para reparar `pnpm lint`), `jest` + `ts-jest` + `supertest`, `@nestjs/swagger`, `@nestjs/jwt`, `@nestjs/bullmq` y `argon2` o `bcrypt`.

### 3.3 Base de Datos Principal: PostgreSQL 16+
Se ratifica **PostgreSQL 16+** como única base de datos transaccional:
- Garantiza **ACID**, bloqueos pesimistas (`SELECT ... FOR UPDATE`), restricciones `CHECK` y precisión decimal exacta `NUMERIC(18,2)` / `NUMERIC(10,6)`.
- Elimina por completo los problemas de consistencia eventual y transacciones distribuidas al no utilizar microservicios.
