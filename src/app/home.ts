import { Component, effect, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import type { CatalogResult, HomeCatalog } from '../../shared/catalog.mts';
import { ProductCard } from './storefront/product-card';
import { PageSeo } from './storefront/page-seo';

@Component({
  imports: [RouterLink, ProductCard],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {
  private readonly seo = inject(PageSeo);
  protected readonly catalog = inject(ActivatedRoute).snapshot.data[
    'storefront'
  ] as CatalogResult<HomeCatalog>;

  constructor() {
    effect((cleanup) =>
      cleanup(
        this.seo.apply({
          title: 'Yến sào Thu Thủy',
          description:
            'Xem yến thô, yến tinh chế, yến chưng và hộp quà tại Yến sào Thu Thủy. Tra cứu quy cách, giá và thông tin giao hàng.',
          path: '/',
        }),
      ),
    );
  }
}
