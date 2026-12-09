import { randomBytes } from 'node:crypto';
import { and, asc, desc, eq, gte, or, sql, type SQL } from 'drizzle-orm';
import {
  cartItems,
  discountUsages,
  inventory,
  orderItems,
  orders,
  orderStatusHistory,
  payments,
  shippingMethods,
} from '../../db/schema.mts';
import type {
  CheckoutQuote,
  OrderSummary,
  OrderView,
  PlaceOrder,
  PurchaseItem,
} from '../../shared/shop.mts';
import { AuthError, digest } from '../auth/security.mts';
import { db } from '../database.mts';
import { bankTransfer } from './vietqr.mts';
import { sepaySecret } from './sepay-config.mts';
import { quoteDiscount } from './discounts.mts';
import {
  type CartOwner,
  databaseInt,
  findItem,
  lines,
  lockCart,
  showLine,
  type ShopTransaction,
  subtotal,
} from './cart.mts';

export interface Shopper {
  userId?: string;
  guestHash?: string;
}

export function ownerOf(shopper: Shopper): CartOwner | undefined {
  if (shopper.userId) return { userId: shopper.userId };
  if (shopper.guestHash) return { sessionHash: shopper.guestHash };
  return undefined;
}

export function ownedOrders(shopper: Shopper) {
  return (
    or(
      shopper.userId ? eq(orders.userId, shopper.userId) : undefined,
      shopper.guestHash ? eq(orders.guestSessionHash, shopper.guestHash) : undefined,
    ) ?? sql`false`
  );
}

const localProvinceNames = new Set([
  'thanhphohochiminh',
  'tphochiminh',
  'hochiminh',
  'tphcm',
  'hcm',
]);
function deliveryScope(province: string) {
  const normalized = province
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z]/g, '');
  return localProvinceNames.has(normalized) ? 'ho_chi_minh_city' : 'nationwide';
}

const orderDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
function orderCode() {
  return `TT-${orderDate.format(new Date()).replaceAll('-', '')}-${randomBytes(6).toString('hex').toUpperCase()}`;
}

async function prepareQuote(
  tx: ShopTransaction,
  owner: CartOwner,
  province: string,
  item?: PurchaseItem,
  lock = false,
  discountCode?: string,
) {
  const cartId = item ? undefined : await lockCart(tx, owner);
  const single = item ? await findItem(tx, item.slug, item.quantity, lock) : undefined;
  if (item && !single) throw new AuthError(404, 'Không tìm thấy sản phẩm.');
  const items = single ? [single] : cartId ? await lines(tx, cartId, lock) : [];
  if (items.length === 0) throw new AuthError(409, 'Giỏ hàng đang trống.');
  if (items.some((line) => line.quantity > line.available)) {
    throw new AuthError(409, 'Tồn kho đã thay đổi. Hãy kiểm tra lại số lượng sản phẩm.');
  }

  const shippingQuery = tx
    .select()
    .from(shippingMethods)
    .where(
      and(eq(shippingMethods.scope, deliveryScope(province)), eq(shippingMethods.active, true)),
    );
  const [shipping] = await (lock ? shippingQuery.for('share') : shippingQuery);
  if (!shipping) throw new AuthError(409, 'Phương thức giao hàng này hiện chưa khả dụng.');

  const sum = subtotal(items);
  const discount = discountCode ? await quoteDiscount(tx, discountCode, sum, lock) : undefined;
  const total = sum - (discount?.amount ?? 0n) + BigInt(shipping.feeVnd);
  if (sum > BigInt(databaseInt) || total > BigInt(databaseInt))
    throw new AuthError(409, 'Giá trị đơn hàng vượt giới hạn. Hãy giảm số lượng.');
  const quote: CheckoutQuote = {
    items: items.map(showLine),
    shipping: { scope: shipping.scope, name: shipping.name, feeVnd: shipping.feeVnd },
    subtotalVnd: Number(sum),
    shippingFeeVnd: shipping.feeVnd,
    discountVnd: Number(discount?.amount ?? 0n),
    discountCode: discount?.code,
    totalVnd: Number(total),
    quoteId: digest(
      JSON.stringify([
        items.map(({ productId, name, weightGrams, quantity, unitPriceVnd }) => [
          productId,
          name,
          weightGrams,
          quantity,
          unitPriceVnd,
        ]),
        shipping.id,
        shipping.name,
        shipping.feeVnd,
        ...(discount ? [discount.id, discount.code, discount.amount.toString()] : []),
      ]),
    ),
  };
  return { items, shipping, cartId, quote, discount };
}

export async function quoteOrder(
  owner: CartOwner,
  province: string,
  item?: PurchaseItem,
  discountCode?: string,
) {
  const { quote } = await db().transaction((tx) =>
    prepareQuote(tx, owner, province, item, false, discountCode),
  );
  return quote;
}

