import { Component, DOCUMENT, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, from, map, of, startWith, switchMap } from 'rxjs';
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
  protected readonly state = toSignal(
    this.route.paramMap.pipe(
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

  protected print() {
    this.document.defaultView?.print();
  }
}
