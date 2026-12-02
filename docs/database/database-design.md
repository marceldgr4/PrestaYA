# Diseño de Base de Datos y Consistencia Financiera (PostgreSQL) — PrestaYA

> **Código:** `DOC-PRESTAYA-DB-01`  
> **Versión:** `2.0.0` (Auditoría de `schema.prisma` + Modelo Único ACID en PostgreSQL)  
> **Fecha:** 2026-12-01  
> **Documento Histórico Relacionado:** [`arquitectura_diagramas_y_gu_a_de_desarrollo_prestaya_old.md`](../architecture/arquitectura_diagramas_y_gu_a_de_desarrollo_prestaya_old.md) (§3)

---

## 1. Auditoría del Esquema Actual (`apps/backend/prisma/schema.prisma`)

### 1.1 Qué Existe Realmente Hoy
El archivo [`apps/backend/prisma/schema.prisma`](../../apps/backend/prisma/schema.prisma) (137 líneas) define únicamente **4 modelos de Fase 1** y **4 enums**:
- **Modelos:** `User` (`users`), `UserProfile` (`user_profiles`), `RatePolicy` (`rate_policies`), `AuditLog` (`audit_logs`).
- **Enums:** `UserRole`, `AccountStatus`, `DocumentType`, `PaymentFrequency`.
- **Estado de migraciones:** No existe carpeta `apps/backend/prisma/migrations/` ni archivo `prisma/seed.ts`. Ninguna tabla ha sido migrada aún de forma versionada.

### 1.2 Hallazgos y Brechas Detectadas en `schema.prisma`
1. **Faltan entidades del modelo completo:** `user_sessions`, `payout_destinations`, `consents`, `documents`, `loan_quotes`, `loan_applications`, `application_events`, `loan_contracts`, `loans`, `disbursements`, `installments`, `payment_submissions`, `payments`, `payment_allocations`, `outbox_events`, `notifications`, `support_cases`.
2. **Falta de restricciones SQL `CHECK`:** Prisma no genera cláusulas `CHECK` desde `schema.prisma`. Reglas críticas como `CHECK (effective_annual_rate <= legal_usury_cap_ea)` o `CHECK (principal > 0)` deben agregarse explícitamente en los archivos SQL de migración (`prisma migrate dev --create-only`).
3. **Inconsistencia en Enums entre Prisma, `packages/shared` y `DOC-PRESTAYA-01`:**
   - [`packages/shared/src/enums/index.ts`](../../packages/shared/src/enums/index.ts) define `LoanStatus.PENDING_DISBURSEMENT` y omite `REQUIERE_INFORMACION`, `LISTA_PARA_DESEMBOLSO`, `DESEMBOLSADA` y `ACLARACION_SOLICITADA`, contradiciendo `RN-06` y las máquinas de estado aprobadas.
   - `schema.prisma` debe homologarse con el diccionario oficial antes de ejecutar la primera migración.
4. **Índices faltantes en Fase 1:** `rate_policies` requiere índice compuesto `(frequency, is_enabled_for_production, effective_from, effective_to)` para consultas de tarifa vigente, y `audit_logs` requiere índices por `(correlation_id)` y `(actor_id, occurred_at DESC)`.
5. **Inconsistencia en guía temporal (`GUIA_MODULO_CORE_Y_AUDITORIA_old.md`):** El `seed.ts` propuesto en dicha guía contiene `isEnabledForProduction: true` con `28.50% E.A.` frente al tope `28,34% E.A.` citado en `DOC-PRESTAYA-01`, y un hash de ejemplo ficticio en `passwordHash`.

---

## 2. Estrategia de Base de Datos Única Centralizada

Al descartar la arquitectura de microservicios en favor de un **Monolito Modular (`apps/backend`)**, se utiliza **una única base de datos PostgreSQL 16+** administrada mediante **Prisma ORM**.

### 2.1 Ventajas Financieras Clave
1. **Integridad Referencial Total (`FOREIGN KEY`):** Todas las relaciones entre `users`, `loan_applications`, `loan_contracts`, `loans`, `disbursements`, `installments`, `payment_submissions`, `payments` y `payment_allocations` están protegidas por el motor relacional sin referencias huérfanas.
2. **Transacciones ACID Locales:**
   - **Desembolso efectivo (`RF-013`):** Actualizar `loan_applications` + insertar `disbursements` + crear `loans` + generar `installments` + insertar `audit_logs` + insertar `outbox_events` en un solo `COMMIT`.
   - **Conciliación de pago (`RF-016`):** Bloquear `loans` (`SELECT ... FOR UPDATE`) + validar `payment_submissions` + insertar `payments` (`idempotency_key UNIQUE`) + insertar `payment_allocations` + actualizar `installments` + recalcular `loans.outstanding_*` + insertar `audit_logs` + insertar `outbox_events` en un solo `COMMIT`.
