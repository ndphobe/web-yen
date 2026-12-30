import { ApprovalDialog } from './approval-dialog';
import { Component, inject, OnInit, signal, viewChild } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { fulfillmentActions } from '../../../shared/admin.mts';
import {
  orderStates,
  type OrderState,
  type OrderSummary,
  type OrderView,
} from '../../../shared/shop.mts';
import { formatOrderDate, orderLabel } from '../shop/order-display';
import { OrderTotals } from '../shop/order-totals';
import { formatLineTotal, formatVnd } from '../storefront/money';
import { authMessage } from './access';
import { AdminApi } from './admin-api';

@Component({
  imports: [ApprovalDialog, ReactiveFormsModule, RouterLink, OrderTotals],
  templateUrl: './admin-orders.html',
  styleUrls: ['./account.css', './admin-workspace.css'],
})
export class AdminOrders implements OnInit {
  private readonly approval = viewChild.required(ApprovalDialog);
  private readonly api = inject(AdminApi);
  protected readonly entries = signal<OrderSummary[]>([]);
  protected readonly detail = signal<OrderView | null>(null);
  protected readonly page = signal(1);
  protected readonly more = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly statusFilter = new FormControl<OrderState | ''>('', { nonNullable: true });
  protected readonly search = new FormControl('', { nonNullable: true });
  private filters: { q: string; status: OrderState | '' } = { q: '', status: '' };
  protected readonly states = orderStates;
  protected readonly labels = orderLabel;
  protected readonly actions = fulfillmentActions;
  protected readonly price = formatVnd;
  protected readonly lineTotal = formatLineTotal;
  protected readonly date = formatOrderDate;

  ngOnInit() {
    void this.load();
  }

  protected find() {
    this.filters = { q: this.search.value.trim(), status: this.statusFilter.value };
    void this.load(1);
  }

  protected async load(page = this.page()) {
    await this.run(() => this.read(page));
  }

  protected open(code: string) {
    void this.run(async () => this.detail.set(await this.api.order(code)));
  }

  protected async change(code: string, next: OrderState) {
    if (
      next === 'cancelled' &&
      !(await this.approval().ask({
        title: 'Hủy đơn hàng',
        detail: `Kiểm tra đơn ${code} chưa nhận tiền trước khi hủy. Số lượng sẽ được trả về tồn kho.`,
        action: 'Hủy đơn và hoàn tồn',
        destructive: true,
      }))
    )
      return;
    void this.run(async () => {
      this.detail.set(await this.api.orderStatus(code, next));
      this.notice.set('Đã cập nhật trạng thái đơn.');
      await this.read(this.page());
    });
  }

  private async read(page: number) {
    const list = await this.api.orders(page, this.filters.q, this.filters.status);
    this.entries.set(list.entries);
    this.more.set(list.more);
    this.page.set(page);
  }

  private async run(task: () => Promise<void>) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      await task();
    } catch (error) {
      this.error.set(authMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}
