import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  shippingScopes,
  type CartLine,
  type CartView,
  type ShippingScope,
} from '../../../shared/shop.mts';
import { authMessage } from '../account/access';
import { formatLineTotal, formatVnd } from '../storefront/money';
import { OrderTotals } from './order-totals';
import { ShopApi } from './shop-api';

@Component({
  imports: [RouterLink, OrderTotals],
  templateUrl: './cart-page.html',
  styleUrl: './shop.css',
})
export class CartPage implements OnInit {
  private readonly api = inject(ShopApi);
  protected readonly cart = signal<CartView | null>(null);
  protected readonly loading = signal(true);
  protected readonly updating = signal(false);
  protected readonly error = signal('');
  protected readonly scope = signal<ShippingScope | ''>('');
  protected readonly price = formatVnd;
  protected readonly preview = computed(() => {
    const cart = this.cart();
    const delivery = cart?.shipping.find(({ scope }) => scope === this.scope());
    if (!cart || cart.subtotalVnd === null || !delivery) return null;
    return {
      subtotalVnd: cart.subtotalVnd,
      shippingFeeVnd: delivery.feeVnd,
      discountVnd: 0,
      totalVnd: cart.subtotalVnd + delivery.feeVnd,
    };
  });

  ngOnInit() {
    void this.load();
  }

  protected async load() {
    this.loading.set(true);
    this.error.set('');
    try {
      this.cart.set(await this.api.cart());
    } catch (error) {
      this.error.set(authMessage(error));
    } finally {
      this.loading.set(false);
    }
  }

  protected readonly lineTotal = formatLineTotal;

  protected chooseScope(value: string) {
    this.scope.set(shippingScopes.find((scope) => scope === value) ?? '');
  }

  protected change(item: CartLine, delta: number) {
    return this.update(() =>
      this.api.update({
        slug: item.slug,
        quantity: Math.min(item.available, item.quantity + delta),
      }),
    );
  }

  protected remove(item: CartLine) {
    return this.update(() => this.api.remove(item.slug));
  }

  private async update(action: () => Promise<CartView>) {
    if (this.updating()) return;
    this.updating.set(true);
    this.error.set('');
    try {
      this.cart.set(await action());
    } catch (error) {
      await this.load();
      this.error.set(authMessage(error));
    } finally {
      this.updating.set(false);
    }
  }
}
