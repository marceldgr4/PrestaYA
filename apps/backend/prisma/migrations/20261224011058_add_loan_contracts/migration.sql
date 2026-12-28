-- CreateEnum
CREATE TYPE "ContractStatus" AS ENUM ('PENDIENTE_ACEPTACION', 'ACEPTADO', 'EXPIRADO', 'CANCELADO');

-- CreateTable
CREATE TABLE "loan_contracts" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "contract_number" VARCHAR(40) NOT NULL,
    "template_version" VARCHAR(20) NOT NULL,
    "storage_key" TEXT NOT NULL,
    "contract_hash_sha256" VARCHAR(64) NOT NULL,
    "terms_snapshot" JSONB NOT NULL,
    "status" "ContractStatus" NOT NULL DEFAULT 'PENDIENTE_ACEPTACION',
    "accepted_at" TIMESTAMPTZ,
    "accepted_ip" VARCHAR(45),
    "accepted_user_agent" TEXT,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "loan_contracts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "loan_contracts_application_id_key" ON "loan_contracts"("application_id");

-- CreateIndex
CREATE UNIQUE INDEX "loan_contracts_contract_number_key" ON "loan_contracts"("contract_number");

-- CreateIndex
CREATE UNIQUE INDEX "loan_contracts_storage_key_key" ON "loan_contracts"("storage_key");

-- CreateIndex
CREATE INDEX "idx_loan_contracts_status_expires" ON "loan_contracts"("status", "expires_at");

-- AddForeignKey
ALTER TABLE "loan_contracts" ADD CONSTRAINT "loan_contracts_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "loan_applications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
