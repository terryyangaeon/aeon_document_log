-- CreateTable
CREATE TABLE IF NOT EXISTS "login_codes" (
    "id" SERIAL NOT NULL,
    "email" VARCHAR(100) NOT NULL,
    "code_hash" VARCHAR(128) NOT NULL,
    "created_at" BIGINT NOT NULL,
    "expires_at" BIGINT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "used" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "login_codes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "login_codes_email_created_at_idx" ON "login_codes"("email", "created_at" DESC);
