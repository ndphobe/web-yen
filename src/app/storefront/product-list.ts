import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import type { CatalogPage, CatalogQuery, CatalogResult } from '../../../shared/catalog.mts';
import { ProductCard } from './product-card';

function queryParams(
  query: CatalogQuery,
  page: number,
): Record<string, string | number | undefined> {
  return {
    q: query.q || undefined,
    category: query.category || undefined,
    min: query.min,
    max: query.max,
    sort: query.sort === 'featured' ? undefined : query.sort,
    page: page === 1 ? undefined : page,
  };
}

@Component({
  imports: [RouterLink, ProductCard],
  templateUrl: './product-list.html',
  styleUrl: './product-list.css',
})
export class ProductList {
  private readonly router = inject(Router);
  private readonly data = toSignal(inject(ActivatedRoute).data, { requireSync: true });
  protected readonly result = computed(
    () => this.data()['storefront'] as CatalogResult<CatalogPage>,
  );
  protected readonly usesIllustrations = computed(() => {
    const current = this.result();
    return (
      current.status === 'ok' && current.value.products.some(({ image }) => image.illustration)
    );
  });
  protected readonly filterError = signal('');
  protected readonly pageParams = queryParams;
  protected readonly sortOptions = [
    { value: 'featured', label: 'Nổi bật' },
    { value: 'price-asc', label: 'Giá tăng dần' },
    { value: 'price-desc', label: 'Giá giảm dần' },
    { value: 'newest', label: 'Mới nhất' },
  ];

  protected submit(event: Event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget as HTMLFormElement);
    const params = Object.fromEntries(
      Array.from(data, ([key, value]) => [key, String(value).trim()]).filter(([, value]) => value),
    );
    if (params['min'] && params['max'] && Number(params['min']) > Number(params['max'])) {
      this.filterError.set('Giá đến phải bằng hoặc lớn hơn giá từ.');
      return;
    }
    this.filterError.set('');
    if (params['sort'] === 'featured') delete params['sort'];
    void this.router.navigate(['/san-pham'], { queryParams: params });
  }
}
