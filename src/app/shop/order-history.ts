import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { OrderSummary } from '../../../shared/shop.mts';
import { authMessage } from '../account/access';
import { formatVnd } from '../storefront/money';
import { formatOrderDate, orderLabel } from './order-display';
import { ShopApi } from './shop-api';

@Component({
  imports: [RouterLink],
  templateUrl: './order-history.html',
  styleUrl: './shop.css',
})
export class OrderHistory implements OnInit {
  private readonly api = inject(ShopApi);
  protected readonly orders = signal<OrderSummary[] | null>(null);
  protected readonly error = signal('');
  protected readonly price = formatVnd;
  protected readonly date = formatOrderDate;
  protected readonly status = orderLabel;

  async ngOnInit() {
    try {
      this.orders.set(await this.api.orders());
    } catch (error) {
      this.error.set(authMessage(error));
    }
  }
}
