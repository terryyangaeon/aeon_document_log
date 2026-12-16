-- CreateTable
CREATE TABLE IF NOT EXISTS "api_integration" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "dns" VARCHAR(255) NOT NULL,
    "default_prefix" VARCHAR(20),
    "description" VARCHAR(255),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "api_integration_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "api_integration_dns_key" ON "api_integration"("dns");
