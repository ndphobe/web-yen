import { and, asc, count, desc, eq, gte, inArray, like, lte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { categories, inventory, productImages, products } from '../../db/schema.mts';
import {
  catalogSorts,
  type CatalogImage,
  type CatalogResult,
  type CatalogSource,
} from '../../shared/catalog.mts';
import { db } from '../database.mts';

const pageSize = 8;
const slugInput = z
  .string()
  .max(150)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const numericInput = z
  .string()
  .regex(/^\d{1,10}$/)
  .transform(Number);
const priceInput = numericInput.pipe(z.number().int().min(0).max(2147483647));
const catalogInput = z
  .object({
    q: z.string().normalize().trim().max(100).default(''),
    category: slugInput.or(z.literal('')).default(''),
    min: priceInput.or(z.literal('').transform(() => undefined)).optional(),
    max: priceInput.or(z.literal('').transform(() => undefined)).optional(),
    sort: z.enum(catalogSorts).default('featured'),
    page: numericInput
      .pipe(z.number().int().min(1).max(10000))
      .optional()
      .transform((page) => page ?? 1),
  })
  .refine(({ min, max }) => min === undefined || max === undefined || min <= max);

const photos: Record<string, { file: string; alt: string }> = {
  'yen-tho': { file: 'yen-tho', alt: 'Tổ yến thô trên đĩa gốm' },
  'yen-tinh-che': { file: 'yen-tinh-che', alt: 'Tai yến tinh chế trên đĩa gốm' },
  'yen-rut-long': { file: 'yen-rut-long', alt: 'Tổ yến rút lông giữ dáng tai' },
  'yen-chung-san': { file: 'yen-chung-san', alt: 'Hũ thủy tinh đựng yến chưng' },
  'set-qua-tang': { file: 'set-qua-tang', alt: 'Hộp quà yến chưng màu trắng ngà' },
};

function illustration(slug: string): CatalogImage {
  const photo = Object.hasOwn(photos, slug)
    ? photos[slug]
    : { file: 'yen-thu-thuy', alt: 'Tổ yến và hũ chưng trên nền đá sáng' };
  return {
    url: `/images/storefront/${photo.file}.webp`,
    alt: `Ảnh minh họa ${photo.alt.toLocaleLowerCase('vi')}`,
    illustration: true,
  };
}

function bareVietnamese(text: string): string {
  return text.toLocaleLowerCase('vi').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
}

const vietnameseLetters = 'àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ';
const searchableName = sql<string>`translate(lower(${products.name}), ${vietnameseLetters}, ${bareVietnamese(vietnameseLetters)})`;
const available = and(eq(products.active, true), eq(categories.active, true));

export async function publicProductSlugs() {
  const rows = await db()
    .select({ slug: products.slug })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(available)
    .orderBy(asc(products.slug));
  return rows.map(({ slug }) => slug);
}
const sortBy = {
  featured: [desc(products.featured), desc(products.createdAt), asc(products.slug)],
  'price-asc': [asc(products.priceVnd), asc(products.slug)],
  'price-desc': [desc(products.priceVnd), asc(products.slug)],
  newest: [desc(products.createdAt), asc(products.slug)],
};
const selection = {
  id: products.id,
  slug: products.slug,
  name: products.name,
  description: products.description,
  priceVnd: products.priceVnd,
  weightGrams: products.weightGrams,
  quantity: sql<number>`coalesce(${inventory.quantity}, 0)`,
  category: { slug: categories.slug, name: categories.name },
};

type Database = ReturnType<typeof db>;
type Reader = Pick<Database, 'select'>;

function productRows(reader: Reader) {
  return reader
    .select(selection)
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .leftJoin(inventory, eq(products.id, inventory.productId));
}

type ProductRow = Awaited<ReturnType<typeof productRows>>[number];

function summarize(
  { slug, name, priceVnd, weightGrams, quantity, category }: ProductRow,
  image: CatalogImage,
) {
  return { slug, name, priceVnd, weightGrams, quantity, category, image };
}

async function readCategories(reader: Reader) {
  const rows = await reader
    .select({
      slug: categories.slug,
      name: categories.name,
      description: categories.description,
    })
    .from(categories)
    .where(eq(categories.active, true))
    .orderBy(asc(categories.slug));
  return rows.map((row) => ({ ...row, image: illustration(row.slug) }));
}

export function validImage(url: string): boolean {
  if (/^\/(?![/\\])[^\\\s]*$/.test(url)) return true;
  return URL.canParse(url) && new URL(url).protocol === 'https:';
}

async function readImages(reader: Reader, ids: string[]) {
  const byProduct = new Map<string, CatalogImage[]>();
  if (ids.length === 0) return byProduct;
  const images = await reader
    .select()
    .from(productImages)
    .where(inArray(productImages.productId, ids))
    .orderBy(asc(productImages.position));
  for (const image of images) {
    if (!validImage(image.url)) continue;
    const saved = byProduct.get(image.productId) ?? [];
    saved.push({ url: image.url, alt: image.alt, illustration: false });
    byProduct.set(image.productId, saved);
  }
  return byProduct;
}

async function read<T>(query: () => Promise<T | null>): Promise<CatalogResult<T>> {
  try {
    const value = await query();
    return value === null ? { status: 'missing' } : { status: 'ok', value };
  } catch {
    return { status: 'unavailable' };
  }
}

export const catalog: CatalogSource = {
  home: () =>
    read(async () => {
      const reader = db();
      const [categoryList, featured] = await Promise.all([
        readCategories(reader),
        productRows(reader)
          .where(and(available, eq(products.featured, true)))
          .orderBy(...sortBy.featured)
          .limit(4),
      ]);
      const images = await readImages(
        reader,
        featured.map(({ id }) => id),
      );
      return {
        categories: categoryList,
        featured: featured.map((product) =>
          summarize(product, images.get(product.id)?.[0] ?? illustration(product.category.slug)),
        ),
      };
    }),

  async list(raw) {
    const parsed = catalogInput.safeParse(raw);
    if (!parsed.success) return { status: 'invalid' };
    const query = parsed.data;
    const search = bareVietnamese(query.q).replace(/[\\%_]/g, '\\$&');
    const filters = and(
      available,
      search ? like(searchableName, `%${search}%`) : undefined,
      query.category ? eq(categories.slug, query.category) : undefined,
      query.min === undefined ? undefined : gte(products.priceVnd, query.min),
      query.max === undefined ? undefined : lte(products.priceVnd, query.max),
    );
    return read(() =>
      db().transaction(
        async (tx) => {
          const [categoryList, [{ total }]] = await Promise.all([
            readCategories(tx),
            tx
              .select({ total: count() })
              .from(products)
              .innerJoin(categories, eq(products.categoryId, categories.id))
              .where(filters),
          ]);
          const pageCount = Math.max(1, Math.ceil(total / pageSize));
          const page = Math.min(query.page, pageCount);
          const rows = await productRows(tx)
            .where(filters)
            .orderBy(...sortBy[query.sort])
            .limit(pageSize)
            .offset((page - 1) * pageSize);
          const images = await readImages(
            tx,
            rows.map(({ id }) => id),
          );
          return {
            categories: categoryList,
            products: rows.map((product) =>
              summarize(
                product,
                images.get(product.id)?.[0] ?? illustration(product.category.slug),
              ),
            ),
            query: { ...query, page },
            total,
            pageCount,
          };
        },
        { isolationLevel: 'repeatable read', accessMode: 'read only' },
      ),
    );
  },

  async detail(slug) {
    if (!slugInput.safeParse(slug).success) return { status: 'missing' };
    return read(async () => {
      const reader = db();
      const [product] = await productRows(reader)
        .where(and(available, eq(products.slug, slug)))
        .limit(1);
      if (!product) return null;
      const images = (await readImages(reader, [product.id])).get(product.id) ?? [
        illustration(product.category.slug),
      ];
      return { ...summarize(product, images[0]), description: product.description, images };
    });
  },
};
