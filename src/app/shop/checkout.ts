import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type {
  CartLine,
  CheckoutQuote,
  DeliveryAddress,
  PurchaseItem,
} from '../../../shared/shop.mts';
import { type AccountUser, authMessage, type SavedAddress } from '../account/access';
import { formatLineTotal } from '../storefront/money';
import { OrderTotals } from './order-totals';
import { ShopApi } from './shop-api';

@Component({
  imports: [FormsModule, RouterLink, OrderTotals],
  templateUrl: './checkout.html',
  styleUrl: './shop.css',
})
export class Checkout implements OnInit {
  private readonly api = inject(ShopApi);
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private item?: PurchaseItem;
  private key?: string;
  protected readonly items = signal<CartLine[]>([]);
  protected readonly quote = signal<CheckoutQuote | null>(null);
  protected readonly addresses = signal<SavedAddress[]>([]);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected draft: DeliveryAddress = {
    recipientName: '',
    phone: '',
    email: '',
    province: '',
    district: '',
    ward: '',
    streetAddress: '',
    note: '',
  };

  async ngOnInit() {
    try {
      await this.loadItems();
      if (!this.items().length) return;
      const user = await firstValueFrom(
        this.http.get<AccountUser | null>('/api/auth/me', { transferCache: false }),
      );
      if (user) {
        this.draft.recipientName = user.fullName;
        this.draft.phone = user.phone ?? '';
        this.draft.email = user.email;
        this.addresses.set(
          await firstValueFrom(
            this.http.get<SavedAddress[]>('/api/account/addresses', { transferCache: false }),
          ),
        );
      }
    } catch (error) {
      this.error.set(authMessage(error));
    } finally {
      this.loading.set(false);
    }
  }

  private async loadItems() {
    const params = this.route.snapshot.queryParamMap;
    if (!params.has('product') && !params.has('quantity')) {
      const cart = await this.api.cart();
      if (cart.items.length > 0 && !cart.checkoutReady) {
        this.error.set('Hãy kiểm tra lại số lượng và tồn kho trong giỏ hàng.');
        return;
      }
      this.items.set(cart.items);
      return;
    }

    const slug = params.get('product');
    const quantity = Number(params.get('quantity'));
    if (
      !slug ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 2147483647
    ) {
      this.error.set('Liên kết mua ngay chưa hợp lệ. Hãy mở lại trang sản phẩm.');
      return;
    }
    this.item = { slug, quantity };
    const result = await this.api.product(slug);
    if (result.status !== 'ok' || result.value.quantity < quantity) {
      this.error.set('Sản phẩm không còn đủ số lượng. Hãy kiểm tra lại trang sản phẩm.');
      return;
    }
    const { name, priceVnd, weightGrams, quantity: available } = result.value;
    this.items.set([{ slug, quantity, name, unitPriceVnd: priceVnd, weightGrams, available }]);
  }

  protected readonly linePrice = formatLineTotal;

  protected useAddress(id: string) {
    const address = this.addresses().find((item) => item.id === id);
    if (!address) return;
    const { recipientName, phone, province, district, ward, streetAddress } = address;
    this.draft = { ...this.draft, recipientName, phone, province, district, ward, streetAddress };
    this.quote.set(null);
  }

  protected async refreshQuote() {
    const province = this.draft.province.trim();
    if (!province) {
      this.error.set('Nhập tỉnh/thành để tính phí giao hàng.');
      return;
    }
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.quote.set(null);
    try {
      const quote = await this.api.quote(province, this.item);
      if (this.draft.province.trim() === province) {
        this.quote.set(quote);
        this.items.set(quote.items);
      }
    } catch (error) {
      this.error.set(authMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async place(form: NgForm) {
    if (this.busy()) return;
    this.error.set('');
    if (form.invalid) {
      this.error.set('Hãy kiểm tra họ tên, số điện thoại và địa chỉ giao hàng.');
      form.control.markAllAsTouched();
      return;
    }
    const quote = this.quote();
    if (!quote) {
      this.error.set('Xem phí giao và tổng tiền trước khi đặt hàng.');
      return;
    }
    this.busy.set(true);
    try {
      this.key ??= globalThis.crypto.randomUUID();
      const { code } = await this.api.place({
        ...this.draft,
        item: this.item,
        quoteId: quote.quoteId,
        checkoutKey: this.key,
      });
      await this.router.navigate(['/don-hang', code]);
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 409) this.quote.set(null);
      this.error.set(authMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}
