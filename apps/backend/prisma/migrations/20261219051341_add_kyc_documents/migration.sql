/*
  Warnings:

  - The values [DATA_TREAYMENT_LEY_1581] on the enum `ConsentType` will be removed. If these variants are still used in the database, this will fail.

*/
-- CreateEnum
CREATE TYPE "KycDocumentType" AS ENUM ('ID_FRONT', 'ID_BACK', 'UTILITY_BILL');

-- CreateEnum
CREATE TYPE "DocumentReviewStatus" AS ENUM ('PENDIENTE', 'APROVADO', 'RECHAZADO');

-- AlterEnum
BEGIN;
CREATE TYPE "ConsentType_new" AS ENUM ('PRIVACY_POLICY', 'DATA_TREATMENT_LEY_1581', 'TERMS_AND_CONDITIONS');
ALTER TABLE "consents" ALTER COLUMN "type" TYPE "ConsentType_new" USING ("type"::text::"ConsentType_new");
ALTER TYPE "ConsentType" RENAME TO "ConsentType_old";
ALTER TYPE "ConsentType_new" RENAME TO "ConsentType";
DROP TYPE "public"."ConsentType_old";
COMMIT;

-- CreateTable
CREATE TABLE "kyc_documents" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" "KycDocumentType" NOT NULL,
    "storage_key" TEXT NOT NULL,
    "mime_type" VARCHAR(100) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "sha256_hash" VARCHAR(64) NOT NULL,
    "review_status" "DocumentReviewStatus" NOT NULL DEFAULT 'PENDIENTE',
    "rejection_reason" TEXT,
    "reviewed_by" UUID,
    "reviewed_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "kyc_documents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "kyc_documents_storage_key_key" ON "kyc_documents"("storage_key");

-- CreateIndex
CREATE INDEX "idx_kyc_documents_user_type" ON "kyc_documents"("user_id", "type");

-- AddForeignKey
ALTER TABLE "kyc_documents" ADD CONSTRAINT "kyc_documents_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
