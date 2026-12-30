-- CreateEnum
CREATE TYPE "PaymentSubmissionStatus" AS ENUM ('EN_REVISION', 'APROBADO', 'RECHAZADO', 'ACLARACION_SOLICITADA');

-- CreateEnum
CREATE TYPE "AllocationComponent" AS ENUM ('LATE_FEE', 'INTEREST', 'PRINCIPAL');

-- CreateTable
CREATE TABLE "payment_submissions" (
    "id" UUID NOT NULL,
    "loan_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "reported_amount_cop" DECIMAL(14,2) NOT NULL,
    "bank_reference" VARCHAR(100) NOT NULL,
    "receipt_storage_key" TEXT,
    "paid_date" DATE NOT NULL,
    "status" "PaymentSubmissionStatus" NOT NULL DEFAULT 'EN_REVISION',
    "review_reason" TEXT,
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "payment_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "receipt_number" VARCHAR(40) NOT NULL,
    "submission_id" UUID NOT NULL,
    "loan_id" UUID NOT NULL,
    "reconciled_by_id" UUID NOT NULL,
    "idempotency_key" VARCHAR(100) NOT NULL,
    "amount_cop" DECIMAL(14,2) NOT NULL,
    "reconciled_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_allocations" (
    "id" UUID NOT NULL,
    "payment_id" UUID NOT NULL,
    "installment_id" UUID NOT NULL,
    "component" "AllocationComponent" NOT NULL,
    "amount_cop" DECIMAL(14,2) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_payment_submissions_status_created" ON "payment_submissions"("status", "created_at");

-- CreateIndex
CREATE INDEX "idx_payment_submissions_loan_user" ON "payment_submissions"("loan_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "payments_receipt_number_key" ON "payments"("receipt_number");

-- CreateIndex
CREATE UNIQUE INDEX "payments_submission_id_key" ON "payments"("submission_id");

-- CreateIndex
CREATE UNIQUE INDEX "payments_idempotency_key_key" ON "payments"("idempotency_key");

-- CreateIndex
CREATE INDEX "idx_payments_loan_reconciled" ON "payments"("loan_id", "reconciled_at");

-- CreateIndex
CREATE INDEX "idx_payment_allocations_payment" ON "payment_allocations"("payment_id");

-- CreateIndex
CREATE INDEX "idx_payment_allocations_installment" ON "payment_allocations"("installment_id");

-- AddForeignKey
ALTER TABLE "payment_submissions" ADD CONSTRAINT "payment_submissions_loan_id_fkey" FOREIGN KEY ("loan_id") REFERENCES "loans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_submissions" ADD CONSTRAINT "payment_submissions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "payment_submissions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_loan_id_fkey" FOREIGN KEY ("loan_id") REFERENCES "loans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_installment_id_fkey" FOREIGN KEY ("installment_id") REFERENCES "installments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
