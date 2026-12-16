-- AlterTable
ALTER TABLE "app_user"
ADD COLUMN "account_type" VARCHAR(20) NOT NULL DEFAULT 'sso',
ADD COLUMN "password_hash" VARCHAR(255),
ADD COLUMN "business_units" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
