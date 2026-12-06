# Diagramas del Sistema — PrestaYA

> **Código:** `DOC-PRESTAYA-DIAG-01`  
> **Versión:** `2.0.0` (Coherente con Monorepo + Monolito Modular sin microservicios)  
> **Fecha:** 2026-12-01  
> **Coherencia:** Todos los diagramas coinciden con [`architecture.md`](../architecture/architecture.md) y [`database-design.md`](../database/database-design.md).  
> **Documento Histórico Relacionado:** [`arquitectura_diagramas_y_gu_a_de_desarrollo_prestaya_old.md`](../architecture/arquitectura_diagramas_y_gu_a_de_desarrollo_prestaya_old.md)

---

## 1. Diagrama de Arquitectura General (Monorepo + Monolito Modular)

Muestra las tres aplicaciones independientes dentro del monorepo (`apps/web`, `apps/mobile`, `apps/backend`), el paquete compartido `@prestaya/shared`, la base única PostgreSQL y los servicios de soporte.

```mermaid
flowchart TB
    subgraph Clientes["Aplicaciones Cliente (Despliegue Independiente)"]
        WebUser["Web Portal Usuario\napps/web (React + Vite + TS)"]
        WebAdmin["Web Panel Admin\napps/web (React + Vite + TS + MFA)"]
        MobileApp["App Móvil Android / iOS\napps/mobile (React Native + Expo + TS)"]
    end

    Proxy["Reverse Proxy / HTTPS Edge\n(TLS 1.3 + Rate Limit)"]

    subgraph Backend["apps/backend (NestJS - Monolito Modular)"]
        API["API REST Central (/api/v1)\nMódulos de Dominio + ACID + OpenAPI"]
        Worker["Worker Asíncrono (BullMQ + Outbox)\nEmail | Push FCM/APNs | Mora 00:05 | Ley 2300"]
    end

    subgraph Persistencia["Infraestructura de Datos"]
        PG[("PostgreSQL 16+\nBase Única ACID (21 tablas)")]
        Redis[("Redis 7+\nColas BullMQ + Rate Limit")]
        S3[("Object Storage Privado\nMinIO local / R2 o S3 en nube")]
    end

    subgraph Externos["Proveedores Externos"]
        Email["Email Transaccional\n(Mailpit local / Resend / SES)"]
        Push["Push Notifications\n(Firebase FCM / Apple APNs)"]
    end

    WebUser -->|"HTTPS + JWT"| Proxy
    WebAdmin -->|"HTTPS + JWT + MFA"| Proxy
    MobileApp -->|"HTTPS + JWT"| Proxy
    Proxy --> API

    API -->|"Transacciones ACID + Outbox"| PG
    API -->|"Encola jobs / Rate Limit"| Redis
    API -->|"PutObject / Presigned URLs"| S3

    Worker -->|"Lee outbox_events + Actualiza mora"| PG
    Worker -->|"Procesa colas BullMQ"| Redis
    Worker -->|"Scan / Generación PDFs"| S3
    Worker -->|"Envía correos"| Email
    Worker -->|"Envía push"| Push
```

---

## 2. Arquitectura Interna del Monolito Modular (`apps/backend`) y Contratos

Muestra la separación por módulos de dominio dentro de `apps/backend` y cómo `packages/shared` alimenta contratos tipados a Backend, Web y Móvil dentro del monorepo.

```mermaid
flowchart TB
    Shared["packages/shared (@prestaya/shared)\nEnums de Estado | Contratos DTO | Esquemas Zod"]

    Shared -.->|"Tipos en tiempo de build"| WebClient["apps/web"]
    Shared -.->|"Tipos en tiempo de build"| MobClient["apps/mobile"]
    Shared -.->|"Tipos y Enums"| Controllers

    subgraph BackendApp["apps/backend (NestJS Modular)"]
        Controllers["Capa Presentation (/api/v1)\nControllers + DTOs + JwtGuard + RolesGuard + Idempotency"]

        subgraph Modules["Módulos de Dominio (Application -> Domain -> Repository)"]
            CoreAudit["core & audit\nHealth, Config, CorrelationId, AuditService"]
            AuthUsers["auth, users & consents\nJWT/MFA, KYC, Destinos, Ley 1581"]
            DocsMod["documents\nMIME/Magic Bytes, URLs Firmadas S3"]
            RatesApps["rates, applications & contracts\nDecimal.js, LegalRatePolicy, Oferta/PDF"]
            LoansPay["loans & payments\nDesembolsos, Cuotas, Conciliación FOR UPDATE"]
            NotifRep["notifications, reporting & support\nOutbox, Ley 2300, KPIs, PQR"]
        end
    end

    Controllers --> AuthUsers & DocsMod & RatesApps & LoansPay & NotifRep
    AuthUsers & DocsMod & RatesApps & LoansPay & NotifRep --> CoreAudit
    RatesApps --> AuthUsers & DocsMod
    LoansPay --> RatesApps & DocsMod
```

