import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import {
  inject,
  Injectable,
  makeStateKey,
  REQUEST,
  REQUEST_CONTEXT,
  RESPONSE_INIT,
  TransferState,
} from '@angular/core';
import type { ResolveFn } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  catalogStatus,
  type CatalogPage,
  type CatalogResult,
  type HomeCatalog,
  type ProductDetail,
  type StorefrontContext,
} from '../../../shared/catalog.mts';

@Injectable({ providedIn: 'root' })
class CatalogClient {
  private readonly http = inject(HttpClient);
  private readonly state = inject(TransferState);
  private readonly context = inject(REQUEST_CONTEXT, {
    optional: true,
  }) as StorefrontContext | null;
  private readonly response = inject(RESPONSE_INIT, { optional: true });
  private readonly request = inject(REQUEST, { optional: true });

  home() {
    return this.load<HomeCatalog>('home', () => this.context?.catalog.home());
  }

  async list(query: Record<string, string | string[]>) {
    const params = new HttpParams({ fromObject: query });
    const result = await this.load<CatalogPage>(
      'products',
      () => this.context?.catalog.list(query),
      params,
    );
    if (this.response && result.status === 'ok') {
      const { q, min, max, sort } = result.value.query;
      if (
        q ||
        min !== undefined ||
        max !== undefined ||
        sort !== 'featured' ||
        !result.value.total
      ) {
        const headers = new Headers(this.response.headers);
        headers.set('X-Robots-Tag', 'noindex, follow');
        this.response.headers = headers;
      }
    }
    return result;
  }

  detail(slug: string) {
    return this.load<ProductDetail>(`products/${encodeURIComponent(slug)}`, () =>
      this.context?.catalog.detail(slug),
    );
  }

  private async load<T>(
    path: string,
    read: () => Promise<CatalogResult<T>> | undefined,
    params?: HttpParams,
  ): Promise<CatalogResult<T>> {
    const key = makeStateKey<CatalogResult<T>>(`catalog:${path}?${params?.toString() ?? ''}`);
    if (this.state.hasKey(key)) {
      const result = this.state.get(key, { status: 'unavailable' });
      this.state.remove(key);
      return result;
    }

    const onServer = read();
    if (onServer) {
      const result = await onServer;
      this.state.set(key, result);
      if (this.response) {
        this.response.status = catalogStatus[result.status];
        const headers = new Headers(this.response.headers);
        headers.set('Cache-Control', 'no-store');
        this.response.headers = headers;
      }
      return result;
    }
    if (this.request) return { status: 'unavailable' };
    try {
      return await firstValueFrom(
        this.http.get<CatalogResult<T>>(`/api/catalog/${path}`, { params, transferCache: false }),
      );
    } catch (error) {
      if (error instanceof HttpErrorResponse) {
        if (error.status === 404) return { status: 'missing' };
        if (error.status === 400) return { status: 'invalid' };
      }
      return { status: 'unavailable' };
    }
  }
}

export const resolveHome: ResolveFn<CatalogResult<HomeCatalog>> = () =>
  inject(CatalogClient).home();
export const resolveCatalog: ResolveFn<CatalogResult<CatalogPage>> = (route) =>
  inject(CatalogClient).list(route.queryParams);
export const resolveProduct: ResolveFn<CatalogResult<ProductDetail>> = (route) =>
  inject(CatalogClient).detail(route.paramMap.get('slug') ?? '');
