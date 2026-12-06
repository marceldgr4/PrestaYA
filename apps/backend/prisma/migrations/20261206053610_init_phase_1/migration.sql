-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('USUARIO', 'ADMINISTRADOR');

-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('VERIFICACION_PENDIENTE', 'ACTIVO', 'SUSPENDIDO', 'BLOQUEADO');

-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('CC', 'CE', 'PASAPORTE', 'PEP', 'PPT');

-- CreateEnum
CREATE TYPE "PaymentFrequency" AS ENUM ('SEMANAL', 'QUINCENAL', 'MENSUAL');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "phone" VARCHAR(20) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'USUARIO',
    "account_status" "AccountStatus" NOT NULL DEFAULT 'VERIFICACION_PENDIENTE',
    "mfa_secret_encrypted" TEXT,
    "mfa_enabled" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_profiles" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "first_name" VARCHAR(100) NOT NULL,
    "last_name" VARCHAR(100) NOT NULL,
    "document_type" "DocumentType" NOT NULL,
    "document_number_encrypted" TEXT NOT NULL,
    "document_number_hash" VARCHAR(64) NOT NULL,
    "document_masked" VARCHAR(20) NOT NULL,
    "document_issue_date" DATE,
    "address" TEXT NOT NULL,
    "city" VARCHAR(100) NOT NULL,
    "department" VARCHAR(100) NOT NULL,
    "kyc_verified_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "user_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rate_policies" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "frequency" "PaymentFrequency" NOT NULL,
    "nominal_period_rate" DECIMAL(10,6) NOT NULL,
    "effective_annual_rate" DECIMAL(10,6) NOT NULL,
    "legal_usury_cap_ea" DECIMAL(10,6) NOT NULL,
    "amortization_method" VARCHAR(30) NOT NULL DEFAULT 'FRENCH_FIXED_FEE',
    "grace_days" INTEGER NOT NULL DEFAULT 0,
    "is_enabled_for_production" BOOLEAN NOT NULL DEFAULT false,
    "effective_from" TIMESTAMPTZ NOT NULL,
    "effective_to" TIMESTAMPTZ,
    "legal_source_ref" TEXT NOT NULL,
    "approved_by" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rate_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "actor_id" UUID,
    "actor_role" VARCHAR(20),
    "action" VARCHAR(80) NOT NULL,
    "entity_type" VARCHAR(50) NOT NULL,
    "entity_id" UUID NOT NULL,
    "before_state" JSONB,
    "after_state" JSONB,
    "reason" TEXT,
    "ip_address" VARCHAR(45),
    "correlation_id" UUID NOT NULL,
    "occurred_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "user_profiles_user_id_key" ON "user_profiles"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_profiles_document_number_hash_key" ON "user_profiles"("document_number_hash");

-- CreateIndex
CREATE INDEX "idx_user_profiles_doc_hash" ON "user_profiles"("document_number_hash");

-- CreateIndex
CREATE INDEX "idx_rate_policies_active" ON "rate_policies"("frequency", "is_enabled_for_production", "effective_from", "effective_to");

-- CreateIndex
CREATE INDEX "idx_audit_logs_entity_time" ON "audit_logs"("entity_type", "entity_id", "occurred_at" DESC);

-- CreateIndex
CREATE INDEX "idx_audit_logs_correlation_id" ON "audit_logs"("correlation_id");

-- CreateIndex
CREATE INDEX "idx_audit_logs_actor_time" ON "audit_logs"("actor_id", "occurred_at" DESC);

-- AddForeignKey
ALTER TABLE "user_profiles" ADD CONSTRAINT "user_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rate_policies" ADD CONSTRAINT "rate_policies_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Restricciones de integridad financiera y usura (RN-04)
ALTER TABLE "rate_policies"
  ADD CONSTRAINT "chk_rate_policies_usury" CHECK ("effective_annual_rate" <= "legal_usury_cap_ea"),
  ADD CONSTRAINT "chk_rate_policies_nominal_non_negative" CHECK ("nominal_period_rate" >= 0),
  ADD CONSTRAINT "chk_rate_policies_grace_non_negative" CHECK ("grace_days" >= 0);
