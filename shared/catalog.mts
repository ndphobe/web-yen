export interface CatalogImage {
  url: string;
  alt: string;
  illustration: boolean;
}

export interface CategorySummary {
  slug: string;
  name: string;
  description: string;
  image: CatalogImage;
}

export interface ProductSummary {
  slug: string;
  name: string;
  priceVnd: number;
  weightGrams: number;
  quantity: number;
  category: Pick<CategorySummary, 'slug' | 'name'>;
  image: CatalogImage;
}

export interface ProductDetail extends ProductSummary {
  description: string;
  images: CatalogImage[];
}

export interface HomeCatalog {
  categories: CategorySummary[];
  featured: ProductSummary[];
}

export const catalogSorts = ['featured', 'price-asc', 'price-desc', 'newest'] as const;
export type CatalogSort = (typeof catalogSorts)[number];

export interface CatalogQuery {
  q: string;
  category: string;
  min?: number;
  max?: number;
  sort: CatalogSort;
  page: number;
}

export interface CatalogPage {
  categories: CategorySummary[];
  products: ProductSummary[];
  query: CatalogQuery;
  total: number;
  pageCount: number;
}

export type CatalogResult<T> =
  { status: 'ok'; value: T } | { status: 'invalid' | 'missing' | 'unavailable' };

export interface CatalogSource {
  home(): Promise<CatalogResult<HomeCatalog>>;
  list(query: Record<string, unknown>): Promise<CatalogResult<CatalogPage>>;
  detail(slug: string): Promise<CatalogResult<ProductDetail>>;
}

export interface StorefrontContext {
  catalog: CatalogSource;
  origin?: string;
}

export const catalogStatus = { ok: 200, invalid: 400, missing: 404, unavailable: 503 } as const;
