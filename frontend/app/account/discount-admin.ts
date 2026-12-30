import { ApprovalDialog } from './approval-dialog';
import { HttpClient } from '@angular/common/http';
import { Component, inject, OnInit, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { DiscountInput, DiscountView } from '../../../shared/discounts.mts';
import { formatOrderDate } from '../shop/order-display';
import { formatVnd } from '../storefront/money';
import { authMessage } from './access';

const endpoint = '/api/admin/discounts';
const vietnamOffsetMs = 7 * 60 * 60 * 1000;

function vietnamTime(iso = new Date().toISOString()) {
  return new Date(Date.parse(iso) + vietnamOffsetMs).toISOString().slice(0, 16);
}

function dateInput(value: string) {
  const offset = value.length === 16 ? ':00+07:00' : '+07:00';
  return new Date(value + offset).toISOString();
}

@Component({
  imports: [ApprovalDialog, ReactiveFormsModule, RouterLink],
  templateUrl: './discount-admin.html',
  styleUrls: ['./account.css', './discount-admin.css'],
})
export class DiscountAdmin implements OnInit {
  private readonly approval = viewChild.required(ApprovalDialog);
  private readonly http = inject(HttpClient);
  protected readonly rows = signal<DiscountView[] | null>(null);
  protected readonly editing = signal<DiscountView | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly price = formatVnd;
  protected readonly date = formatOrderDate;
  protected readonly form = new FormGroup({
    code: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^[a-z0-9_-]{1,32}$/i)],
    }),
    kind: new FormControl<DiscountInput['kind']>('percent', { nonNullable: true }),
    value: new FormControl<number | null>(null, [Validators.required, Validators.min(1)]),
    minimumSubtotalVnd: new FormControl<number | null>(0, [Validators.required, Validators.min(0)]),
    usageLimit: new FormControl<number | null>(null, Validators.min(1)),
    startsAt: new FormControl(vietnamTime(), {
      nonNullable: true,
      validators: Validators.required,
    }),
    endsAt: new FormControl('', { nonNullable: true }),
    active: new FormControl(true, { nonNullable: true }),
  });

  ngOnInit() {
    void this.load();
  }

  protected edit(discount?: DiscountView) {
    this.editing.set(discount ?? null);
    this.error.set('');
    this.notice.set('');
    this.form.reset({
      code: discount?.code ?? '',
      kind: discount?.kind ?? 'percent',
      value: discount?.value ?? null,
      minimumSubtotalVnd: discount?.minimumSubtotalVnd ?? 0,
      usageLimit: discount?.usageLimit ?? null,
      startsAt: vietnamTime(discount?.startsAt),
      endsAt: discount?.endsAt ? vietnamTime(discount.endsAt) : '',
      active: discount?.active ?? true,
    });
  }

  protected async load() {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      this.rows.set(
        await firstValueFrom(this.http.get<DiscountView[]>(endpoint, { transferCache: false })),
      );
    } catch (error) {
      this.error.set(authMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async save() {
    if (this.busy()) return;
    this.notice.set('');
    const raw = this.form.getRawValue();
    if (this.form.invalid || raw.value === null || raw.minimumSubtotalVnd === null) {
      this.error.set('Kiểm tra mã, mức giảm, đơn tối thiểu, lượt dùng và ngày bắt đầu.');
      return;
    }
    if (raw.kind === 'percent' && raw.value > 100) {
      this.error.set('Mức giảm theo phần trăm phải từ 1 đến 100.');
      return;
    }
    if (raw.endsAt && raw.endsAt <= raw.startsAt) {
      this.error.set('Thời gian kết thúc phải sau thời gian bắt đầu.');
      return;
    }
    const input: DiscountInput = {
      ...raw,
      value: raw.value,
      minimumSubtotalVnd: raw.minimumSubtotalVnd,
      startsAt: dateInput(raw.startsAt),
      endsAt: raw.endsAt ? dateInput(raw.endsAt) : null,
    };
    const id = this.editing()?.id;
    this.busy.set(true);
    this.error.set('');
    try {
      const request = id
        ? this.http.put<DiscountView>(`${endpoint}/${id}`, input)
        : this.http.post<DiscountView>(endpoint, input);
      const saved = await firstValueFrom(request);
      this.edit();
      this.notice.set(`Đã lưu mã ${saved.code}.`);
    } catch (error) {
      this.error.set(authMessage(error));
      return;
    } finally {
      this.busy.set(false);
    }
    await this.load();
  }

  protected async remove(discount: DiscountView) {
    if (this.busy()) return;
    const accepted = await this.approval().ask({
      title: 'Xóa mã giảm giá',
      detail: `Khách sẽ không thể áp dụng mã ${discount.code} cho đơn mới. Các đơn cũ vẫn lưu số tiền đã giảm.`,
      action: 'Xóa mã',
      destructive: true,
    });
    if (!accepted || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      await firstValueFrom(this.http.delete<void>(`${endpoint}/${discount.id}`));
      if (this.editing()?.id === discount.id) this.edit();
      this.notice.set(`Đã xóa mã ${discount.code}.`);
    } catch (error) {
      this.error.set(authMessage(error));
      return;
    } finally {
      this.busy.set(false);
    }
    await this.load();
  }
}
