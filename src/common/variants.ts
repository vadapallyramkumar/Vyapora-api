import { BadRequestException } from '@nestjs/common';

export type ProductType = 'simple' | 'variable';

export type ProductOptionDef = {
  name: string;
  values: string[];
};

export type VariantOptions = Record<string, string>;

export type ApiVariant = {
  id: string;
  sku: string;
  /** Canonical option map, e.g. { Size: '2Y', Colour: 'Rose' }. Empty for simple products. */
  options: VariantOptions;
  /**
   * Legacy snapshot fields kept for order history / older clients.
   * Derived from options when present.
   */
  size: string;
  color: string;
  price: { selling: number; original?: number; currency: 'INR' };
  stock: number;
  isActive: boolean;
  image?: string;
};

const SIZE_KEYS = ['Size', 'size'];
const COLOUR_KEYS = ['Colour', 'Color', 'colour', 'color'];

export function findOptionValue(
  options: VariantOptions,
  keys: string[],
): string {
  for (const key of keys) {
    const value = options[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

export function optionFingerprint(options: VariantOptions): string {
  return Object.keys(options)
    .sort((a, b) => a.localeCompare(b))
    .map((key) => `${key}=${options[key]}`)
    .join('|');
}

export function formatVariantLabel(
  variant: Pick<ApiVariant, 'options' | 'size' | 'color'>,
): string {
  const entries = Object.entries(variant.options ?? {}).filter(([, value]) =>
    value?.trim(),
  );
  if (entries.length) {
    return entries.map(([, value]) => value).join(' · ');
  }
  const legacy = [variant.color, variant.size].filter((v) => v?.trim());
  return legacy.length ? legacy.join(' · ') : 'Default';
}

/** Normalize a raw variant blob (legacy size/color or new options) into ApiVariant. */
export function normalizeVariant(
  raw: Partial<ApiVariant> & Record<string, unknown>,
): ApiVariant {
  const rawOptions =
    raw.options &&
    typeof raw.options === 'object' &&
    !Array.isArray(raw.options)
      ? raw.options
      : {};

  const options: VariantOptions = {};
  for (const [key, value] of Object.entries(rawOptions)) {
    if (typeof key !== 'string' || !key.trim()) continue;
    if (typeof value !== 'string' || !value.trim()) continue;
    options[key.trim()] = value.trim();
  }

  const legacySize =
    typeof raw.size === 'string' && raw.size.trim() ? raw.size.trim() : '';
  const legacyColor =
    typeof raw.color === 'string' && raw.color.trim() ? raw.color.trim() : '';

  if (!findOptionValue(options, SIZE_KEYS) && legacySize) {
    options.Size = legacySize;
  }
  if (!findOptionValue(options, COLOUR_KEYS) && legacyColor) {
    options.Colour = legacyColor;
  }

  const size = findOptionValue(options, SIZE_KEYS) || legacySize;
  const color = findOptionValue(options, COLOUR_KEYS) || legacyColor;

  const priceRaw = raw.price ?? { selling: 0, currency: 'INR' as const };
  const selling = Number((priceRaw as { selling?: unknown }).selling);
  const originalRaw = (priceRaw as { original?: unknown }).original;
  const original =
    originalRaw == null || originalRaw === '' ? undefined : Number(originalRaw);

  const stock = Number(raw.stock);
  const image =
    typeof raw.image === 'string' && raw.image.trim()
      ? raw.image.trim()
      : undefined;

  return {
    id: String(raw.id ?? '').trim(),
    sku: String(raw.sku ?? '').trim(),
    options,
    size,
    color,
    price: {
      selling: Number.isFinite(selling) ? selling : 0,
      ...(original != null && Number.isFinite(original) ? { original } : {}),
      currency: 'INR',
    },
    stock: Number.isFinite(stock) && stock >= 0 ? Math.floor(stock) : 0,
    isActive: raw.isActive !== false,
    ...(image ? { image } : {}),
  };
}

export function normalizeVariants(raw: unknown): ApiVariant[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) =>
    normalizeVariant(
      (item ?? {}) as Partial<ApiVariant> & Record<string, unknown>,
    ),
  );
}

export function deriveOptionDefs(variants: ApiVariant[]): ProductOptionDef[] {
  const order: string[] = [];
  const valuesByName = new Map<string, string[]>();

  for (const variant of variants) {
    for (const [name, value] of Object.entries(variant.options)) {
      if (!valuesByName.has(name)) {
        valuesByName.set(name, []);
        order.push(name);
      }
      const list = valuesByName.get(name)!;
      if (!list.includes(value)) list.push(value);
    }
  }

  return order.map((name) => ({
    name,
    values: valuesByName.get(name) ?? [],
  }));
}

export function normalizeOptionDefs(
  raw: unknown,
  variants: ApiVariant[],
): ProductOptionDef[] {
  const parsed = Array.isArray(raw)
    ? raw
        .map((item) => {
          if (!item || typeof item !== 'object') return null;
          const nameRaw = (item as { name?: unknown }).name;
          const name = typeof nameRaw === 'string' ? nameRaw.trim() : '';
          const valuesRaw = (item as { values?: unknown }).values;
          const values = Array.isArray(valuesRaw)
            ? [
                ...new Set(
                  valuesRaw
                    .map((v) => (typeof v === 'string' ? v.trim() : ''))
                    .filter(Boolean),
                ),
              ]
            : [];
          if (!name || values.length === 0) return null;
          return { name, values };
        })
        .filter((v): v is ProductOptionDef => v != null)
    : [];

  if (parsed.length > 0) return parsed;
  return deriveOptionDefs(variants);
}

export function resolveProductType(
  raw: unknown,
  variants: ApiVariant[],
  optionDefs: ProductOptionDef[],
): ProductType {
  if (raw === 'simple' || raw === 'variable') return raw;
  if (
    optionDefs.length === 0 &&
    variants.every((v) => Object.keys(v.options).length === 0)
  ) {
    return 'simple';
  }
  return 'variable';
}

export type ValidatedProductVariants = {
  productType: ProductType;
  options: ProductOptionDef[];
  variants: ApiVariant[];
};

export function validateProductVariants(input: {
  productType?: unknown;
  options?: unknown;
  variants: unknown;
}): ValidatedProductVariants {
  const variants = normalizeVariants(input.variants);
  if (variants.length === 0) {
    throw new BadRequestException('variants must include at least one item');
  }

  const options = normalizeOptionDefs(input.options, variants);
  const productType = resolveProductType(input.productType, variants, options);

  if (productType === 'simple') {
    if (variants.length !== 1) {
      throw new BadRequestException(
        'simple products must have exactly one sellable variant',
      );
    }
    if (options.length > 0) {
      throw new BadRequestException(
        'simple products cannot define variant options',
      );
    }
    const only = variants[0];
    if (Object.keys(only.options).length > 0) {
      throw new BadRequestException(
        'simple product variants must not include option values',
      );
    }
  } else {
    if (options.length === 0) {
      throw new BadRequestException(
        'variable products require at least one option (e.g. Size, Colour)',
      );
    }
    const optionNames = options.map((o) => o.name);
    const nameSet = new Set(optionNames);
    if (nameSet.size !== optionNames.length) {
      throw new BadRequestException('option names must be unique');
    }

    for (const option of options) {
      if (option.values.length === 0) {
        throw new BadRequestException(
          `option "${option.name}" must include at least one value`,
        );
      }
    }

    for (const variant of variants) {
      for (const name of optionNames) {
        if (!variant.options[name]?.trim()) {
          throw new BadRequestException(
            `variant ${variant.id || variant.sku} is missing option "${name}"`,
          );
        }
      }
      for (const key of Object.keys(variant.options)) {
        if (!nameSet.has(key)) {
          throw new BadRequestException(
            `variant ${variant.id || variant.sku} has unknown option "${key}"`,
          );
        }
      }
      for (const option of options) {
        const value = variant.options[option.name];
        if (value && !option.values.includes(value)) {
          throw new BadRequestException(
            `variant ${variant.id || variant.sku}: "${value}" is not a valid ${option.name}`,
          );
        }
      }
    }
  }

  const ids = new Set<string>();
  const skus = new Set<string>();
  const fingerprints = new Set<string>();

  for (const variant of variants) {
    if (!variant.id) {
      throw new BadRequestException('each variant requires an id');
    }
    if (!variant.sku) {
      throw new BadRequestException('each variant requires a sku');
    }
    if (ids.has(variant.id)) {
      throw new BadRequestException(`duplicate variant id: ${variant.id}`);
    }
    if (skus.has(variant.sku)) {
      throw new BadRequestException(`duplicate variant sku: ${variant.sku}`);
    }
    ids.add(variant.id);
    skus.add(variant.sku);

    if (variant.price.selling < 0 || !Number.isFinite(variant.price.selling)) {
      throw new BadRequestException(
        `variant ${variant.id}: selling price must be a non-negative number`,
      );
    }
    if (
      variant.price.original != null &&
      variant.price.original < variant.price.selling
    ) {
      throw new BadRequestException(
        `variant ${variant.id}: original price must be >= selling price`,
      );
    }
    if (variant.stock < 0 || !Number.isInteger(variant.stock)) {
      throw new BadRequestException(
        `variant ${variant.id}: stock must be a non-negative integer`,
      );
    }

    const fp = optionFingerprint(variant.options);
    if (fingerprints.has(fp)) {
      throw new BadRequestException(
        `duplicate option combination: ${formatVariantLabel(variant)}`,
      );
    }
    fingerprints.add(fp);
  }

  return {
    productType,
    options: productType === 'simple' ? [] : options,
    variants: variants.map((v) => ({
      ...v,
      size: findOptionValue(v.options, SIZE_KEYS),
      color: findOptionValue(v.options, COLOUR_KEYS),
    })),
  };
}

export function buildProductId(slug: string, skuPrefix: string): string {
  const prefix = skuPrefix.trim();
  if (!prefix) return slug;
  const normalized = prefix.replace(/-+$/g, '');
  return `${normalized}-${slug}`;
}

export function buildVariantSku(
  productId: string,
  options: VariantOptions,
  skuPrefix: string,
  fallback = 'default',
): string {
  const base =
    productId.trim() || buildProductId('new', skuPrefix) || 'product';
  const parts = Object.keys(options)
    .sort((a, b) => a.localeCompare(b))
    .map((key) => options[key].replace(/\s+/g, '').slice(0, 3).toUpperCase());
  const suffix = parts.length ? parts.join('-') : fallback.toUpperCase();
  return `${base}-${suffix}`;
}
