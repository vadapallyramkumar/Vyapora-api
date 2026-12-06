import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CatalogService } from './catalog.service';

type CategoryRow = {
  id: string;
  slug: string;
  name: string;
  image: string;
  description: string;
  sortOrder: number;
  isActive: boolean;
  filter: string | null;
  parentId: string | null;
};

function categoryRow(
  partial: Partial<CategoryRow> & Pick<CategoryRow, 'id' | 'slug' | 'name'>,
): CategoryRow {
  return {
    image: 'https://cdn.example.com/cat.jpg',
    description: '',
    sortOrder: 0,
    isActive: true,
    filter: null,
    parentId: null,
    ...partial,
  };
}

function mockPrisma(seed: CategoryRow[] = []) {
  let categories = [...seed];
  const products: Array<{ id: string; categoryId: string }> = [];

  const categoryDelete = jest.fn((args: { where: { id: string } }) => {
    categories = categories.filter((c) => c.id !== args.where.id);
    return Promise.resolve(undefined);
  });

  const prisma = {
    category: {
      findMany: jest.fn((args?: { select?: object; where?: object }) => {
        let rows = categories;
        const where = args?.where as
          { isActive?: boolean; parentId?: string } | undefined;
        if (where?.isActive !== undefined) {
          rows = rows.filter((c) => c.isActive === where.isActive);
        }
        if (where?.parentId !== undefined) {
          rows = rows.filter((c) => c.parentId === where.parentId);
        }
        if (args?.select) {
          return Promise.resolve(
            rows.map((c) => ({ id: c.id, parentId: c.parentId })),
          );
        }
        return Promise.resolve(rows);
      }),
      findFirst: jest.fn(
        (args: { where: { OR: Array<Record<string, string>> } }) => {
          const or = args.where.OR;
          return Promise.resolve(
            categories.find((c) =>
              or.some((clause) =>
                Object.entries(clause).every(
                  ([k, v]) => (c as Record<string, unknown>)[k] === v,
                ),
              ),
            ) ?? null,
          );
        },
      ),
      findUnique: jest.fn((args: { where: { id: string } }) => {
        return Promise.resolve(
          categories.find((c) => c.id === args.where.id) ?? null,
        );
      }),
      create: jest.fn((args: { data: CategoryRow }) => {
        const row = { ...args.data };
        categories.push(row);
        return Promise.resolve(row);
      }),
      update: jest.fn(
        (args: { where: { id: string }; data: Partial<CategoryRow> }) => {
          const idx = categories.findIndex((c) => c.id === args.where.id);
          categories[idx] = { ...categories[idx], ...args.data };
          return Promise.resolve(categories[idx]);
        },
      ),
      delete: categoryDelete,
      count: jest.fn((args: { where: { parentId?: string } }) => {
        if (args.where.parentId !== undefined) {
          return Promise.resolve(
            categories.filter((c) => c.parentId === args.where.parentId).length,
          );
        }
        return Promise.resolve(categories.length);
      }),
    },
    product: {
      count: jest.fn(
        (args: { where: { categoryId?: string | { in: string[] } } }) => {
          const { categoryId } = args.where;
          if (typeof categoryId === 'string') {
            return Promise.resolve(
              products.filter((p) => p.categoryId === categoryId).length,
            );
          }
          if (
            categoryId &&
            typeof categoryId === 'object' &&
            'in' in categoryId
          ) {
            return Promise.resolve(
              products.filter((p) => categoryId.in.includes(p.categoryId))
                .length,
            );
          }
          return Promise.resolve(products.length);
        },
      ),
      findMany: jest.fn(
        (args: { where: { categoryId?: string | { in: string[] } } }) => {
          const { categoryId } = args.where;
          let rows = products;
          if (typeof categoryId === 'string') {
            rows = rows.filter((p) => p.categoryId === categoryId);
          } else if (
            categoryId &&
            typeof categoryId === 'object' &&
            'in' in categoryId
          ) {
            rows = rows.filter((p) => categoryId.in.includes(p.categoryId));
          }
          return Promise.resolve(
            rows.map((p) => ({
              id: p.id,
              slug: p.id,
              name: p.id,
              categoryId: p.categoryId,
              subcategory: null,
              description: '',
              fabric: null,
              care: '[]',
              images: '[]',
              colorGalleries: '[]',
              variants: '[]',
              isNew: false,
              featured: false,
              isActive: true,
              rating: null,
              reviewsCount: null,
              tags: '[]',
              createdAt: new Date(),
              updatedAt: new Date(),
            })),
          );
        },
      ),
      _seed: products,
    },
  };

  return {
    ...(prisma as unknown as PrismaService),
    product: { ...prisma.product, _seed: products },
    _categoryDelete: categoryDelete,
  } as PrismaService & {
    product: { _seed: typeof products };
    _categoryDelete: typeof categoryDelete;
  };
}