3. **Cero duplicación de datos y cero complejidad operativa:** Una sola instancia PostgreSQL en Docker Compose (local) y un único servicio administrado en nube.
4. **Aislamiento lógico por módulo en código:** Aunque las tablas conviven en la misma base PostgreSQL, cada módulo de `apps/backend` encapsula sus consultas en sus propios repositorios/servicios sin mezclar SQL directo en controladores.

---

## 3. Modelo Entidad-Relación Completo y Reglas de Integridad

### 3.1 Tipos de Datos Financieros y Temporales Obligatorios
- **Dinero (`COP`):** `NUMERIC(18,2)` (`@db.Decimal(18, 2)` en Prisma). Prohibido `FLOAT` / `REAL` / `DOUBLE PRECISION`.
- **Tasas de interés:** `NUMERIC(10,6)` (`@db.Decimal(10, 6)`).
- **Fechas con hora:** `TIMESTAMPTZ` almacenado en `UTC` (`TZ=UTC` en Postgres, ya configurado en `docker-compose.yaml`) y proyectado en `America/Bogota` en capa de presentación/reportes.
- **Fechas de calendario (vencimientos de cuotas):** `DATE`.
- **Identificadores:** `UUID` (`@db.Uuid`).

### 3.2 Diccionario de Tablas, Restricciones, Concurrencia e Índices

| Tabla | Clave Primaria y Relaciones | Restricciones `CHECK` / `UNIQUE` (vía migración SQL) | Concurrencia e Índices Clave |
| :--- | :--- | :--- | :--- |
| **`users`** | `id UUID PK` | `UNIQUE(email)`, `UNIQUE(phone)`, `CHECK (role IN ('USUARIO', 'ADMINISTRADOR'))` | `idx_users_role_status(role, account_status)` |
| **`user_sessions`** | `id UUID PK`, `user_id FK` | `UNIQUE(refresh_token_hash)` | `idx_user_sessions_user(user_id, revoked_at)` |
| **`user_profiles`** | `id UUID PK`, `user_id UNIQUE FK` | `UNIQUE(document_number_hash)` | `idx_user_profiles_doc_hash(document_number_hash)` |
| **`payout_destinations`** | `id UUID PK`, `user_id FK` | Índice único parcial: máximo 1 destino activo principal por usuario (`WHERE is_active = true`) | `idx_payout_user_active(user_id, is_active)` |
| **`consents`** | `id UUID PK`, `user_id FK` | `UNIQUE(user_id, consent_type, policy_version)` | `idx_consents_user_type(user_id, consent_type)` |
| **`documents`** | `id UUID PK`, `user_id FK`, `reviewed_by FK` | `UNIQUE(object_key)`, `CHECK (file_size_bytes > 0)` | `idx_documents_user_cat(user_id, category, review_status)` |
| **`rate_policies`** | `id UUID PK`, `approved_by FK` | `CHECK (effective_annual_rate <= legal_usury_cap_ea)`, `CHECK (nominal_period_rate >= 0)` | `idx_rate_policies_active(frequency, is_enabled_for_production, effective_from, effective_to)` |
| **`loan_quotes`** | `id UUID PK`, `user_id FK`, `rate_policy_id FK` | `CHECK (principal > 0)`, `CHECK (term_count > 0)`, `CHECK (total_payable >= principal)` | `idx_loan_quotes_user_exp(user_id, expires_at DESC)` |
| **`loan_applications`** | `id UUID PK`, `user_id FK`, `quote_id UNIQUE FK`, `payout_destination_id FK`, `decided_by FK` | `UNIQUE(radicado_code)`, `UNIQUE(idempotency_key)` | Optimistic Lock (`version`); `idx_loan_apps_status_sub(status, submitted_at DESC)` |
| **`application_events`** | `id UUID PK`, `application_id FK`, `actor_id FK` | **Append-only** (sin `UPDATE`/`DELETE`) | `idx_app_events_app(application_id, occurred_at ASC)` |
| **`loan_contracts`** | `id UUID PK`, `application_id UNIQUE FK`, `document_id FK` | `UNIQUE(contract_number)` | `idx_contracts_app(application_id)` |
| **`loans`** | `id UUID PK`, `application_id UNIQUE FK`, `user_id FK`, `rate_policy_id FK` | `UNIQUE(loan_code)`, `CHECK (outstanding_principal >= 0)`, `CHECK (outstanding_interest >= 0)` | **Pesimista (`SELECT ... FOR UPDATE`)** en conciliación + Optimistic (`version`); `idx_loans_user_status(user_id, status)`, `idx_loans_portfolio(portfolio_status)` |
| **`disbursements`** | `id UUID PK`, `loan_id UNIQUE FK`, `payout_destination_id FK`, `proof_document_id FK`, `confirmed_by FK` | `UNIQUE(idempotency_key)`, `CHECK (amount > 0)` | **Append-only**; `idx_disbursements_confirmed_at(confirmed_at DESC)` |
| **`installments`** | `id UUID PK`, `loan_id FK` | `UNIQUE(loan_id, sequence_number)`, `CHECK (amount_paid <= total_due + mora_due)` | Bloqueada junto al `loan` padre; `idx_installments_due_status(due_date, status)` |
| **`payment_submissions`** | `id UUID PK`, `loan_id FK`, `installment_id FK?`, `user_id FK`, `proof_document_id FK`, `reviewed_by FK` | `CHECK (declared_amount > 0)` | Validación atómica `status = 'EN_REVISION'`; `idx_pay_sub_status(status, submitted_at ASC)` |
| **`payments`** | `id UUID PK`, `submission_id UNIQUE FK`, `loan_id FK`, `confirmed_by FK` | `UNIQUE(idempotency_key)`, `UNIQUE(receipt_number)`, `CHECK (confirmed_amount > 0)` | **Append-only**; `idx_payments_loan_date(loan_id, effective_payment_date DESC)` |
| **`payment_allocations`** | `id UUID PK`, `payment_id FK`, `installment_id FK` | `CHECK (total_applied > 0)` | **Append-only** |
| **`outbox_events`** | `id UUID PK` | `CHECK (retry_count >= 0)` | `SELECT ... FOR UPDATE SKIP LOCKED`; `idx_outbox_pending` parcial (`WHERE status = 'PENDING'`) |
| **`notifications`** | `id UUID PK`, `user_id FK` | `UNIQUE(dedupe_key)` | `idx_notifications_user_read(user_id, read_at, sent_at DESC)` |
| **`audit_logs`** | `id UUID PK`, `actor_id FK?` | Sin `UPDATE`/`DELETE` vía privilegios PostgreSQL | **Append-only**; `idx_audit_logs_entity_time(entity_type, entity_id, occurred_at DESC)`, `idx_audit_corr(correlation_id)` |
| **`support_cases`** | `id UUID PK`, `user_id FK`, `loan_id FK?`, `assigned_to FK?` | `UNIQUE(ticket_code)` | `idx_support_cases_status(status, sla_due_at ASC)` |

