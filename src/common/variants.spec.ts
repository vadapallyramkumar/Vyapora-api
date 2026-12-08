import { BadRequestException } from '@nestjs/common';
import {
  buildProductId,
  buildVariantSku,
  normalizeVariant,
  validateProductVariants,
} from './variants';

describe('normalizeVariant', () => {
  it('lifts legacy size/color into options', () => {
    const variant = normalizeVariant({
      id: 'bp-001-ROS-2Y',
      sku: 'bp-001-ROS-2Y',
      size: '2Y',
      color: 'Rose',
      price: { selling: 100, currency: 'INR' },
      stock: 3,
      isActive: true,
    });

    expect(variant.options).toEqual({ Size: '2Y', Colour: 'Rose' });
    expect(variant.size).toBe('2Y');
    expect(variant.color).toBe('Rose');
  });

  it('keeps empty options for simple variants', () => {
    const variant = normalizeVariant({
      id: 'plain-default',
      sku: 'plain-default',
      options: {},
      price: { selling: 50, currency: 'INR' },
      stock: 10,
      isActive: true,
    });
    expect(variant.options).toEqual({});
    expect(variant.size).toBe('');
    expect(variant.color).toBe('');
  });
});

describe('validateProductVariants', () => {
  it('accepts a simple product with one default variant', () => {
    const result = validateProductVariants({
      productType: 'simple',
      options: [],
      variants: [
        {
          id: 'simple-1',
          sku: 'simple-1',
          options: {},
          price: { selling: 499, currency: 'INR' },
          stock: 5,
          isActive: true,
        },
      ],
    });
    expect(result.productType).toBe('simple');
    expect(result.options).toEqual([]);
    expect(result.variants).toHaveLength(1);
  });

  it('rejects duplicate option combinations', () => {
    expect(() =>
      validateProductVariants({
        productType: 'variable',
        options: [{ name: 'Size', values: ['S', 'M'] }],
        variants: [
          {
            id: 'a',
            sku: 'a',
            options: { Size: 'S' },
            price: { selling: 10, currency: 'INR' },
            stock: 1,
            isActive: true,
          },
          {
            id: 'b',
            sku: 'b',
            options: { Size: 'S' },
            price: { selling: 10, currency: 'INR' },
            stock: 1,
            isActive: true,
          },
        ],
      }),
    ).toThrow(BadRequestException);
  });

  it('rejects negative stock and invalid prices', () => {
    expect(() =>
      validateProductVariants({
        productType: 'simple',
        variants: [
          {
            id: 'a',
            sku: 'a',
            options: {},
            price: { selling: -1, currency: 'INR' },
            stock: 1,
            isActive: true,
          },
        ],
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      validateProductVariants({
        productType: 'variable',
        options: [{ name: 'Size', values: ['S'] }],
        variants: [
          {
            id: 'a',
            sku: 'a',
            options: { Size: 'S' },
            price: { selling: 10, original: 5, currency: 'INR' },
            stock: 1,
            isActive: true,
          },
        ],
      }),
    ).toThrow(BadRequestException);
  });

  it('accepts variable products with arbitrary options', () => {
    const result = validateProductVariants({
      productType: 'variable',
      options: [
        { name: 'Material', values: ['Gold', 'Silver'] },
        { name: 'Length', values: ['16"', '18"'] },
      ],
      variants: [
        {
          id: 'v1',
          sku: 'v1',
          options: { Material: 'Gold', Length: '16"' },
          price: { selling: 1200, currency: 'INR' },
          stock: 2,
          isActive: true,
        },
        {
          id: 'v2',
          sku: 'v2',
          options: { Material: 'Silver', Length: '18"' },
          price: { selling: 900, currency: 'INR' },
          stock: 0,
          isActive: true,
        },
      ],
    });
    expect(result.variants).toHaveLength(2);
    expect(result.options.map((o) => o.name)).toEqual(['Material', 'Length']);
  });

  it('accepts omitted original price and keeps it undefined', () => {
    const result = validateProductVariants({
      productType: 'simple',
      variants: [
        {
          id: 'plain',
          sku: 'plain',
          options: {},
          price: { selling: 499, currency: 'INR' },
          stock: 3,
          isActive: true,
        },
      ],
    });
    expect(result.variants[0]?.price.selling).toBe(499);
    expect(result.variants[0]?.price.original).toBeUndefined();
    expect('original' in result.variants[0]!.price).toBe(false);
  });

  it('accepts clearing a previously set original price', () => {
    const withOriginal = normalizeVariant({
      id: 'cleared',
      sku: 'cleared',
      options: {},
      price: { selling: 800, original: 1000, currency: 'INR' },
      stock: 1,
      isActive: true,
    });
    expect(withOriginal.price.original).toBe(1000);

    const cleared = normalizeVariant({
      id: 'cleared',
      sku: 'cleared',
      options: {},
      price: { selling: 800, currency: 'INR' },
      stock: 1,
      isActive: true,
    });
    expect(cleared.price.original).toBeUndefined();
    expect('original' in cleared.price).toBe(false);

    const validated = validateProductVariants({
      productType: 'simple',
      variants: [cleared],
    });
    expect(validated.variants[0]?.price.original).toBeUndefined();
  });

  it('accepts original equal to selling price', () => {
    const result = validateProductVariants({
      productType: 'simple',
      variants: [
        {
          id: 'eq',
          sku: 'eq',
          options: {},
          price: { selling: 500, original: 500, currency: 'INR' },
          stock: 1,
          isActive: true,
        },
      ],
    });
    expect(result.variants[0]?.price.original).toBe(500);
  });
});

describe('sku helpers', () => {
  it('builds product ids from configurable prefix', () => {
    expect(buildProductId('rose-dress', 'bp')).toBe('bp-rose-dress');
    expect(buildProductId('rose-dress', '')).toBe('rose-dress');
    expect(buildProductId('rose-dress', 'shop-')).toBe('shop-rose-dress');
  });

  it('builds variant skus from options', () => {
    expect(
      buildVariantSku('bp-rose', { Colour: 'Rose', Size: '2Y' }, 'bp'),
    ).toBe('bp-rose-ROS-2Y');
  });
});
