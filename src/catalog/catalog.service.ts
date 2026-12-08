import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  ApiVariant,
  ColorGallery,
  mapCategory,
  mapProduct,
  serializeCare,
  serializeGalleries,
  serializeImages,
  serializeOptions,
  serializeTags,
  serializeVariants,
  type ProductOptionDef,
  type ProductType,
} from '../common/mappers';
import { validateProductVariants } from '../common/variants';
import type {
  CreateCategoryDto,
  CreateProductDto,
  UpdateCategoryDto,
  UpdateProductDto,
} from './dto/catalog-write.dto';

export type CategoryWriteBody = CreateCategoryDto;
export type ProductWriteBody = CreateProductDto;

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async listCategories(opts: { includeInactive?: boolean } = {}) {
    const rows = await this.prisma.category.findMany({
      where: opts.includeInactive ? undefined : { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
    return rows.map(mapCategory);
  }

  async getCategoryBySlug(slug: string) {
    return this.prisma.category.findFirst({
      where: { OR: [{ slug }, { id: slug }] },
    });
  }

  async listProducts(
    query: {
      category?: string;
      featured?: boolean;
      isNew?: boolean;
      tag?: string;
      q?: string;
      page?: number;
      limit?: number;
      isActive?: boolean;
    },
    opts: { includeInactive?: boolean } = {},
  ) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 24));
    const where: Prisma.ProductWhereInput = {};

    if (!opts.includeInactive) {
      where.isActive = true;
    } else if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }

    if (query.featured !== undefined) where.featured = query.featured;
    if (query.isNew !== undefined) where.isNew = query.isNew;

    if (query.category) {
      const cat = await this.getCategoryBySlug(query.category);
      if (cat?.filter === 'bestseller') {
        where.featured = true;
      } else if (cat?.filter === 'readyToDispatch') {
        where.tags = { contains: 'ready-to-dispatch' };
      } else if (cat?.filter === 'budgetFriendly') {
        where.tags = { contains: 'budget-friendly' };
      } else if (cat) {
        const categoryIds = await this.collectSelfAndDescendantIds(cat.id);
        where.categoryId = { in: categoryIds };
      } else {
        where.categoryId = query.category;
      }
    }

    if (query.tag) {
      where.tags = { contains: query.tag };
    }

    if (query.q) {
      const q = query.q;
      where.OR = [
        { name: { contains: q } },
        { description: { contains: q } },
        { id: { contains: q } },
        { slug: { contains: q } },
      ];
    }

    const [total, rows] = await Promise.all([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return {
      data: rows.map((r) => mapProduct(r, Boolean(opts.includeInactive))),
      meta: { page, limit, total },
    };
  }

  async getProductBySlug(slug: string, includeInactive = false) {
    const row = await this.prisma.product.findUnique({ where: { slug } });
    if (!row || (!includeInactive && !row.isActive)) {
      throw new NotFoundException('Product not found');
    }
    return mapProduct(row, includeInactive);
  }

  async getProductById(id: string) {
    const row = await this.prisma.product.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Product not found');
    return mapProduct(row, true);
  }

  async createCategory(body: CategoryWriteBody) {
    this.assertCategoryFilter(body.filter);
    if (!body.slug?.trim() || !body.name?.trim() || !body.image?.trim()) {
      throw new BadRequestException('slug, name, and image are required');
    }
    const id = body.id ?? body.slug;
    const parentId = this.normalizeParentId(body.parentId);
    if (parentId === id) {
      throw new BadRequestException('Category cannot be its own parent');
    }
    await this.assertParentExists(parentId);

    try {
      const row = await this.prisma.category.create({
        data: {
          id,
          slug: body.slug,
          name: body.name,
          image: body.image,
          description: body.description ?? '',
          sortOrder: body.sortOrder ?? 0,
          isActive: body.isActive ?? true,
          filter: body.filter ?? null,
          parentId,
        },
      });
      return mapCategory(row);
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new ConflictException('Category id or slug already exists');
      }
      throw e;
    }
  }

  async updateCategory(id: string, body: UpdateCategoryDto) {
    this.assertCategoryFilter(body.filter);
    this.assertNonEmptyString(body.slug, 'slug');
    this.assertNonEmptyString(body.name, 'name');
    this.assertNonEmptyString(body.image, 'image');

    const existing = await this.prisma.category.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Category not found');

    let nextParentId: string | null | undefined;
    if (body.parentId !== undefined) {
      nextParentId = this.normalizeParentId(body.parentId);
      if (nextParentId === id) {
        throw new BadRequestException('Category cannot be its own parent');
      }
      await this.assertParentExists(nextParentId);
      if (nextParentId) {
        const descendantIds = await this.collectDescendantIds(id);
        if (descendantIds.includes(nextParentId)) {
          throw new BadRequestException(
            'Cannot set a descendant category as parent (circular relationship)',
          );
        }
      }
    }

    try {
      const row = await this.prisma.category.update({
        where: { id },
        data: {
          ...(body.slug !== undefined ? { slug: body.slug.trim() } : {}),
          ...(body.name !== undefined ? { name: body.name.trim() } : {}),
          ...(body.image !== undefined ? { image: body.image.trim() } : {}),
          ...(body.description !== undefined
            ? { description: body.description }
            : {}),
          ...(body.sortOrder !== undefined
            ? { sortOrder: body.sortOrder }
            : {}),
          ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
          ...(body.filter !== undefined ? { filter: body.filter } : {}),
          ...(nextParentId !== undefined ? { parentId: nextParentId } : {}),
        },
      });
      return mapCategory(row);
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new ConflictException('Category slug already exists');
      }
      throw e;
    }
  }

  async deleteCategory(id: string) {
    const existing = await this.prisma.category.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Category not found');

    const childCount = await this.prisma.category.count({
      where: { parentId: id },
    });
    if (childCount > 0) {
      throw new ConflictException(
        'Category has subcategories; reassign or delete them first',
      );
    }

    const productCount = await this.prisma.product.count({
      where: { categoryId: id },
    });
    if (productCount > 0) {
      throw new ConflictException(
        'Category has products; reassign or delete them first',
      );
    }

    await this.prisma.category.delete({ where: { id } });
  }

  async createProduct(body: CreateProductDto) {
    const normalized = this.normalizeProductWrite(body);
    const id = body.id ?? body.slug;
    const category = await this.prisma.category.findUnique({
      where: { id: normalized.categoryId },
    });
    if (!category) {
      throw new BadRequestException(
        `Unknown categoryId ${normalized.categoryId}`,
      );
    }

    try {
      const row = await this.prisma.product.create({
        data: this.toProductData(normalized, id),
      });
      return mapProduct(row, true);
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new ConflictException('Product id or slug already exists');
      }
      throw e;
    }
  }

  async updateProduct(id: string, body: UpdateProductDto) {
    const existing = await this.prisma.product.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Product not found');

    if (body.categoryId) {
      const category = await this.prisma.category.findUnique({
        where: { id: body.categoryId },
      });
      if (!category) {
        throw new BadRequestException(`Unknown categoryId ${body.categoryId}`);
      }
    }

    const merged = {
      slug: body.slug ?? existing.slug,
      name: body.name ?? existing.name,
      categoryId: body.categoryId ?? existing.categoryId,
      subcategory:
        body.subcategory !== undefined
          ? body.subcategory
          : existing.subcategory,
      description: body.description ?? existing.description,
      fabric: body.fabric !== undefined ? body.fabric : existing.fabric,
      care: body.care ?? (JSON.parse(existing.care || '[]') as string[]),
      images: body.images ?? (JSON.parse(existing.images || '[]') as string[]),
      colorGalleries:
        body.colorGalleries ??
        (JSON.parse(existing.colorGalleries || '[]') as ColorGallery[]),
      productType:
        body.productType ??
        (existing.productType as ProductType | undefined) ??
        undefined,
      options:
        body.options ??
        (JSON.parse(existing.options || '[]') as ProductOptionDef[]),
      variants:
        body.variants ??
        (JSON.parse(existing.variants || '[]') as unknown[]),
      isNew: body.isNew ?? existing.isNew,
      featured: body.featured ?? existing.featured,
      isActive: body.isActive ?? existing.isActive,
      rating: body.rating !== undefined ? body.rating : existing.rating,
      reviewsCount:
        body.reviewsCount !== undefined
          ? body.reviewsCount
          : existing.reviewsCount,
      tags: body.tags ?? (JSON.parse(existing.tags || '[]') as string[]),
    };

    const normalized = this.normalizeProductWrite(
      merged as Parameters<CatalogService['normalizeProductWrite']>[0],
    );

    try {
      const row = await this.prisma.product.update({
        where: { id },
        data: this.toProductData(normalized, id),
      });
      return mapProduct(row, true);
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new ConflictException('Product slug already exists');
      }
      throw e;
    }
  }

  async deleteProduct(id: string) {
    try {
      await this.prisma.product.delete({ where: { id } });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2025'
      ) {
        throw new NotFoundException('Product not found');
      }
      throw e;
    }
  }

  /** Exposed for unit tests — collects a category and all descendants. */
  async collectSelfAndDescendantIds(categoryId: string): Promise<string[]> {
    const descendants = await this.collectDescendantIds(categoryId);
    return [categoryId, ...descendants];
  }

  private async collectDescendantIds(categoryId: string): Promise<string[]> {
    const rows = await this.prisma.category.findMany({
      select: { id: true, parentId: true },
    });
    const byParent = new Map<string | null, string[]>();
    for (const row of rows) {
      const key = row.parentId;
      const list = byParent.get(key) ?? [];
      list.push(row.id);
      byParent.set(key, list);
    }

    const result: string[] = [];
    const stack = [...(byParent.get(categoryId) ?? [])];
    while (stack.length) {
      const id = stack.pop()!;
      result.push(id);
      const children = byParent.get(id);
      if (children?.length) stack.push(...children);
    }
    return result;
  }

  private normalizeParentId(parentId?: string | null): string | null {
    if (parentId == null || parentId === '') return null;
    return parentId.trim();
  }

  private async assertParentExists(parentId: string | null) {
    if (!parentId) return;
    const parent = await this.prisma.category.findUnique({
      where: { id: parentId },
    });
    if (!parent) {
      throw new BadRequestException(`Unknown parentId ${parentId}`);
    }
  }

  private toProductData(
    body: ProductWriteBody & {
      productType: ProductType;
      options: ProductOptionDef[];
      variants: ApiVariant[];
    },
    id: string,
  ) {
    return {
      id,
      slug: body.slug,
      name: body.name,
      categoryId: body.categoryId,
      subcategory: body.subcategory ?? null,
      description: body.description,
      fabric: body.fabric ?? null,
      care: serializeCare(body.care ?? []),
      images: serializeImages(body.images),
      colorGalleries: serializeGalleries(body.colorGalleries ?? []),
      productType: body.productType,
      options: serializeOptions(body.options),
      variants: serializeVariants(body.variants),
      isNew: body.isNew ?? false,
      featured: body.featured ?? false,
      isActive: body.isActive ?? true,
      rating: body.rating ?? null,
      reviewsCount: body.reviewsCount ?? null,
      tags: serializeTags(body.tags ?? []),
    };
  }

  private assertNonEmptyString(value: string | undefined, field: string) {
    if (value === undefined) return;
    if (typeof value !== 'string' || !value.trim()) {
      throw new BadRequestException(`${field} must be a non-empty string`);
    }
  }

  private assertCategoryFilter(filter?: string | null) {
    if (filter == null || filter === '') return;
    const allowed = ['budgetFriendly', 'readyToDispatch', 'bestseller'];
    if (!allowed.includes(filter)) {
      throw new BadRequestException(
        `filter must be one of: ${allowed.join(', ')}`,
      );
    }
  }

  private normalizeProductWrite(
    body: Pick<ProductWriteBody, 'slug' | 'name' | 'categoryId' | 'images'> &
      Partial<ProductWriteBody> & {
        productType?: ProductType;
        options?: ProductOptionDef[];
        variants?: unknown;
      },
  ) {
    if (!body.slug?.trim() || !body.name?.trim() || !body.categoryId?.trim()) {
      throw new BadRequestException('slug, name, and categoryId are required');
    }
    if (!body.images?.length) {
      throw new BadRequestException('images must include at least one URL');
    }

    const validated = validateProductVariants({
      productType: body.productType,
      options: body.options,
      variants: body.variants,
    });

    return {
      ...body,
      slug: body.slug,
      name: body.name,
      categoryId: body.categoryId,
      images: body.images,
      productType: validated.productType,
      options: validated.options,
      variants: validated.variants,
    } as ProductWriteBody & {
      productType: ProductType;
      options: ProductOptionDef[];
      variants: ApiVariant[];
    };
  }
}
