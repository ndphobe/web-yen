import { and, asc, eq, isNotNull } from 'drizzle-orm';
import { adminAuditLogs, orders, orderStatusHistory, payments } from '../../db/schema.mts';
import type { PaymentDecision, PaymentReview } from '../../shared/shop.mts';
import { AuthError } from '../auth/security.mts';
import { db } from '../database.mts';
import { ownedOrders, type Shopper } from './orders.mts';
import { bankTransfer } from './vietqr.mts';

type PaymentAction =
  { kind: 'report'; shopper: Shopper } | { kind: PaymentDecision; adminId: string };

const transitions = {
  report: {
    from: 'awaiting_payment',
    to: 'awaiting_confirmation',
    paymentFrom: 'pending',
    paymentTo: 'awaiting_review',
  },
  confirm: {
    from: 'awaiting_confirmation',
    to: 'paid',
    paymentFrom: 'awaiting_review',
    paymentTo: 'confirmed',
  },
  reject: {
    from: 'awaiting_confirmation',
    to: 'payment_rejected',
    paymentFrom: 'awaiting_review',
    paymentTo: 'rejected',
  },
} as const;

export async function recordPayment(code: string, action: PaymentAction) {
  const transition = transitions[action.kind];
  const actorId = action.kind === 'report' ? action.shopper.userId : action.adminId;
  return db().transaction(async (tx) => {
    const [order] = await tx
      .select({ id: orders.id, status: orders.status })
      .from(orders)
      .where(
        and(
          eq(orders.code, code),
          action.kind === 'report' ? ownedOrders(action.shopper) : undefined,
        ),
      )
      .for('update');
    if (!order) throw new AuthError(404, 'Không tìm thấy đơn hàng.');
    if (order.status === transition.to) return { status: order.status };
    if (order.status !== transition.from) {
      throw new AuthError(409, 'Trạng thái đơn đã thay đổi. Hãy tải lại để kiểm tra.');
    }
    if (action.kind === 'report' && !bankTransfer()) {
      throw new AuthError(409, 'Cửa hàng chưa cấu hình tài khoản nhận chuyển khoản.');
    }
    const now = new Date();
    const [payment] = await tx
      .update(payments)
      .set({
        status: transition.paymentTo,
        ...(action.kind === 'report'
          ? { reportedAt: now }
          : { reviewedAt: now, reviewedBy: actorId }),
      })
      .where(
        and(
          eq(payments.orderId, order.id),
          eq(payments.provider, 'vietqr_manual'),
          eq(payments.status, transition.paymentFrom),
        ),
      )
      .returning({ id: payments.id });
    if (!payment) throw new AuthError(409, 'Đơn hàng không có thanh toán VietQR ở trạng thái này.');
    await tx.update(orders).set({ status: transition.to }).where(eq(orders.id, order.id));
    await tx.insert(orderStatusHistory).values({
      orderId: order.id,
      status: transition.to,
      previousStatus: order.status,
      actorId,
    });
    if (action.kind !== 'report') {
      await tx.insert(adminAuditLogs).values({
        actorId,
        action: `payment.${action.kind}`,
        entityType: 'payment',
        entityId: payment.id,
      });
    }
    return { status: transition.to };
  });
}

export async function paymentQueue(): Promise<PaymentReview[]> {
  const rows = await db()
    .select({
      code: orders.code,
      status: orders.status,
      totalVnd: payments.amountVnd,
      createdAt: orders.createdAt,
      reportedAt: payments.reportedAt,
    })
    .from(payments)
    .innerJoin(orders, eq(payments.orderId, orders.id))
    .where(
      and(
        eq(payments.provider, 'vietqr_manual'),
        eq(payments.status, 'awaiting_review'),
        eq(orders.status, 'awaiting_confirmation'),
        isNotNull(payments.reportedAt),
      ),
    )
    .orderBy(asc(payments.reportedAt), asc(orders.code))
    .limit(50);
  return rows.flatMap((row) =>
    row.reportedAt
      ? [
          {
            ...row,
            createdAt: row.createdAt.toISOString(),
            reportedAt: row.reportedAt.toISOString(),
          },
        ]
      : [],
  );
}
