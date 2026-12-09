import { count, desc, eq } from 'drizzle-orm';
import { adminAuditLogs, discountCodes, discountUsages } from '../../db/schema.mts';
import type { DiscountInput, DiscountView } from '../../shared/discounts.mts';
import { AuthError } from '../auth/security.mts';
import { db } from '../database.mts';
import type { ShopTransaction } from './cart.mts';

async function useCount(tx: ShopTransaction, id: string) {
  const [usage] = await tx
    .select({ total: count() })
    .from(discountUsages)
    .where(eq(discountUsages.discountCodeId, id));
  return usage.total;
}

export async function quoteDiscount(
  tx: ShopTransaction,
  code: string,
  subtotal: bigint,
  lock: boolean,
) {
  const finder = tx.select().from(discountCodes).where(eq(discountCodes.code, code));
  const [discount] = await (lock ? finder.for('update') : finder);
  if (!discount?.active)
    throw new AuthError(409, 'Mã giảm giá không tồn tại hoặc đã ngừng áp dụng.');
  const now = new Date();
  if (discount.startsAt > now) throw new AuthError(409, 'Mã giảm giá chưa đến thời gian áp dụng.');
  if (discount.endsAt && discount.endsAt <= now)
    throw new AuthError(409, 'Mã giảm giá đã hết hạn.');
  if (subtotal < BigInt(discount.minimumSubtotalVnd)) {
    throw new AuthError(409, 'Tiền sản phẩm chưa đạt mức tối thiểu của mã giảm giá.');
  }
  if (discount.usageLimit !== null && (await useCount(tx, discount.id)) >= discount.usageLimit) {
    throw new AuthError(409, 'Mã giảm giá đã hết lượt sử dụng.');
  }
  const value = BigInt(discount.value);
  const reduction = discount.kind === 'percent' ? (subtotal * value) / 100n : value;
  const amount = reduction > subtotal ? subtotal : reduction;
  if (amount === 0n) throw new AuthError(409, 'Mã giảm giá không giảm được tiền cho đơn này.');
  return { id: discount.id, code, amount };
}

function view(discount: typeof discountCodes.$inferSelect, uses: number): DiscountView {
  return {
    ...discount,
    startsAt: discount.startsAt.toISOString(),
    endsAt: discount.endsAt?.toISOString() ?? null,
    uses,
  };
}

export async function listDiscounts() {
  const rows = await db()
    .select({ discount: discountCodes, uses: count(discountUsages.orderId) })
    .from(discountCodes)
    .leftJoin(discountUsages, eq(discountCodes.id, discountUsages.discountCodeId))
    .groupBy(discountCodes.id)
    .orderBy(desc(discountCodes.startsAt), discountCodes.code);
  return rows.map(({ discount, uses }) => view(discount, uses));
}

export async function saveDiscount(actorId: string, input: DiscountInput, id?: string) {
  const values = {
    ...input,
    startsAt: new Date(input.startsAt),
    endsAt: input.endsAt ? new Date(input.endsAt) : null,
  };
  try {
    return await db().transaction(async (tx) => {
      const [discount] = await (id
        ? tx.update(discountCodes).set(values).where(eq(discountCodes.id, id)).returning()
        : tx.insert(discountCodes).values(values).returning());
      if (!discount) throw new AuthError(404, 'Không tìm thấy mã giảm giá.');
      const uses = await useCount(tx, discount.id);
      if (input.usageLimit !== null && input.usageLimit < uses) {
        throw new AuthError(409, 'Giới hạn mới thấp hơn số lượt đã sử dụng.');
      }
      await tx.insert(adminAuditLogs).values({
        actorId,
        action: id ? 'discount.update' : 'discount.create',
        entityType: 'discount',
        entityId: discount.id,
      });
      return view(discount, uses);
    });
  } catch (error) {
    const cause: unknown = error instanceof Error ? error.cause : undefined;
    if (cause && typeof cause === 'object' && 'code' in cause && cause.code === '23505') {
      throw new AuthError(409, 'Mã giảm giá này đã tồn tại.');
    }
    throw error;
  }
}

export async function deleteDiscount(actorId: string, id: string) {
  await db().transaction(async (tx) => {
    const [discount] = await tx
      .delete(discountCodes)
      .where(eq(discountCodes.id, id))
      .returning({ id: discountCodes.id });
    if (!discount) throw new AuthError(404, 'Không tìm thấy mã giảm giá.');
    await tx.insert(adminAuditLogs).values({
      actorId,
      action: 'discount.delete',
      entityType: 'discount',
      entityId: discount.id,
    });
  });
}
