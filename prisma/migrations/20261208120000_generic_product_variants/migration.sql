-- Generic product variants: productType/options, option presets, configurable SKU prefix,
-- and order-item option snapshots. Existing variant IDs / size / color remain intact.

-- AlterTable Product
ALTER TABLE "Product" ADD COLUMN "productType" TEXT NOT NULL DEFAULT 'variable';
ALTER TABLE "Product" ADD COLUMN "options" TEXT NOT NULL DEFAULT '[]';

-- AlterTable OrderItem
ALTER TABLE "OrderItem" ADD COLUMN "options" TEXT;

-- AlterTable StoreSetting
ALTER TABLE "StoreSetting" ADD COLUMN "skuPrefix" TEXT NOT NULL DEFAULT '';

-- CreateTable OptionPreset
CREATE TABLE "OptionPreset" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "optionName" TEXT NOT NULL,
    "values" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OptionPreset_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "OptionPreset_sortOrder_idx" ON "OptionPreset"("sortOrder");

-- Seed reusable option presets (stable IDs for idempotent deploys)
INSERT INTO "OptionPreset" ("id", "name", "optionName", "values", "sortOrder", "createdAt", "updatedAt")
VALUES
  (
    'preset-kids-sizes',
    'Kids sizes',
    'Size',
    '["0-6M","6M-1Y","1Y","2Y","3Y","4Y","5Y","6Y","7Y","8Y","10Y","12Y"]',
    10,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  ),
  (
    'preset-adult-sizes',
    'Adult sizes',
    'Size',
    '["XS","S","M","L","XL","XXL"]',
    20,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  ),
  (
    'preset-blouse-sizes',
    'Blouse sizes',
    'Size',
    '["32","34","36","38","40","42","44"]',
    30,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  ),
  (
    'preset-bangle-sizes',
    'Bangle sizes',
    'Size',
    '["2-2","2-4","2-6","2-8","2-10","2-12"]',
    40,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  ),
  (
    'preset-common-colours',
    'Common colours',
    'Colour',
    '["Red","Pink","Blue","Green","Yellow","Orange","Purple","Black","White","Gold","Ivory","Navy"]',
    50,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  )
ON CONFLICT ("id") DO NOTHING;

-- Backfill product options + normalize variant JSON with options maps.
-- Preserves existing variant id/sku/size/color/price/stock/isActive/image.
UPDATE "Product" AS p
SET
  "options" = sub.options_json,
  "variants" = sub.variants_json,
  "productType" = CASE
    WHEN sub.has_options THEN 'variable'
    ELSE 'variable'
  END
FROM (
  SELECT
    id,
    COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object('name', opt_name, 'values', opt_values)
        ORDER BY sort_key
      )::text
      FROM (
        SELECT
          1 AS sort_key,
          'Size' AS opt_name,
          (
            SELECT COALESCE(jsonb_agg(DISTINCT NULLIF(trim(v->>'size'), '')), '[]'::jsonb)
            FROM jsonb_array_elements(p2.variants::jsonb) v
            WHERE NULLIF(trim(v->>'size'), '') IS NOT NULL
          ) AS opt_values
        UNION ALL
        SELECT
          2 AS sort_key,
          'Colour' AS opt_name,
          (
            SELECT COALESCE(jsonb_agg(DISTINCT NULLIF(trim(v->>'color'), '')), '[]'::jsonb)
            FROM jsonb_array_elements(p2.variants::jsonb) v
            WHERE NULLIF(trim(v->>'color'), '') IS NOT NULL
          ) AS opt_values
      ) opts
      WHERE jsonb_array_length(opt_values) > 0
    ), '[]') AS options_json,
    (
      SELECT COALESCE(jsonb_agg(
        (
          v
          - 'options'
          || jsonb_build_object(
            'options',
            jsonb_strip_nulls(
              jsonb_build_object(
                'Size', NULLIF(trim(v->>'size'), ''),
                'Colour', NULLIF(trim(v->>'color'), '')
              )
            )
          )
        )
      ), '[]'::jsonb)::text
      FROM jsonb_array_elements(p2.variants::jsonb) v
    ) AS variants_json,
    EXISTS (
      SELECT 1
      FROM jsonb_array_elements(p2.variants::jsonb) v
      WHERE NULLIF(trim(v->>'size'), '') IS NOT NULL
         OR NULLIF(trim(v->>'color'), '') IS NOT NULL
    ) AS has_options
  FROM "Product" p2
  WHERE p2.variants IS NOT NULL
    AND p2.variants <> ''
    AND left(trim(p2.variants), 1) = '['
) AS sub
WHERE p.id = sub.id;
