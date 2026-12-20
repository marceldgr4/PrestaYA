-- CreateTable
CREATE TABLE "loan_quotes" (
    "id" UUID NOT NULL,
    "rate_policy_id" UUID NOT NULL,
    "requested_amount_cop" DECIMAL(14,2) NOT NULL,
    "term_count" INTEGER NOT NULL,
    "frequency" "PaymentFrequency" NOT NULL,
    "effective_annual_rate" DECIMAL(6,4) NOT NULL,
    "periodic_rate" DECIMAL(8,6) NOT NULL,
    "installment_amount" DECIMAL(14,2) NOT NULL,
    "total_interest_cop" DECIMAL(14,2) NOT NULL,
    "total_payable_cop" DECIMAL(14,2) NOT NULL,
    "schedule_snapshot" JSONB NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "loan_quotes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_loan_quotes_expires_at" ON "loan_quotes"("expires_at");

-- AddForeignKey
ALTER TABLE "loan_quotes" ADD CONSTRAINT "loan_quotes_rate_policy_id_fkey" FOREIGN KEY ("rate_policy_id") REFERENCES "rate_policies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