export async function placeOrder(shopper: Shopper, owner: CartOwner, input: PlaceOrder) {
  return db().transaction(async (tx) => {
    // Keep simultaneous retries for one checkout key in the same execution order.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${input.checkoutKey}::text, 0))`,
    );
    const [previous] = await tx
      .select({ code: orders.code })
      .from(orders)
      .where(and(eq(orders.checkoutKey, input.checkoutKey), ownedOrders(shopper)));
    if (previous) return { code: previous.code, created: false };

    const { items, shipping, cartId, quote, discount } = await prepareQuote(
      tx,
      owner,
      input.province,
      input.item,
      true,
      input.discountCode,
    );
    if (quote.quoteId !== input.quoteId) {
      throw new AuthError(409, 'Giỏ hàng, giá hoặc phí giao đã thay đổi. Hãy cập nhật tổng tiền.');
    }
    // Cart lines are ordered by product ID, so concurrent orders lock inventory in the same order.
    for (const item of items) {
      const [reserved] = await tx
        .update(inventory)
        .set({ quantity: sql`${inventory.quantity} - ${item.quantity}` })
        .where(and(eq(inventory.productId, item.productId), gte(inventory.quantity, item.quantity)))
        .returning({ id: inventory.productId });
      if (!reserved)
        throw new AuthError(409, 'Tồn kho đã thay đổi. Hãy kiểm tra lại số lượng sản phẩm.');
    }

    const [order] = await tx
      .insert(orders)
      .values({
        code: orderCode(),
        userId: shopper.userId,
        guestSessionHash: shopper.userId ? null : shopper.guestHash,
        checkoutKey: input.checkoutKey,
        recipientName: input.recipientName,
        phone: input.phone,
        email: input.email || null,
        province: input.province,
        district: input.district,
        ward: input.ward,
        streetAddress: input.streetAddress,
        note: input.note || null,
        shippingMethodId: shipping.id,
        shippingMethodName: shipping.name,
        subtotalVnd: quote.subtotalVnd,
        shippingFeeVnd: quote.shippingFeeVnd,
        discountVnd: quote.discountVnd,
        totalVnd: quote.totalVnd,
        status: quote.totalVnd === 0 ? 'paid' : 'awaiting_payment',
      })
      .returning({ id: orders.id, code: orders.code, status: orders.status });
    await tx.insert(orderItems).values(
      items.map((item) => ({
        orderId: order.id,
        productId: item.productId,
        productName: item.name,
        weightGrams: item.weightGrams,
        unitPriceVnd: item.unitPriceVnd,
        quantity: item.quantity,
      })),
    );
    await tx
      .insert(orderStatusHistory)
      .values({ orderId: order.id, status: order.status, actorId: shopper.userId });
    if (discount) {
      await tx.insert(discountUsages).values({
        orderId: order.id,
        discountCodeId: discount.id,
        code: discount.code,
        amountVnd: quote.discountVnd,
      });
    }
    if (quote.totalVnd > 0) {
      await tx.insert(payments).values({ orderId: order.id, amountVnd: quote.totalVnd });
    }
    if (cartId) await tx.delete(cartItems).where(eq(cartItems.cartId, cartId));
    return { code: order.code, created: true };
  });
}

export const summaryFields = {
  code: orders.code,
  status: orders.status,
  totalVnd: orders.totalVnd,
  createdAt: orders.createdAt,
};
export function summary(row: Omit<OrderSummary, 'createdAt'> & { createdAt: Date }): OrderSummary {
  return {
    code: row.code,
    status: row.status,
    totalVnd: row.totalVnd,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listOrders(shopper: Shopper) {
  const rows = await db()
    .select(summaryFields)
    .from(orders)
    .where(ownedOrders(shopper))
    .orderBy(desc(orders.createdAt), desc(orders.code));
  return rows.map(summary);
}

export async function readOrder(shopper: Shopper, code: string): Promise<OrderView> {
  return readOrderMatching(code, ownedOrders(shopper));
}

export async function readOrderMatching(code: string, owner?: SQL): Promise<OrderView> {
  return db().transaction(
    async (reader) => {
      const [order] = await reader
        .select()
        .from(orders)
        .where(and(eq(orders.code, code), owner));
      if (!order)
        throw new AuthError(404, 'Không tìm thấy đơn hàng trong tài khoản hoặc phiên này.');
      const [items, history, [discount]] = await Promise.all([
        reader
          .select({
            id: orderItems.id,
            productName: orderItems.productName,
            quantity: orderItems.quantity,
            unitPriceVnd: orderItems.unitPriceVnd,
            weightGrams: orderItems.weightGrams,
          })
          .from(orderItems)
          .where(eq(orderItems.orderId, order.id))
          .orderBy(asc(orderItems.productName), asc(orderItems.id)),
        reader
          .select({
            id: orderStatusHistory.id,
            status: orderStatusHistory.status,
            createdAt: orderStatusHistory.createdAt,
          })
          .from(orderStatusHistory)
          .where(eq(orderStatusHistory.orderId, order.id))
          .orderBy(asc(orderStatusHistory.createdAt), asc(orderStatusHistory.id)),
        reader
          .select({ code: discountUsages.code })
          .from(discountUsages)
          .where(eq(discountUsages.orderId, order.id)),
      ]);
      return {
        ...summary(order),
        bankTransfer: order.status === 'awaiting_payment' ? bankTransfer() : null,
        autoPayment: Boolean(sepaySecret() && bankTransfer()),
        recipient: {
          recipientName: order.recipientName,
          phone: order.phone,
          email: order.email,
          province: order.province,
          district: order.district,
          ward: order.ward,
          streetAddress: order.streetAddress,
          note: order.note,
        },
        shippingMethodName: order.shippingMethodName,
        subtotalVnd: order.subtotalVnd,
        shippingFeeVnd: order.shippingFeeVnd,
        discountVnd: order.discountVnd,
        discountCode: discount?.code,
        items,
        history: history.map((entry) => ({ ...entry, createdAt: entry.createdAt.toISOString() })),
      };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}
