# Especificación de Requerimientos y Auditoría Documental — PrestaYA

> **Código:** `DOC-PRESTAYA-REQ-01`  
> **Versión:** `2.0.0` (Consolidado tras auditoría y ratificación de arquitectura)  
> **Fecha:** 2026-12-01  
> **Fuente Histórica Principal:** [`documentaci_n_t_cnica_y_especificaci_n_de_requisitos_prestaya_old.md`](./documentaci_n_t_cnica_y_especificaci_n_de_requisitos_prestaya_old.md) (`DOC-PRESTAYA-01`, `1.1.0-RC`, 27/11/2026)  
> **Jurisdicción y Moneda:** República de Colombia | Pesos Colombianos (`COP`) | Zona horaria `America/Bogota` (`UTC-5`)
    
---

## 1. Resultado de la Auditoría Documental

### 1.1 Jerarquía y Fuente Principal de Requerimientos

Tras auditar los 6 documentos Markdown existentes en `docs/`, se confirma como **fuente principal de requerimientos funcionales y no funcionales** al documento `DOC-PRESTAYA-01` (`documentaci_n_t_cnica_y_especificaci_n_de_requisitos_prestaya_old.md`), dado que consolida las tres fuentes originales externas (`Propuesta_PrestaYa_v1.1.docx`, `Documento_ERS...docx` y `SRS...docx`, archivos `.docx` que no reposan en este repositorio Git).

### 1.2 Contradicciones e Inconsistencias Detectadas en Documentos y Código

| ID | Elemento | Origen A | Origen B | Resolución Aplicada |
| :--- | :--- | :--- | :--- | :--- |
| **AUD-01** | **Estilo arquitectónico y organización de repositorio** | `DOC-PRESTAYA-01` y `DOC-PRESTAYA-02` definen Monolito Modular + Workers en Monorepo. | Se evaluó transición a microservicios y repositorios separados. | **Aprobado por el responsable:** Se mantiene el **Monorepo (`PrestaYA`)** y la arquitectura **Monolito Modular + Workers** sin microservicios para evitar complejidad innecesaria. |
| **AUD-02** | **Idioma y granularidad de Enums de Estado** | `DOC-PRESTAYA-01` y `DOC-PRESTAYA-02` usan estados granulares en español (`BORRADOR`, `EN_REVISION`, `REQUIERE_INFORMACION`, `APROBADA`, `LISTA_PARA_DESEMBOLSO`, `DESEMBOLSADA`, `ACLARACION_SOLICITADA`). | `packages/shared/src/enums/index.ts` y `GUIA_EXPLICATIVA_SCAFFOLDING_old.md` usan inglés reducido (`DRAFT`, `SUBMITTED`, `UNDER_REVIEW`, `APPROVED`, `REJECTED`, `CANCELLED`) y añaden `LoanStatus.PENDING_DISBURSEMENT`. | **Prevalece `DOC-PRESTAYA-01`/`RN-06`:** Un préstamo NO existe antes del desembolso (`PENDING_DISBURSEMENT` contradice `RN-06`). Debe restaurarse la máquina de estados completa en `@prestaya/shared` y `schema.prisma`. |
| **AUD-03** | **Tope de usura y tasa seed en guías** | `DOC-PRESTAYA-01` fija referencia de usura Superfinanciera en `28,34% E.A.` (nov/2026) y prohíbe activar tasas de ejemplo en producción sin validación legal. | `GUIA_MODULO_CORE_Y_AUDITORIA_old.md` (`seed.ts`) inserta `effectiveAnnualRate: 0.2850` (`28.50%`), `legalUsuryCapEa: 0.3150` (`31.50%`) e `isEnabledForProduction: true`. | **Prevalece `DOC-PRESTAYA-01` (`RN-04`, `RN-P01`):** En datos semilla iniciales `isEnabledForProduction` debe ser `false` por defecto hasta contar con validación legal/comercial escrita. |
| **AUD-04** | **Variable de entorno CORS** | `.env.example` define `CORS_ORIGINS`. | `GUIA_MODULO_CORE_Y_AUDITORIA_old.md` usa `CORS_ALLOWED_ORIGINS` y `apps/backend/src/main.ts` usa `CORS_ALLOWED_ORIGIN` (singular). | **Unificar en `CORS_ORIGINS`** (estándar ya presente en `.env.example`). |
| **AUD-05** | **Versión de Node.js en `.nvmrc` vs. Docker** | `.nvmrc` y `DOC-PRESTAYA-02` indican `26`. | `package.json` exige `>=22.12.0` y `backend.Dockerfile` usa `NODE_VERSION=22-alpine`. | **Prevalece Node 22 LTS** (`22-alpine` / `.nvmrc = 22`). |
| **AUD-06** | **Estado de avance en `CONTROL_DE_AVANCE`** | La tabla superior marca `apps/backend`, `Prisma ORM` y `Pruebas` como `Pendiente` y `shared` `En progreso`. | La lista de chequeo inferior tiene todos los ítems marcados `[x]` y `pnpm build`/`typecheck` compilan. | Actualizar registro reflejando el estado real: scaffolding base compilado, pendiente corregir bugs menores e implementar módulos de dominio y migraciones. |
| **AUD-07** | **Stack Web y Móvil (`CONF-01`)** | `DOC-PRESTAYA-01` (`CONF-01`) dejaba abierto "React (Vite) o Next.js + TypeScript" y recomendaba React Native + Expo. | `.env.example` ya incluye puerto `5173` (Vite). | **Aprobado por el responsable:** **React + Vite + TypeScript** en `apps/web` y **React Native + Expo + TypeScript** en `apps/mobile`, ambos dentro del monorepo y consumiendo `apps/backend`. |

