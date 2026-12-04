-- Add flexible customer-selectable options JSON column to base_products
ALTER TABLE "base_products"
ADD COLUMN IF NOT EXISTS "customOptions" JSONB;
