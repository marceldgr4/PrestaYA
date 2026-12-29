-- CreateEnum
CREATE TYPE "LoanStatus" AS ENUM ('ACTIVO', 'EN_MORA', 'PAGADO');

-- CreateEnum
CREATE TYPE "InstallmentStatus" AS ENUM ('PENDIENTE', 'PROXIMO_A_VENCER', 'PAGADA_PARCIAL', 'PAGADA', 'EN_MORA');

-- CreateTable
CREATE TABLE "disbursements" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "payout_destination_id" UUID NOT NULL,
    "recorded_by_id" UUID NOT NULL,
    "idempotency_key" VARCHAR(100) NOT NULL,
    "bank_reference" VARCHAR(100) NOT NULL,
    "amount_cop" DECIMAL(14,2) NOT NULL,
    "receipt_storage_key" TEXT,
    "disbursed_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "disbursements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "loans" (
    "id" UUID NOT NULL,
    "loan_number" VARCHAR(40) NOT NULL,
    "user_id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "disbursement_id" UUID NOT NULL,
    "principal_cop" DECIMAL(14,2) NOT NULL,
    "outstanding_balance_cop" DECIMAL(14,2) NOT NULL,
    "effective_annual_rate" DECIMAL(10,6) NOT NULL,
    "frequency" "PaymentFrequency" NOT NULL,
    "term_count" INTEGER NOT NULL,
    "grace_days" INTEGER NOT NULL DEFAULT 0,
    "status" "LoanStatus" NOT NULL DEFAULT 'ACTIVO',
    "disbursed_at" TIMESTAMPTZ NOT NULL,
    "paid_off_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "loans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "installments" (
    "id" UUID NOT NULL,
    "loan_id" UUID NOT NULL,
    "installment_number" INTEGER NOT NULL,
    "due_date" DATE NOT NULL,
    "principal_cop" DECIMAL(14,2) NOT NULL,
    "interest_cop" DECIMAL(14,2) NOT NULL,
    "late_fee_cop" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total_cop" DECIMAL(14,2) NOT NULL,
    "paid_amount_cop" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "status" "InstallmentStatus" NOT NULL DEFAULT 'PENDIENTE',
    "paid_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "installments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "disbursements_application_id_key" ON "disbursements"("application_id");

-- CreateIndex
CREATE UNIQUE INDEX "disbursements_idempotency_key_key" ON "disbursements"("idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "disbursements_bank_reference_key" ON "disbursements"("bank_reference");

-- CreateIndex
CREATE UNIQUE INDEX "loans_loan_number_key" ON "loans"("loan_number");

-- CreateIndex
CREATE UNIQUE INDEX "loans_application_id_key" ON "loans"("application_id");

-- CreateIndex
CREATE UNIQUE INDEX "loans_disbursement_id_key" ON "loans"("disbursement_id");

-- CreateIndex
CREATE INDEX "idx_loans_user_status" ON "loans"("user_id", "status");

-- CreateIndex
CREATE INDEX "idx_installments_status_due_date" ON "installments"("status", "due_date");

-- CreateIndex
CREATE UNIQUE INDEX "uq_installment_loan_number" ON "installments"("loan_id", "installment_number");

-- AddForeignKey
ALTER TABLE "disbursements" ADD CONSTRAINT "disbursements_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "loan_applications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disbursements" ADD CONSTRAINT "disbursements_payout_destination_id_fkey" FOREIGN KEY ("payout_destination_id") REFERENCES "payout_destinations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loans" ADD CONSTRAINT "loans_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loans" ADD CONSTRAINT "loans_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "loan_applications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loans" ADD CONSTRAINT "loans_disbursement_id_fkey" FOREIGN KEY ("disbursement_id") REFERENCES "disbursements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "installments" ADD CONSTRAINT "installments_loan_id_fkey" FOREIGN KEY ("loan_id") REFERENCES "loans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