---

## 4. Seguridad, Auditoría y Migraciones

1. **Cifrado de PII:** `document_number_encrypted` y `account_identifier_encrypted` cifrados en aplicación con **AES-256-GCM** (`PII_ENCRYPTION_KEY`); búsqueda exacta mediante `HMAC-SHA256` (`PII_HASH_PEPPER`).
2. **Inmutabilidad de Bitácora (`audit_logs`):** La aplicación nunca expone endpoints de actualización o borrado; adicionalmente, las migraciones SQL deben restringir `UPDATE` y `DELETE` sobre `audit_logs` y tablas contables (*append-only*).
3. **Migraciones Seguras con Prisma:**
   - Desarrollo: `prisma migrate dev` (genera SQL versionado en `apps/backend/prisma/migrations/`).
   - Staging/Producción: exclusivamente `prisma migrate deploy` antes del arranque de la nueva versión (nunca `db push` ni `migrate reset`).
   - Para restricciones `CHECK` e índices parciales no soportados nativamente en el DSL de Prisma, usar `prisma migrate dev --create-only` y añadir el SQL explícito antes de aplicar.
4. **Respaldo y Recuperación (`RNF-04`):** Backups diarios cifrados + archivado continuo WAL (PITR) en producción para cumplir `RPO <= 15 min` y `RTO <= 4 h`.

---

## 5. Pendiente de Confirmación Previa a Primera Migración

- **Homologación de Enums:** Confirmar nomenclatura definitiva de los enums faltantes entre `packages/shared/src/enums/index.ts` y `schema.prisma` siguiendo `DOC-PRESTAYA-01` / `RN-06` (eliminando `LoanStatus.PENDING_DISBURSEMENT` e incorporando `REQUIERE_INFORMACION`, `LISTA_PARA_DESEMBOLSO`, `DESEMBOLSADA` y `ACLARACION_SOLICITADA`).
- **Política de retención ARCO (Ley 1581/2012):** Definir con asesor legal qué datos personales se anonimizan tras finalizar la relación contractual frente al deber de conservación contable.
