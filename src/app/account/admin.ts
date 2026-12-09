import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { AdminDashboard } from '../../../shared/admin.mts';
import type { PaymentDecision, PaymentReview } from '../../../shared/shop.mts';
import { formatOrderDate } from '../shop/order-display';
import { ShopApi } from '../shop/shop-api';
import { formatVnd } from '../storefront/money';
import { authMessage } from './access';
import { AdminApi } from './admin-api';

@Component({
  imports: [RouterLink],
  styleUrls: ['./account.css', './admin.css'],
  template: `
    <main class="account-shell">
      <h1>Khu vực quản trị</h1>
      <a routerLink="/tai-khoan">Về tài khoản</a>
      <nav class="admin-navigation" aria-label="Quản trị cửa hàng">
        <a class="store-link" routerLink="/admin/san-pham">Sản phẩm và danh mục</a>
        <a class="store-link" routerLink="/admin/don-hang">Đơn hàng</a>
        <a class="store-link" routerLink="/admin/khach-hang">Khách hàng</a>
        <a class="store-link" routerLink="/admin/ma-giam-gia">Mã giảm giá</a>
      </nav>
      @if (dashboard(); as overview) {
        <section aria-labelledby="overview-title">
          <h2 id="overview-title">Tổng quan</h2>
          <dl class="admin-overview">
            <div>
              <dt>Doanh thu đã ghi nhận</dt>
              <dd>{{ revenue(overview.paidRevenueVnd) }}</dd>
            </div>
            <div>
              <dt>Đơn hàng</dt>
              <dd>{{ overview.orders }}</dd>
            </div>
            <div>
              <dt>Sản phẩm đang bật</dt>
              <dd>{{ overview.products }}</dd>
            </div>
            <div>
              <dt>Khách hàng đang hoạt động</dt>
              <dd>{{ overview.customers }}</dd>
            </div>
          </dl>
          <details class="admin-audit">
            <summary>Nhật ký thao tác gần đây</summary>
            @if (overview.audit.length) {
              <ul class="review-list">
                @for (entry of overview.audit; track entry.id) {
                  <li class="review-item">
                    <strong>{{ auditLabels[entry.action] ?? entry.action }}</strong>
                    <span>{{ entry.actor ?? 'Hệ thống' }} · {{ date(entry.createdAt) }}</span>
                  </li>
                }
              </ul>
            } @else {
              <p>Chưa có thao tác quản trị.</p>
            }
          </details>
        </section>
      } @else if (overviewError()) {
        <p role="alert" class="review-error">{{ overviewError() }}</p>
        <button class="store-button secondary-action" type="button" (click)="loadOverview()">
          Tải lại tổng quan
        </button>
      } @else {
        <p role="status">Đang tải tổng quan…</p>
      }
      <section class="review-queue" aria-labelledby="payments-title">
        <div class="review-heading">
          <h2 id="payments-title">Đối soát VietQR</h2>
          <button
            class="store-button secondary-action"
            type="button"
            [disabled]="busy()"
            (click)="reload()"
          >
            Tải lại danh sách
          </button>
        </div>
        <p>
          Đối chiếu mã đơn và số tiền với giao dịch thực tế trong tài khoản MB Bank trước khi duyệt.
        </p>
        @if (error()) {
          <p class="review-error" role="alert">{{ error() }}</p>
        }
        @if (notice()) {
          <p role="status">{{ notice() }}</p>
        }
        @if (rows() === null && busy()) {
          <p role="status">Đang tải thanh toán…</p>
        }
        @if (rows(); as list) {
          @if (list.length === 0) {
            <p>Chưa có thanh toán chờ xác nhận.</p>
          } @else {
            @if (list.length === 50) {
              <p>Đang hiển thị 50 yêu cầu cũ nhất.</p>
            }
            <ul class="review-list">
              @for (entry of list; track entry.code) {
                <li class="review-item">
                  <div>
                    <strong>{{ entry.code }}</strong>
                    <p>{{ price(entry.totalVnd) }} · Báo lúc {{ date(entry.reportedAt) }}</p>
                  </div>
                  @if (selection(); as selected) {
                    @if (selected.code === entry.code) {
                      <div class="review-prompt">
                        <p aria-live="polite">
                          {{
                            selected.decision === 'confirm'
                              ? 'Xác nhận đã nhận đủ tiền cho đơn này?'
                              : 'Từ chối xác nhận thanh toán đơn này?'
                          }}
                        </p>
                        <div class="review-actions">
                          <button
                            class="store-button secondary-action"
                            type="button"
                            [disabled]="busy()"
                            (click)="selection.set(null)"
                          >
                            Hủy
                          </button>
                          <button
                            class="store-button"
                            type="button"
                            [disabled]="busy()"
                            (click)="review(selected)"
                          >
                            Đồng ý
                          </button>
                        </div>
                      </div>
                    }
                  } @else {
                    <div class="review-actions">
                      <button
                        class="store-button secondary-action"
                        type="button"
                        [disabled]="busy()"
                        (click)="selection.set({ code: entry.code, decision: 'reject' })"
                      >
                        Từ chối
                      </button>
                      <button
                        class="store-button"
                        type="button"
                        [disabled]="busy()"
                        (click)="selection.set({ code: entry.code, decision: 'confirm' })"
                      >
                        Xác nhận
                      </button>
                    </div>
                  }
                </li>
              }
            </ul>
          }
        }
      </section>
    </main>
  `,
})
export class Admin implements OnInit {
  private readonly api = inject(ShopApi);
  private readonly store = inject(AdminApi);
  protected readonly dashboard = signal<AdminDashboard | null>(null);
  protected readonly overviewError = signal('');
  private readonly currency = new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
  });
  protected readonly auditLabels: Partial<Record<string, string>> = {
    'category.create': 'Tạo danh mục',
    'category.update': 'Sửa danh mục',
    'category.delete': 'Xóa danh mục',
    'product.create': 'Tạo sản phẩm',
    'product.update': 'Sửa sản phẩm',
    'product.hide': 'Ẩn sản phẩm',
    'inventory.update': 'Cập nhật tồn kho',
    'order.preparing': 'Chuẩn bị đơn',
    'order.shipping': 'Giao đơn',
    'order.delivered': 'Hoàn tất giao đơn',
    'order.cancelled': 'Hủy đơn',
    'user.enable': 'Bật tài khoản khách',
    'user.disable': 'Vô hiệu hóa tài khoản khách',
    'discount.create': 'Tạo mã giảm giá',
    'discount.update': 'Sửa mã giảm giá',
    'discount.delete': 'Xóa mã giảm giá',
    'payment.confirm': 'Xác nhận thanh toán',
    'payment.reject': 'Từ chối thanh toán',
  };
  protected readonly rows = signal<PaymentReview[] | null>(null);
  protected readonly selection = signal<{ code: string; decision: PaymentDecision } | null>(null);
  protected readonly busy = signal(false);
  protected readonly notice = signal('');
  protected readonly error = signal('');
  protected readonly price = formatVnd;
  protected readonly date = formatOrderDate;

  ngOnInit() {
    void this.reload();
    void this.loadOverview();
  }

  protected revenue(amount: string) {
    return this.currency.format(BigInt(amount));
  }

  protected async loadOverview() {
    this.overviewError.set('');
    try {
      this.dashboard.set(await this.store.dashboard());
    } catch (error) {
      this.overviewError.set(authMessage(error));
    }
  }

  protected async reload() {
    if (this.busy()) return;
    this.selection.set(null);
    this.busy.set(true);
    this.error.set('');
    try {
      this.rows.set(await this.api.paymentQueue());
    } catch (error) {
      this.error.set(authMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async review({ code, decision }: { code: string; decision: PaymentDecision }) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      const { status } = await this.api.reviewPayment(code, decision);
      this.rows.update((rows) => rows?.filter((row) => row.code !== code) ?? null);
      const label = status === 'paid' ? 'Đã xác nhận thanh toán đơn' : 'Đã từ chối thanh toán đơn';
      this.notice.set(`${label} ${code}.`);
    } catch (error) {
      this.error.set(authMessage(error));
      return;
    } finally {
      this.busy.set(false);
    }
    await this.reload();
    void this.loadOverview();
  }
}
