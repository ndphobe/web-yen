import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import type { CatalogResult, HomeCatalog } from '../../shared/catalog.mts';
import { ProductCard } from './storefront/product-card';

@Component({
  imports: [RouterLink, ProductCard],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {
  protected readonly catalog = inject(ActivatedRoute).snapshot.data[
    'storefront'
  ] as CatalogResult<HomeCatalog>;
}