describe('CatalogService category hierarchy', () => {
  const sarees = categoryRow({ id: 'sarees', slug: 'sarees', name: 'Sarees' });
  const silk = categoryRow({
    id: 'silk-sarees',
    slug: 'silk-sarees',
    name: 'Silk Sarees',
    parentId: 'sarees',
  });
  const cotton = categoryRow({
    id: 'cotton-sarees',
    slug: 'cotton-sarees',
    name: 'Cotton Sarees',
    parentId: 'sarees',
  });
  const softSilk = categoryRow({
    id: 'soft-silk',
    slug: 'soft-silk',
    name: 'Soft Silk',
    parentId: 'silk-sarees',
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('maps parentId on listCategories', async () => {
    const prisma = mockPrisma([sarees, silk]);
    const service = new CatalogService(prisma);
    const list = await service.listCategories();
    expect(list).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'sarees', parentId: null }),
        expect.objectContaining({ id: 'silk-sarees', parentId: 'sarees' }),
      ]),
    );
  });

  it('creates a subcategory when parent exists', async () => {
    const prisma = mockPrisma([sarees]);
    const service = new CatalogService(prisma);
    const created = await service.createCategory({
      slug: 'silk-sarees',
      name: 'Silk Sarees',
      image: 'https://cdn.example.com/silk.jpg',
      parentId: 'sarees',
    });
    expect(created.parentId).toBe('sarees');
  });

  it('rejects unknown parentId', async () => {
    const prisma = mockPrisma([sarees]);
    const service = new CatalogService(prisma);
    await expect(
      service.createCategory({
        slug: 'silk-sarees',
        name: 'Silk Sarees',
        image: 'https://cdn.example.com/silk.jpg',
        parentId: 'missing',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects self as parent on create', async () => {
    const prisma = mockPrisma([]);
    const service = new CatalogService(prisma);
    await expect(
      service.createCategory({
        id: 'sarees',
        slug: 'sarees',
        name: 'Sarees',
        image: 'https://cdn.example.com/sarees.jpg',
        parentId: 'sarees',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects circular parent assignment on update', async () => {
    const prisma = mockPrisma([sarees, silk, softSilk]);
    const service = new CatalogService(prisma);
    await expect(
      service.updateCategory('sarees', { parentId: 'soft-silk' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('allows clearing parentId to become root', async () => {
    const prisma = mockPrisma([sarees, silk]);
    const service = new CatalogService(prisma);
    const updated = await service.updateCategory('silk-sarees', {
      parentId: null,
    });
    expect(updated.parentId).toBeNull();
  });

  it('blocks delete when children exist', async () => {
    const prisma = mockPrisma([sarees, silk]);
    const service = new CatalogService(prisma);
    await expect(service.deleteCategory('sarees')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('blocks delete when products exist', async () => {
    const prisma = mockPrisma([silk]);
    prisma.product._seed.push({
      id: 'p1',
      categoryId: 'silk-sarees',
    });
    const service = new CatalogService(prisma);
    await expect(service.deleteCategory('silk-sarees')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('deletes a leaf category with no products', async () => {
    const prisma = mockPrisma([sarees, silk]);
    const service = new CatalogService(prisma);
    await service.deleteCategory('silk-sarees');
    expect(prisma._categoryDelete).toHaveBeenCalledWith({
      where: { id: 'silk-sarees' },
    });
  });

  it('throws NotFoundException when updating missing category', async () => {
    const prisma = mockPrisma([]);
    const service = new CatalogService(prisma);
    await expect(
      service.updateCategory('missing', { name: 'X' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('collectSelfAndDescendantIds returns self and nested children', async () => {
    const prisma = mockPrisma([sarees, silk, cotton, softSilk]);
    const service = new CatalogService(prisma);
    const ids = await service.collectSelfAndDescendantIds('sarees');
    expect(ids.sort()).toEqual(
      ['sarees', 'silk-sarees', 'cotton-sarees', 'soft-silk'].sort(),
    );
  });

  it('listProducts includes descendant category products when filtering by parent', async () => {
    const prisma = mockPrisma([sarees, silk, cotton]);
    const seeded = prisma.product._seed;
    seeded.push(
      { id: 'p-silk', categoryId: 'silk-sarees' },
      { id: 'p-cotton', categoryId: 'cotton-sarees' },
      { id: 'p-other', categoryId: 'dresses' },
    );
    const service = new CatalogService(prisma);
    const result = await service.listProducts({ category: 'sarees' });
    const ids = result.data.map((p) => p.id).sort();
    expect(ids).toEqual(['p-cotton', 'p-silk']);
    expect(result.meta.total).toBe(2);
  });

  it('listProducts for a leaf category excludes sibling products', async () => {
    const prisma = mockPrisma([sarees, silk, cotton]);
    const seeded = prisma.product._seed;
    seeded.push(
      { id: 'p-silk', categoryId: 'silk-sarees' },
      { id: 'p-cotton', categoryId: 'cotton-sarees' },
    );
    const service = new CatalogService(prisma);
    const result = await service.listProducts({ category: 'silk-sarees' });
    expect(result.data.map((p) => p.id)).toEqual(['p-silk']);
  });
});
