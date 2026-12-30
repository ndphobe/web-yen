import { HttpClient } from '@angular/common/http';
import { Component, inject, OnInit, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { shippingScopes, type ShippingScope, type ShippingSetting } from '../../../shared/shop.mts';
import { authMessage } from './access';

const endpoint = '/api/admin/shipping';
const names: Record<ShippingScope, string> = {
  ho_chi_minh_city: 'Giao TP.HCM',
  nationwide: 'Giao các tỉnh/thành còn lại',
};

@Component({
  selector: 'app-admin-shipping',
  template: `
    <section class="management-panel" aria-labelledby="shipping-title">
      <h2 id="shipping-title">Phí giao hàng</h2>
      @if (error()) {
        <p class="management-message" role="alert">{{ error() }}</p>
      }
      @if (notice()) {
        <p role="status">{{ notice() }}</p>
      }
      @if (loaded()) {
        <div class="management-grid">
          @for (scope of scopes; track scope) {
            @let item = settings()[scope];
            <form
              (submit)="
                $event.preventDefault(); save(scope, name.value, fee.valueAsNumber, active.checked)
              "
            >
              <h3>{{ names[scope] }}</h3>
              <label
                >Tên trên trang thanh toán
                <input #name [value]="item?.name ?? names[scope]" maxlength="150" required
              /></label>
              <label
                >Phí giao (₫)
                <input
                  #fee
                  type="number"
                  min="0"
                  max="2147483647"
                  step="1"
                  [value]="item?.feeVnd ?? ''"
                  required
              /></label>
              <label class="management-check"
                ><input #active type="checkbox" [checked]="item?.active ?? true" /> Cho phép giao
                hàng</label
              >
              <div class="management-actions">
                <button class="store-button" type="submit" [disabled]="busy()">Lưu phí giao</button>
              </div>
            </form>
          }
        </div>
      } @else if (busy()) {
        <p role="status">Đang tải phí giao hàng…</p>
      } @else {
        <button class="store-button secondary-action" type="button" (click)="load()">
          Tải lại
        </button>
      }
    </section>
  `,
  styleUrls: ['./account.css', './admin-workspace.css'],
  styles: ':host { display: block; margin-block: 1.5rem; }',
})
export class AdminShipping implements OnInit {
  private readonly http = inject(HttpClient);
  protected readonly scopes = shippingScopes;
  protected readonly names = names;
  protected readonly settings = signal<Partial<Record<ShippingScope, ShippingSetting>>>({});
  protected readonly loaded = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');

  ngOnInit() {
    void this.load();
  }

  protected async load() {
    this.busy.set(true);
    this.error.set('');
    try {
      const settings = await firstValueFrom(
        this.http.get<ShippingSetting[]>(endpoint, { transferCache: false }),
      );
      this.settings.set(Object.fromEntries(settings.map((item) => [item.scope, item])));
      this.loaded.set(true);
    } catch (error) {
      this.error.set(authMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async save(scope: ShippingScope, name: string, feeVnd: number, active: boolean) {
    if (this.busy()) return;
    this.notice.set('');
    this.error.set('');
    if (!name.trim() || !Number.isInteger(feeVnd) || feeVnd < 0 || feeVnd > 2147483647) {
      this.error.set('Nhập tên giao hàng và số tiền hợp lệ.');
      return;
    }
    this.busy.set(true);
    try {
      await firstValueFrom(
        this.http.put<void>(`${endpoint}/${scope}`, { name: name.trim(), feeVnd, active }),
      );
      this.settings.update((settings) => ({
        ...settings,
        [scope]: { scope, name: name.trim(), feeVnd, active },
      }));
      this.notice.set(`Đã lưu phí giao cho ${this.names[scope]}.`);
    } catch (error) {
      this.error.set(authMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}
