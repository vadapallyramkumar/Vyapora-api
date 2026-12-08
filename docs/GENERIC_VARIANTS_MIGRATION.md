# Generic product variants — migration & deployment

## What changed

- Products support `productType`: `simple` | `variable`.
- Variable products use configurable `options` (Size, Colour, Material, Length, Storage, or custom).
- Simple products keep **one default sellable variant** so cart / inventory / checkout stay unchanged.
- Variant JSON now includes an `options` map; legacy `size` / `color` remain populated for order history compatibility.
- Admin-managed **option presets** (`/v1/option-presets`).
- Store profile `skuPrefix` replaces hardcoded `bp-` product ID prefixes (empty = no prefix).
- Order items may snapshot `options` JSON alongside existing `size` / `color`.

Existing variant IDs, SKUs, stock, pricing, images, carts, and order history are preserved.

## Deploy order

1. **API** — migrate DB, deploy API.
2. **Admin** — deploy after API is live (uses new fields + option presets).
3. **Storefront** — deploy after API is live (renders dynamic options).

Do **not** run `prisma migrate reset` or wipe the database.

## API migration

```bash
cd Vyapora-api
npm ci
npx prisma migrate deploy
npx prisma generate
npm run build
# restart the API process (Render/etc.)
```

Migration: `prisma/migrations/20261208120000_generic_product_variants`

It will:

- Add `Product.productType`, `Product.options`
- Add `StoreSetting.skuPrefix` (default `''`)
- Add `OrderItem.options` (nullable)
- Create `OptionPreset` and seed kids/adult/blouse/bangle/colour presets
- Backfill existing products: lift `size`/`color` into `options` maps and derive product option defs

## Post-deploy configuration

1. Open **Admin → Settings** and set **SKU / product ID prefix** if desired (e.g. `bp`). Leave blank for no prefix. Existing product IDs are never rewritten.
2. Open **Admin → Option presets** to review or edit reusable value lists.
3. Edit a product → **Variants** tab:
   - **Simple**: price, stock, SKU only
   - **Variable**: define options, generate combinations, set price/stock/SKU/images

## Rollback notes

- Forward-only Prisma migration (no down migration).
- Application read path still understands legacy variants that only have `size`/`color`.
- If you must roll back application code only, keep the new DB columns; older API builds ignore unknown columns they do not select only if queries are explicit — prefer rolling forward.

## Verification checklist

- [ ] Existing product PDP still shows Size / Colour selectors
- [ ] Existing cart checkout completes; order items retain size/color
- [ ] Create a simple product; storefront hides option selectors
- [ ] Create a variable product with Material + Length; storefront shows only those options
- [ ] Duplicate option combinations are rejected by the API
- [ ] Negative stock/price rejected by the API
- [ ] New products use configured `skuPrefix` (or none)
