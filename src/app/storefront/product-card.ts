import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ProductSummary } from '../../../shared/catalog.mts';
import { formatVnd } from './money';

@Component({
  selector: 'app-product-card',
  imports: [RouterLink],
  templateUrl: './product-card.html',
  styleUrl: './product-card.css',
})
export class ProductCard {
  readonly product = input.required<ProductSummary>();
  protected readonly price = formatVnd;
}
