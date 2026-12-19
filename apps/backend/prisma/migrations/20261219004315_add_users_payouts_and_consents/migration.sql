-- CreateEnum
CREATE TYPE "PayoutDestinationType" AS ENUM ('CUENTA_BANCARIA', 'NEQUI', 'DAVIPLATA', 'LLAVE_BRE_B');

-- CreateEnum
CREATE TYPE "ConsentType" AS ENUM ('PRIVACY_POLICY', 'DATA_TREAYMENT_LEY_1581');

-- CreateTable
CREATE TABLE "payout_destinations" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" "PayoutDestinationType" NOT NULL,
    "bank_name" VARCHAR(100),
    "account_identifier_encrypted" TEXT NOT NULL,
    "account_identifier_masked" VARCHAR(30) NOT NULL,
    "holder_name" VARCHAR(150) NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payout_destinations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consents" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" "ConsentType" NOT NULL,
    "version" VARCHAR(20) NOT NULL,
    "accepted_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip_address" VARCHAR(45),
    "user_agent" TEXT,

    CONSTRAINT "consents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_payout_destinations_user_id" ON "payout_destinations"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_user_consent_version" ON "consents"("user_id", "type", "version");

-- AddForeignKey
ALTER TABLE "payout_destinations" ADD CONSTRAINT "payout_destinations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consents" ADD CONSTRAINT "consents_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