---

## 2. Alcance Funcional Aprobado (Resumen Consolidado)

PrestaYA digitaliza el ciclo de vida completo de préstamos personales en Colombia bajo una **única fuente de verdad en `apps/backend`**, consumida de forma sincronizada por aplicaciones independientes dentro del monorepo:
- **Aplicación Web (`apps/web`):** Portal del Prestatario (`USUARIO`) + Panel Administrativo (`ADMINISTRADOR`).
- **Aplicación Móvil (`apps/mobile` — Android e iOS):** Exclusivamente flujo del Prestatario (`USUARIO`).
- **Backend Compartido (`apps/backend`):** Reglas financieras, autenticación, validaciones, persistencia ACID en PostgreSQL, auditoría y notificaciones.

### 2.1 Roles del Sistema
1. **`USUARIO` (Prestatario):** Registro, KYC, carga de documentos, consentimientos, simulador, radicación de solicitudes, aceptación de oferta/contrato, consulta de préstamos/cuotas, reporte de comprobantes de pago, notificaciones y PQR.
2. **`ADMINISTRADOR`:** Gestión con MFA obligatorio. Revisión integral de expedientes, aprobación/rechazo/solicitud de información, registro de desembolsos externos, conciliación atómica de pagos, administración de usuarios, configuración versionada de tasas, KPIs, exportación controlada y consulta de auditoría.
3. **`SISTEMA` (Actor Automatizado):** Jobs y workers en `apps/backend` (Outbox, actualización diaria de mora/cartera en `America/Bogota`, recordatorios bajo Ley 2300/2023). **Prohibido aprobar créditos, desembolsar o confirmar pagos automáticamente.**

### 2.2 Exclusiones Explícitas del MVP (No Inventar ni Implementar sin Cambio de Alcance)
1. Aprobación automática por scoring algorítmico sin intervención humana.
2. Dispersión automática de dinero vía APIs bancarias, PSE, ACH, Nequi o Daviplata (las transferencias son externas y manuales).
3. Conciliación bancaria automática vía webhooks o lectura de extractos.
4. Reporte automático a centrales de riesgo (Datacrédito / TransUnion).
5. Firma electrónica certificada por ECD abierta (se usa aceptación verificable con hash SHA-256, IP, timestamp y OTP/credenciales, sujeta a validación jurídica).
6. Cobro jurídico automatizado, cesión de cartera o modelo marketplace multiprestamista.
7. Módulo administrativo dentro de la aplicación móvil.

---

## 3. Catálogo de Requerimientos Funcionales (`RF-001` a `RF-025`)

> Los detalles completos de flujo principal y criterios de aceptación de cada requisito se preservan íntegros en [`documentaci_n_t_cnica_y_especificaci_n_de_requisitos_prestaya_old.md`](./documentaci_n_t_cnica_y_especificaci_n_de_requisitos_prestaya_old.md) (§8).

