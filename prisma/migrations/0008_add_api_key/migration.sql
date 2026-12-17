-- AlterTable
ALTER TABLE "api_integration"
ADD COLUMN IF NOT EXISTS "api_key_hash" VARCHAR(128),
ADD COLUMN IF NOT EXISTS "api_key_prefix" VARCHAR(20);
