import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  ElementRef,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type {
  CartLine,
  CheckoutQuote,
  DeliveryAddress,
  PurchaseItem,
} from '../../../shared/shop.mts';
import { deliveryFields } from '../../../shared/delivery-validation.mts';
import { type AccountUser, authMessage, type SavedAddress } from '../account/access';
import { formatLineTotal, formatVnd } from '../storefront/money';
import { AddressPicker, type AddressSelection } from './address-picker';
import { OrderTotals } from './order-totals';
import { ShopApi } from './shop-api';

type DeliveryField = keyof DeliveryAddress;

function deliveryControl(field: DeliveryField) {
  return new FormControl('', {
    nonNullable: true,
    validators: (control) => {
      const error = deliveryFields[field](String(control.value).normalize().trim());
      return error ? { delivery: error } : null;
    },
  });
}

@Component({
  imports: [ReactiveFormsModule, RouterLink, AddressPicker, OrderTotals],
  templateUrl: './checkout.html',
  styleUrls: ['./shop.css', './checkout.css'],
})
export class Checkout implements OnInit {
  private readonly api = inject(ShopApi);
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private item?: PurchaseItem;
  private key?: string;
  protected readonly items = signal<CartLine[]>([]);
  protected readonly quote = signal<CheckoutQuote | null>(null);
  protected readonly discount = new FormControl('', { nonNullable: true });
  protected readonly quoteError = signal('');
  protected readonly discountNotice = signal('');
  private noticeTimer?: ReturnType<typeof setTimeout>;
  protected readonly addresses = signal<SavedAddress[]>([]);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  private readonly formElement = viewChild<ElementRef<HTMLFormElement>>('deliveryFormElement');
  protected readonly deliveryForm = new FormGroup({
    recipientName: deliveryControl('recipientName'),
    phone: deliveryControl('phone'),
    email: deliveryControl('email'),
    province: deliveryControl('province'),
    district: deliveryControl('district'),
    ward: deliveryControl('ward'),
    streetAddress: deliveryControl('streetAddress'),
    note: deliveryControl('note'),
  });
  protected readonly fields: readonly {
    name: DeliveryField;
    label: string;
    type?: 'tel' | 'email';
    autocomplete?: string;
    placeholder?: string;
    hint?: string;
    wide?: boolean;
    optional?: boolean;
    multiline?: boolean;
  }[] = [
    { name: 'recipientName', label: 'Họ tên người nhận', autocomplete: 'shipping name' },
    {
      name: 'phone',
      label: 'Số điện thoại',
      type: 'tel',
      autocomplete: 'shipping tel',
      hint: 'Ví dụ 0912345678 hoặc +84912345678.',
    },
    {
      name: 'email',
      label: 'Email',
      type: 'email',
      autocomplete: 'shipping email',
      placeholder: 'ten@example.com',
      optional: true,
    },
    { name: 'province', label: 'Tỉnh/thành' },
    { name: 'district', label: 'Quận/huyện' },
    { name: 'ward', label: 'Phường/xã' },
    {
      name: 'streetAddress',
      label: 'Địa chỉ cụ thể',
      autocomplete: 'shipping street-address',
      wide: true,
    },
    { name: 'note', label: 'Ghi chú', wide: true, optional: true, multiline: true },
  ];

  constructor() {
    this.destroyRef.onDestroy(() => clearTimeout(this.noticeTimer));
    this.deliveryForm.controls.province.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.quote.set(null);
      this.quoteError.set('');
      this.clearNotice();
    });
    this.discount.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.quote.set(null);
      this.quoteError.set('');
      this.clearNotice();
    });
  }

  async ngOnInit() {
    try {
      await this.loadItems();
      if (!this.items().length) return;
      const user = await firstValueFrom(
        this.http.get<AccountUser | null>('/api/auth/me', { transferCache: false }),
      );
      if (user) {
        this.deliveryForm.patchValue({
          recipientName: user.fullName,
          phone: user.phone ?? '',
          email: user.email,
        });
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

  protected isAddressField(name: DeliveryField): name is keyof AddressSelection {
    return name === 'province' || name === 'district' || name === 'ward';
  }

  protected applyAddress(address: AddressSelection) {
    const { province, district, ward } = this.deliveryForm.controls;
    if (province.value !== address.province) province.setValue(address.province);
    district.setValue(address.district);
    ward.setValue(address.ward);
  }

  protected useAddress(id: string) {
    const address = this.addresses().find((item) => item.id === id);
    if (!address) return;
    const { recipientName, phone, province, district, ward, streetAddress } = address;
    this.deliveryForm.patchValue({ recipientName, phone, province, district, ward, streetAddress });
  }

  protected fieldError(name: DeliveryField): string | undefined {
    const control = this.deliveryForm.controls[name];
    if (control.touched || control.dirty) {
      return control.getError('delivery');
    }
    return undefined;
  }

  private focusField(name: DeliveryField) {
    this.formElement()?.nativeElement.querySelector<HTMLElement>(`[name="${name}"]`)?.focus();
  }

  protected async refreshQuote() {
    if (this.busy()) return;
    const control = this.deliveryForm.controls.province;
    if (control.invalid) {
      control.markAsTouched();
      this.focusField('province');
      return;
    }
    const province = control.value.trim();
    const code = this.discount.value.trim().toUpperCase();
    if (code && !/^[A-Z0-9_-]{1,32}$/.test(code)) {
      this.quoteError.set('Mã giảm giá chỉ dùng chữ, số, dấu gạch ngang hoặc gạch dưới.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.quoteError.set('');
    this.quote.set(null);
    this.clearNotice();
    try {
      const quote = await this.api.quote(province, this.item, code || undefined);
      if (control.value.trim() === province && this.discount.value.trim().toUpperCase() === code) {
        this.quote.set(quote);
        this.items.set(quote.items);
        if (quote.discountCode && !this.destroyRef.destroyed) {
          this.discountNotice.set(
            `Đã áp dụng ${quote.discountCode}. Giảm ${formatVnd(quote.discountVnd)}.`,
          );
          this.noticeTimer = setTimeout(() => this.discountNotice.set(''), 5500);
        }
      }
    } catch (error) {
      if (control.value.trim() === province && this.discount.value.trim().toUpperCase() === code) {
        this.quoteError.set(authMessage(error));
      }
    } finally {
      this.busy.set(false);
    }
  }

  protected removeDiscount() {
    this.discount.setValue('');
    if (this.deliveryForm.controls.province.valid) void this.refreshQuote();
  }

  private clearNotice() {
    clearTimeout(this.noticeTimer);
    this.discountNotice.set('');
  }

  protected async place() {
    if (this.busy()) return;
    this.error.set('');
    if (this.deliveryForm.invalid) {
      this.deliveryForm.markAllAsTouched();
      const firstInvalid = this.fields.find(({ name }) => this.deliveryForm.controls[name].invalid);
      if (firstInvalid) this.focusField(firstInvalid.name);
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
        ...this.deliveryForm.getRawValue(),
        item: this.item,
        discountCode: quote.discountCode,
        quoteId: quote.quoteId,
        checkoutKey: this.key,
      });
      await this.router.navigate(['/don-hang', code]);
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 409) {
        this.quote.set(null);
        this.clearNotice();
        this.quoteError.set(authMessage(error));
      } else {
        this.error.set(authMessage(error));
      }
    } finally {
      this.busy.set(false);
    }
  }
}