| Módulo / Dominio | ID | Requisito Funcional | Actores | Plataformas |
| :--- | :--- | :--- | :--- | :--- |
| **Identidad & KYC** | `RF-001` | Registro, verificación OTP, login JWT rotativo, MFA admin y recuperación | `USUARIO`, `ADMINISTRADOR` | Web, Móvil |
| | `RF-002` | Gestión de perfil KYC básico (documento cifrado + hash único, dirección) | `USUARIO`, `ADMINISTRADOR` | Web, Móvil |
| | `RF-003` | Carga privada de documentos (`ID_FRONT`, `ID_BACK`, `UTILITY_BILL`), validación MIME/*magic bytes*, antivirus y URLs prefirmadas | `USUARIO`, `ADMINISTRADOR`, `SISTEMA` | Web, Móvil |
| | `RF-004` | Gestión de cuenta o llave destino de desembolso (Banco, Bre-B, Nequi, Daviplata) | `USUARIO` | Web, Móvil |
| | `RF-005` | Registro granular de consentimientos legales versionados (Ley 1581/2012) | `USUARIO` | Web, Móvil |
| **Tasas & Solicitudes** | `RF-006` | Simulador financiero con aritmética decimal exacta y `LegalRatePolicy` | `USUARIO`, `ADMINISTRADOR` | Web, Móvil |
| | `RF-007` | Administración versionada de tarifas, plazos, montos y topes de usura | `ADMINISTRADOR` | Web Admin |
| | `RF-008` | Creación y radicación idempotente de solicitud con snapshot de cotización | `USUARIO` | Web, Móvil |
| | `RF-009` | Supervisión obligatoria al 100% y alerta prioritaria si monto `> COP $500.000` | `SISTEMA`, `ADMINISTRADOR` | Web Admin |
| **Evaluación & Desembolso** | `RF-010` | Bandeja administrativa paginada y vista integral de expediente con notas internas | `ADMINISTRADOR` | Web Admin |
| | `RF-011` | Decisión administrativa (`APROBADA`, `RECHAZADA`, `REQUIERE_INFORMACION`) con motivo obligatorio | `ADMINISTRADOR` | Web Admin |
| | `RF-012` | Generación de oferta/contrato PDF (`SHA-256`) y aceptación electrónica verificable | `SISTEMA`, `USUARIO` | Web, Móvil |
| | `RF-013` | Registro idempotente de desembolso efectivo + activación atómica de préstamo y cuotas | `ADMINISTRADOR` | Web Admin |
| **Cartera & Pagos** | `RF-014` | Consulta de préstamos activos, saldo insoluto, mora y calendario de cuotas | `USUARIO`, `ADMINISTRADOR` | Web, Móvil |
| | `RF-015` | Reporte de pago con comprobante por el prestatario (`EN_REVISION`, sin alterar saldo) | `USUARIO` | Web, Móvil |
| | `RF-016` | Conciliación administrativa atómica (`SELECT FOR UPDATE` + `Idempotency-Key` + prelación) | `ADMINISTRADOR` | Web Admin |
| | `RF-017` | Cálculo diario programado de mora y estados de cartera (`00:05 America/Bogota`) | `SISTEMA`, `ADMINISTRADOR` | Backend Worker |
| **Notificaciones, Analítica & Soporte** | `RF-018` | Bandeja in-app y notificaciones multicanal vía *Transactional Outbox* | `SISTEMA`, `USUARIO`, `ADMINISTRADOR` | Web, Móvil |
| | `RF-019` | Recordatorios programados con control estricto horario/frecuencia Ley 2300/2023 | `SISTEMA`, `ADMINISTRADOR` | Backend Worker |
| | `RF-020` | Búsqueda global indexada y paginación *server-side* | `ADMINISTRADOR` | Web Admin |
| | `RF-021` | Dashboard ejecutivo e indicadores operativos (KPIs consistentes con ledger) | `ADMINISTRADOR` | Web Admin |
| | `RF-022` | Bitácora inmutable de auditoría (*append-only*) y timeline de usuario | `SISTEMA`, `ADMINISTRADOR`, `USUARIO` | Web, Móvil |
| | `RF-023` | Exportación controlada de reportes (`CSV`, `XLSX`, `PDF`) con auditoría de descarga | `ADMINISTRADOR` | Web Admin |
| | `RF-024` | Gestión de usuarios (estados de acceso `ACTIVO`/`BLOQUEADO`, revocación de refresh tokens) | `ADMINISTRADOR` | Web Admin |
| | `RF-025` | Canal de atención, PQR, Hábeas Data y disputas de pago con SLA | `USUARIO`, `ADMINISTRADOR` | Web, Móvil |

---

## 4. Requerimientos No Funcionales (`RNF-01` a `RNF-14`)

| ID | Categoría | Métrica / Criterio Verificable |
| :--- | :--- | :--- |
| `RNF-01` | Rendimiento | `P95 <= 500 ms` consultas paginadas; `<= 1.0 s` simulador; `<= 1.5 - 2.0 s` transacciones críticas. |
| `RNF-02` | Concurrencia | Línea base de carga: `500` usuarios concurrentes y `100 RPS` en lectura sin *deadlocks*. |
| `RNF-03` | Disponibilidad | `>= 99.5%` mensual en MVP, escalable a `99.9%`. |
| `RNF-04` | Respaldo y Recuperación | `RPO <= 15 min` (PITR PostgreSQL) y `RTO <= 4 h`, backups cifrados y pruebas de restauración. |
| `RNF-05` | Seguridad | OWASP ASVS / API Top 10: TLS 1.2+, AES-256-GCM en PII, Argon2id/bcrypt, MFA admin, anti-IDOR, rate limiting. |
| `RNF-06` | Privacidad (Ley 1581/2012) | Minimización de datos, consentimiento granular versionado, enmascaramiento en logs/listas y derechos ARCO. |
| `RNF-07` | Integridad Financiera | ACID en PostgreSQL, `NUMERIC(18,2)`, `Idempotency-Key` única, registros *append-only* y reversos auditados. |
| `RNF-08` | Escalabilidad | API backend *stateless* escalable horizontalmente; colas Redis/BullMQ para procesos asíncronos. |
| `RNF-09` | Compatibilidad | Web responsiva `360px` a `1920px+`; Android API 24+ e iOS 15+. |
| `RNF-10` | Accesibilidad | Objetivo WCAG 2.2 Nivel AA en Web y soporte de lectores de pantalla en Móvil. |
| `RNF-11` | Mantenibilidad | `TypeScript` estricto, SOLID, OpenAPI actualizado, linters y `>= 80-85%` cobertura unitaria en motor financiero. |
| `RNF-12` | Trazabilidad | Reconstrucción completa de cada operación con `correlation_id` y eventos auditados. |
| `RNF-13` | Observabilidad | Logs JSON estructurados sin PII/secretos, métricas de latencia/errores/colas y alertas. |
| `RNF-14` | Resiliencia | Timeouts, backoff exponencial solo en idempotentes, circuit breakers y Dead-Letter Queues (DLQ). |

---

## 5. Reglas de Negocio (`RN`) y Validaciones Pendientes

### 5.1 Reglas Confirmadas (`RN-01` a `RN-10`)
- **`RN-01` Supervisión Humana:** 100% de solicitudes y desembolsos requieren intervención humana de `ADMINISTRADOR`.
- **`RN-02` Umbral COP $500.000:** Solicitudes `> COP $500.000` muestran alerta de supervisión prioritaria; montos menores tampoco se autoaprueban.
- **`RN-03` Validez de Cotización:** Simulación es informativa y temporal; solo vincula al aprobarse y aceptarse el contrato.
- **`RN-04` Legalidad de Tasas:** Bloqueo técnico contra tope de usura vigente certificado por Superfinanciera (referencia nov/2026 en `DOC-PRESTAYA-01`: `28,34% E.A.`).
- **`RN-05` No Anatocismo:** Prohibido cobrar interés sobre interés salvo excepción legal expresa; separación contable estricta.
- **`RN-06` Activación de Préstamo:** El préstamo y su calendario nacen **únicamente** tras: (1) Aprobación admin, (2) Aceptación contractual electrónica del usuario y (3) Confirmación de desembolso efectivo.
- **`RN-07` Conciliación de Pagos:** Reportar comprobante deja pago en revisión sin reducir saldo; solo la conciliación admin aplica abonos.
- **`RN-08` Máquinas de Estado:** Toda transición valida precondiciones en dominio y registra evento auditable.
- **`RN-09` Precisión Monetaria:** `COP` en `NUMERIC(18,2)` y `Decimal.js` en backend; prohibido `float`/`double`.
- **`RN-10` Confidencialidad:** Documentos y cuentas destino privados; acceso admin vía URL prefirmada auditada.

### 5.2 Reglas de Negocio y Legales Pendientes de Definición del Propietario
- **`RN-P01`:** Confirmar rechazo o ajuste jurídico de tasas ilustrativas (`10% semanal`, `15% quincenal`, `20% mensual`) y definir `E.A.` oficial de lanzamiento.
- **`RN-P02`:** Confirmar sistema de amortización por defecto (francés cuota fija vs. abono fijo a capital vs. pago único) y regla exacta de redondeo a pesos `COP`.
- **`RN-P03`:** Confirmar orden de prelación de pagos parciales/anticipados (gastos -> mora -> interés -> capital) y efecto sobre plazo/cuota.
- **`RN-P04`:** Definir días de gracia exactos y fórmula de mora aplicable.
- **Textos legales oficiales:** Entregar Política de Tratamiento de Datos (Ley 1581/2012), Términos y Condiciones, Contrato/Pagaré electrónico y política Ley 2300/2023 revisados por abogado.
