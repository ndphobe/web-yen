import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type {
  CartView,
  CheckoutQuote,
  OrderSummary,
  OrderView,
  OrderState,
  PaymentDecision,
  PaymentReview,
  PlaceOrder,
  PurchaseItem,
} from '../../../shared/shop.mts';
import type { CatalogResult, ProductDetail } from '../../../shared/catalog.mts';

@Injectable({ providedIn: 'root' })
export class ShopApi {
  private readonly http = inject(HttpClient);

  cart() {
    return firstValueFrom(this.http.get<CartView>('/api/shop/cart', { transferCache: false }));
  }

  add(item: PurchaseItem) {
    return firstValueFrom(this.http.post<CartView>('/api/shop/cart', item));
  }

  update({ slug, quantity }: PurchaseItem) {
    return firstValueFrom(
      this.http.patch<CartView>(`/api/shop/cart/${encodeURIComponent(slug)}`, { quantity }),
    );
  }

  remove(slug: string) {
    return firstValueFrom(this.http.delete<CartView>(`/api/shop/cart/${encodeURIComponent(slug)}`));
  }

  product(slug: string) {
    return firstValueFrom(
      this.http.get<CatalogResult<ProductDetail>>(
        `/api/catalog/products/${encodeURIComponent(slug)}`,
      ),
    );
  }

  quote(province: string, item?: PurchaseItem, discountCode?: string) {
    return firstValueFrom(
      this.http.post<CheckoutQuote>('/api/shop/quote', { province, item, discountCode }),
    );
  }

  place(order: PlaceOrder) {
    return firstValueFrom(this.http.post<{ code: string }>('/api/shop/orders', order));
  }

  orders() {
    return firstValueFrom(
      this.http.get<OrderSummary[]>('/api/shop/orders', { transferCache: false }),
    );
  }

  order(code: string) {
    return firstValueFrom(
      this.http.get<OrderView>(`/api/shop/orders/${encodeURIComponent(code)}`, {
        transferCache: false,
      }),
    );
  }

  reportPayment(code: string) {
    return firstValueFrom(
      this.http.post<OrderView>(`/api/shop/orders/${encodeURIComponent(code)}/payment-report`, {}),
    );
  }

  paymentQueue() {
    return firstValueFrom(
      this.http.get<PaymentReview[]>('/api/admin/payments', { transferCache: false }),
    );
  }

  reviewPayment(code: string, decision: PaymentDecision) {
    return firstValueFrom(
      this.http.patch<{ status: OrderState }>(`/api/admin/payments/${encodeURIComponent(code)}`, {
        decision,
      }),
    );
  }
}