---

## 3. Sincronización entre Plataforma Web y App Móvil

Ilustra cómo una operación ejecutada en Móvil se refleja en Web y cómo una conciliación ejecutada en Web Admin se refleja en Móvil con consistencia exacta y sin WebSockets en el MVP.

```mermaid
sequenceDiagram
    autonumber
    actor User as Prestatario (apps/mobile)
    participant API as Backend API (apps/backend)
    participant DB as PostgreSQL (ACID)
    participant Worker as Worker BullMQ / Outbox
    participant Push as FCM / APNs
    actor Admin as Administrador (apps/web)

    Note over User,Admin: Escenario 1: Reporte desde Móvil reflejado en Web
    User->>API: POST /api/v1/loans/:id/payment-submissions (Idempotency-Key + Comprobante)
    API->>DB: TX: INSERT payment_submissions (EN_REVISION) + outbox_events + audit_logs
    API-->>User: 201 Created (Saldo NO cambia)
    Admin->>API: GET /api/v1/admin/payment-submissions (Refetch / Polling bandeja)
    API-->>Admin: Lista actualizada con el nuevo comprobante EN_REVISION

    Note over User,Admin: Escenario 2: Conciliación desde Web reflejada en Móvil
    Admin->>API: POST /api/v1/admin/payment-submissions/:id/confirm (Idempotency-Key)
    API->>DB: BEGIN TX + SELECT loan FOR UPDATE
    API->>DB: INSERT payments + payment_allocations + UPDATE installments & loan balance
    API->>DB: UPDATE submission = CONFIRMADO + INSERT audit_logs + outbox_events
    API->>DB: COMMIT
    API-->>Admin: 200 OK (Pago conciliado)

    Worker->>DB: Leer outbox_events (PAYMENT_CONFIRMED)
    Worker->>Push: Enviar Push Notification al dispositivo del usuario
    Push-->>User: Push: Pago confirmado y recibo disponible
    User->>API: GET /api/v1/loans/:id (Invalidación de caché TanStack Query)
    API-->>User: 200 OK (Saldo actualizado y recibo idéntico al de Web)
```

---

## 4. Flujo de Solicitud de Préstamo (`RF-006` a `RF-012`)

```mermaid
flowchart TD
    Start(["Inicio: Usuario Autenticado"]) --> PreCheck{"Perfil KYC, Docs,\nDestino y Consentimientos\ncompletos?"}
    PreCheck -- No --> Complete["Completar KYC / Subir Soportes / Aceptar Ley 1581"]
    Complete --> PreCheck
    PreCheck -- Si --> Sim["Simular Préstamo en Backend\n(Decimal.js + LegalRatePolicy)"]
    Sim --> RateOK{"Tasa <= Tope Legal?"}
    RateOK -- No --> BlockRate["Bloqueo automático de cotización"]
    RateOK -- Si --> Submit["Radicar Solicitud con Idempotency-Key\n(Estado: EN_REVISION)"]
    Submit --> Threshold{"Monto > COP $500.000?"}
    Threshold -- Si --> Priority["Marcar Alerta Prioritaria +\nMensaje Supervisión Admin"]
    Threshold -- No --> ReviewQueue["Cola de Revisión Administrativa"]
    Priority --> ReviewQueue
    ReviewQueue --> AdminDec{"Decisión de Administrador\n(con MFA y motivo)"}
    AdminDec -- "Solicitar Info" --> NeedInfo["Estado: REQUIERE_INFORMACION\n(Usuario subsana)"]
    NeedInfo --> ReviewQueue
    AdminDec -- Rechazar --> Rejected(["Estado: RECHAZADA\n+ Notificación"])
    AdminDec -- Aprobar --> Contract["Estado: APROBADA\nGenerar Oferta y Contrato PDF (SHA-256)"]
    Contract --> UserAccept{"Usuario acepta\ndentro de vigencia?"}
    UserAccept -- "No / Expira" --> Expired(["Estado: EXPIRADA / CANCELADA"])
    UserAccept -- Si --> Ready["Estado: LISTA_PARA_DESEMBOLSO"]
```

---

## 5. Flujo de Desembolso Efectivo (`RF-013`)

