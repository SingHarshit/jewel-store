-- Add galleryImages array column for multiple product images
ALTER TABLE "base_products"
ADD COLUMN IF NOT EXISTS "galleryImages" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
