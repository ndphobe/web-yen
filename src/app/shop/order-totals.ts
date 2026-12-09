import { Component, input } from '@angular/core';
import type { OrderTotals as Totals } from '../../../shared/shop.mts';
import { formatVnd } from '../storefront/money';

@Component({
  selector: 'app-order-totals',
  styleUrl: './shop.css',
  template: `
    @let totals = amounts();
    <dl class="totals">
      <div>
        <dt>Tiền sản phẩm</dt>
        <dd>{{ price(totals.subtotalVnd) }}</dd>
      </div>
      <div>
        <dt>Phí giao hàng</dt>
        <dd>{{ price(totals.shippingFeeVnd) }}</dd>
      </div>
      @if (totals.discountVnd > 0) {
        <div>
          <dt>Giảm giá{{ totals.discountCode ? ' (' + totals.discountCode + ')' : '' }}</dt>
          <dd>{{ price(-totals.discountVnd) }}</dd>
        </div>
      }
      <div class="total">
        <dt>Tổng thanh toán</dt>
        <dd>{{ price(totals.totalVnd) }}</dd>
      </div>
    </dl>
  `,
})
export class OrderTotals {
  readonly amounts = input.required<Totals>();
  protected readonly price = formatVnd;
}
