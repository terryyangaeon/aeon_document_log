-- AlterTable
ALTER TABLE "api_integration"
ADD COLUMN IF NOT EXISTS "api_key_encrypted" TEXT;
