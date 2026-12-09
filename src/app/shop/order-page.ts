import { afterNextRender, Component, DestroyRef, DOCUMENT, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, from, map, of, startWith, switchMap, tap } from 'rxjs';
import type { OrderView } from '../../../shared/shop.mts';
import { authMessage } from '../account/access';
import { formatLineTotal, formatVnd } from '../storefront/money';
import { formatOrderDate, orderLabel } from './order-display';
import { OrderTotals } from './order-totals';
import { ShopApi } from './shop-api';

type OrderResult =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; order: OrderView };

@Component({
  imports: [RouterLink, OrderTotals],
  templateUrl: './order-page.html',
  styleUrls: ['./shop.css', './order-page.css'],
})
export class OrderPage {
  private readonly api = inject(ShopApi);
  private readonly route = inject(ActivatedRoute);
  private readonly document = inject(DOCUMENT);
  protected readonly invoice = signal(this.route.snapshot.data['invoice'] === true);
  protected readonly updatedOrder = signal<OrderView | null>(null);
  protected readonly paymentBusy = signal(false);
  protected readonly paymentError = signal('');
  protected readonly state = toSignal(
    this.route.paramMap.pipe(
      tap(() => {
        this.updatedOrder.set(null);
        this.paymentError.set('');
      }),
      switchMap((params) =>
        from(this.api.order(params.get('code') ?? '')).pipe(
          map((order): OrderResult => ({ status: 'ready', order })),
          catchError((error: unknown) =>
            of<OrderResult>({ status: 'error', message: authMessage(error) }),
          ),
          startWith<OrderResult>({ status: 'loading' }),
        ),
      ),
    ),
    { requireSync: true },
  );
  protected readonly price = formatVnd;
  protected readonly lineTotal = formatLineTotal;
  protected readonly date = formatOrderDate;
  protected readonly status = orderLabel;
  private refreshingPayment = false;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const timer = setInterval(() => void this.refreshPayment(), 4000);
      destroyRef.onDestroy(() => clearInterval(timer));
    });
  }

  private async refreshPayment() {
    const state = this.state();
    if (this.invoice() || state.status !== 'ready' || this.refreshingPayment || this.paymentBusy())
      return;
    const order = this.updatedOrder() ?? state.order;
    if (
      !order.autoPayment ||
      (order.status !== 'awaiting_payment' && order.status !== 'awaiting_confirmation')
    )
      return;
    this.refreshingPayment = true;
    try {
      const latest = await this.api.order(order.code);
      if (
        this.route.snapshot.paramMap.get('code') === order.code &&
        !this.paymentBusy() &&
        latest.status !== order.status
      ) {
        this.updatedOrder.set(latest);
      }
    } catch {
      // The next check can recover from a temporary connection failure.
    } finally {
      this.refreshingPayment = false;
    }
  }

  protected async reportPayment(code: string) {
    if (this.paymentBusy()) return;
    this.paymentBusy.set(true);
    this.paymentError.set('');
    try {
      const order = await this.api.reportPayment(code);
      if (this.route.snapshot.paramMap.get('code') === code) this.updatedOrder.set(order);
    } catch (error) {
      if (this.route.snapshot.paramMap.get('code') === code)
        this.paymentError.set(authMessage(error));
    } finally {
      this.paymentBusy.set(false);
    }
  }

  protected print() {
    this.document.defaultView?.print();
  }
}