```mermaid
flowchart TD
    Ready(["Solicitud en LISTA_PARA_DESEMBOLSO"]) --> ExtTransfer["Admin realiza transferencia externa\n(Banco / Nequi / Daviplata / Llave)"]
    ExtTransfer --> SubmitDisb["Admin registra desembolso en Web\n(Fecha real, monto, ref bancaria, comprobante + Idempotency-Key)"]
    SubmitDisb --> ValidateState{"Estado == LISTA_PARA_DESEMBOLSO?"}
    ValidateState -- No --> RejectOp["Rechazar HTTP 409/422"]
    ValidateState -- Si --> TxBegin["BEGIN TRANSACTION (ACID)"]
    TxBegin --> InsertDisb["INSERT disbursements (idempotency_key UNIQUE)"]
    InsertDisb --> CreateLoan["INSERT loans (status = ACTIVO, portfolio_status = AL_DIA)"]
    CreateLoan --> GenInst["INSERT installments definitivas\n(fechas desde desembolso real)"]
    GenInst --> UpdateApp["UPDATE loan_applications -> DESEMBOLSADA"]
    UpdateApp --> AuditOutbox["INSERT audit_logs + outbox_events (LOAN_DISBURSED)"]
    AuditOutbox --> TxCommit["COMMIT"]
    TxCommit --> Notify(["Worker envía Push/Email con calendario definitivo"])
```

---

## 6. Flujo de Reporte y Conciliación de Pago (`RF-015`, `RF-016`)

```mermaid
flowchart TD
    ActiveLoan(["Préstamo ACTIVO"]) --> UploadProof["Usuario sube comprobante en Web o Móvil\n(monto, fecha, ref, imagen/PDF)"]
    UploadProof --> ValidateFile["Validar MIME / magic bytes / tamaño\nGuardar en S3 Privado"]
    ValidateFile --> PendingSub["Crear payment_submissions (EN_REVISION)\nSaldo del préstamo NO cambia"]
    PendingSub --> AdminCheck["Admin revisa soporte (URL prefirmada auditada)\ny compara con extracto bancario"]
    AdminCheck --> Decision{"Decisión de Conciliación"}
    Decision -- "Rechazar / Aclarar" --> SubFail(["Estado: RECHAZADO o ACLARACION_SOLICITADA\nSaldo intacto + Notificar usuario"])
    Decision -- Confirmar --> LockTx["BEGIN TX + SELECT loans FOR UPDATE\n+ Validar Idempotency-Key"]
    LockTx --> CreatePay["INSERT payments (append-only) + receipt_number"]
    CreatePay --> Allocate["Imputar a cuotas (payment_allocations)\nPrelación configurable: Gastos/Mora -> Interés -> Capital"]
    Allocate --> UpdateInst["Actualizar installments (PAGADA_PARCIAL / PAGADA)\ny recalcular saldo insoluto"]
    UpdateInst --> ZeroCheck{"Saldo insoluto == 0.00?"}
    ZeroCheck -- Si --> CloseLoan["loans.status = PAGADO"]
    ZeroCheck -- No --> KeepLoan["loans.status = ACTIVO"]
    CloseLoan --> CommitPay["UPDATE submission = CONFIRMADO\n+ audit_logs + outbox_events + COMMIT"]
    KeepLoan --> CommitPay
    CommitPay --> NotifyPay(["Worker envía recibo PDF y Push al usuario"])
```

---

## 7. Modelo de Datos Relacional Completo (ERD PostgreSQL)

```mermaid
erDiagram
    USERS ||--o{ USER_SESSIONS : "mantiene"
    USERS ||--|| USER_PROFILES : "tiene"
    USERS ||--o{ PAYOUT_DESTINATIONS : "registra"
    USERS ||--o{ CONSENTS : "acepta"
    USERS ||--o{ DOCUMENTS : "carga"
    USERS ||--o{ LOAN_APPLICATIONS : "radica"
    USERS ||--o{ LOANS : "obtiene"
    USERS ||--o{ NOTIFICATIONS : "recibe"
    USERS ||--o{ SUPPORT_CASES : "abre"

    RATE_POLICIES ||--o{ LOAN_QUOTES : "rige"
    RATE_POLICIES ||--o{ LOANS : "gobierna"

    LOAN_QUOTES ||--o| LOAN_APPLICATIONS : "origina"
    LOAN_APPLICATIONS ||--o{ APPLICATION_EVENTS : "registra_historial"
    LOAN_APPLICATIONS ||--o| LOAN_CONTRACTS : "formaliza"
    LOAN_APPLICATIONS ||--o| LOANS : "se_convierte_en"

    LOANS ||--|| DISBURSEMENTS : "se_activa_con"
    LOANS ||--|{ INSTALLMENTS : "programa"
    LOANS ||--o{ PAYMENT_SUBMISSIONS : "recibe_reportes"

    PAYMENT_SUBMISSIONS ||--o| PAYMENTS : "se_concilia_en"
    PAYMENTS ||--|{ PAYMENT_ALLOCATIONS : "se_imputa_en"
    INSTALLMENTS ||--o{ PAYMENT_ALLOCATIONS : "amortiza"

    DOCUMENTS ||--o| DISBURSEMENTS : "soporta"
    DOCUMENTS ||--o| PAYMENT_SUBMISSIONS : "evidencia"
```
