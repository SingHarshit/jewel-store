-- Add ReturnStatus enum
DO $$ BEGIN
  CREATE TYPE "ReturnStatus" AS ENUM (
    'REQUESTED',
    'CONFIRMED',
    'PICKUP_SCHEDULED',
    'PICKED_UP',
    'RECEIVED',
    'REFUNDED',
    'REJECTED'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Add per-product return eligibility flag (admin opt-in)
ALTER TABLE "base_products"
ADD COLUMN IF NOT EXISTS "isReturnable" BOOLEAN NOT NULL DEFAULT false;

-- Create return_requests table
CREATE TABLE IF NOT EXISTS "return_requests" (
  "id" TEXT NOT NULL,
  "returnNumber" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "items" JSONB NOT NULL,
  "reason" TEXT NOT NULL,
  "notes" TEXT,
  "status" "ReturnStatus" NOT NULL DEFAULT 'CONFIRMED',
  "adminNotes" TEXT,
  "emailLogs" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "return_requests_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "return_requests_returnNumber_key" ON "return_requests"("returnNumber");
CREATE INDEX IF NOT EXISTS "return_requests_orderId_idx" ON "return_requests"("orderId");
CREATE INDEX IF NOT EXISTS "return_requests_userId_idx" ON "return_requests"("userId");
CREATE INDEX IF NOT EXISTS "return_requests_status_idx" ON "return_requests"("status");
CREATE INDEX IF NOT EXISTS "return_requests_createdAt_idx" ON "return_requests"("createdAt");

DO $$ BEGIN
  ALTER TABLE "return_requests"
    ADD CONSTRAINT "return_requests_orderId_fkey"
    FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "return_requests"
    ADD CONSTRAINT "return_requests_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
