import { isPlatformBrowser } from '@angular/common';
import {
  Component,
  computed,
  DOCUMENT,
  effect,
  inject,
  linkedSignal,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import type { CatalogResult, ProductDetail } from '../../../shared/catalog.mts';
import { authMessage } from '../account/access';
import { ShopApi } from '../shop/shop-api';
import { formatVnd } from './money';
import { PageSeo } from './page-seo';

const schema = 'https://schema.org';

@Component({
  imports: [RouterLink],
  templateUrl: './product-page.html',
  styleUrls: ['./product-page.css', './cart-confirmation.css'],
})
export class ProductPage {
  private readonly data = toSignal(inject(ActivatedRoute).data, { requireSync: true });
  private readonly document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly title = inject(Title);
  private readonly seo = inject(PageSeo);
  private readonly shop = inject(ShopApi);
  protected readonly result = computed(
    () => this.data()['storefront'] as CatalogResult<ProductDetail>,
  );
  private readonly product = computed(() => {
    const result = this.result();
    return result.status === 'ok' ? result.value : null;
  });
  protected readonly quantity = linkedSignal<number>(() =>
    (this.product()?.quantity ?? 0) > 0 ? 1 : 0,
  );
  protected readonly subtotal = computed(
    () => BigInt(this.product()?.priceVnd ?? 0) * BigInt(this.quantity()),
  );
  protected readonly selected = linkedSignal(() => this.product()?.image);
  protected readonly price = formatVnd;
  protected readonly adding = signal(false);
  protected readonly cartError = linkedSignal({
    source: () => this.product()?.slug,
    computation: () => '',
  });
  protected readonly addedQuantity = signal(0);

  constructor() {
    effect((cleanup) => {
      const product = this.product();
      if (!product) {
        this.title.setTitle(
          this.result().status === 'missing'
            ? 'Không tìm thấy sản phẩm | Thu Thủy'
            : 'Sản phẩm | Thu Thủy',
        );
        return;
      }

      const title = `${product.name} | Yến sào Thu Thủy`;
      this.title.setTitle(title);
      const path = `/san-pham/${encodeURIComponent(product.slug)}`;
      const dispose = this.seo.apply({
        title,
        description: product.description,
        path,
        type: 'product',
        image: product.image.url,
        imageAlt: product.image.alt,
      });
      const origin = this.seo.origin;
      if (!origin) {
        cleanup(dispose);
        return;
      }
      const url = new URL(path, origin).href;

      const structured =
        this.document.getElementById('store-product-schema') ??
        this.document.createElement('script');
      structured.id = 'store-product-schema';
      structured.setAttribute('type', 'application/ld+json');
      structured.textContent = JSON.stringify({
        '@context': schema,
        '@type': 'Product',
        name: product.name,
        description: product.description,
        image: product.images.map(({ url }) => new URL(url, origin).href),
        category: product.category.name,
        weight: { '@type': 'QuantitativeValue', value: product.weightGrams, unitCode: 'GRM' },
        offers: {
          '@type': 'Offer',
          price: product.priceVnd,
          priceCurrency: 'VND',
          availability: `${schema}/${product.quantity > 0 ? 'InStock' : 'OutOfStock'}`,
          url,
        },
      }).replace(/</g, '\\u003c');
      if (!structured.parentNode) this.document.head.appendChild(structured);
      if (this.browser)
        cleanup(() => {
          dispose();
          structured.remove();
        });
    });
  }

  protected updateQuantity(value: number) {
    const limit = this.product()?.quantity ?? 0;
    const adjusted = Number.isFinite(value) ? Math.trunc(value) : 1;
    this.quantity.set(Math.min(limit, Math.max(1, adjusted)));
  }

  protected readQuantity(event: Event) {
    const input = event.target as HTMLInputElement;
    this.updateQuantity(input.valueAsNumber);
    input.value = String(this.quantity());
  }

  protected async addToCart(product: ProductDetail, confirmation: HTMLDialogElement) {
    if (this.adding()) return;
    const quantity = this.quantity();
    this.cartError.set('');
    this.adding.set(true);
    try {
      await this.shop.add({ slug: product.slug, quantity });
      if (confirmation.isConnected && this.product()?.slug === product.slug) {
        this.addedQuantity.set(quantity);
        confirmation.showModal();
      }
    } catch (error) {
      if (this.product()?.slug === product.slug) this.cartError.set(authMessage(error));
    } finally {
      this.adding.set(false);
    }
  }
}
