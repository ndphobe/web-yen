import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import {
  cartItems,
  carts,
  categories,
  inventory,
  products,
  shippingMethods,
} from '../../db/schema.mts';
import type { CartLine, CartView } from '../../shared/shop.mts';
import { AuthError } from '../auth/security.mts';
import { db } from '../database.mts';

export type CartOwner = { userId: string } | { sessionHash: string };
type Database = ReturnType<typeof db>;
export type ShopTransaction = Parameters<Parameters<Database['transaction']>[0]>[0];
type Reader = Pick<Database, 'select'>;

export const databaseInt = 2147483647;

function cartOwner(owner: CartOwner) {
  return 'userId' in owner
    ? eq(carts.userId, owner.userId)
    : eq(carts.sessionHash, owner.sessionHash);
}

export async function lockCart(tx: ShopTransaction, owner: CartOwner, create = false) {
  if (create) await tx.insert(carts).values(owner).onConflictDoNothing();
  const [row] = await tx.select({ id: carts.id }).from(carts).where(cartOwner(owner)).for('update');
  return row?.id;
}

const sellable = and(eq(products.active, true), eq(categories.active, true));
const productFields = {
  productId: products.id,
  slug: products.slug,
  name: products.name,
  unitPriceVnd: products.priceVnd,
  weightGrams: products.weightGrams,
  available: sql<number>`case when ${sellable} then coalesce(${inventory.quantity}, 0) else 0 end`,
};

export async function lines(reader: Reader, cartId: string, lock = false) {
  const query = reader
    .select({ ...productFields, quantity: cartItems.quantity })
    .from(cartItems)
    .innerJoin(products, eq(products.id, cartItems.productId))
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .leftJoin(inventory, eq(inventory.productId, products.id))
    .where(eq(cartItems.cartId, cartId))
    .orderBy(asc(products.id));
  return lock ? query.for('share', { of: [products, categories] }) : query;
}

export async function findItem(reader: Reader, slug: string, quantity: number, lock = false) {
  const query = reader
    .select(productFields)
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .leftJoin(inventory, eq(inventory.productId, products.id))
    .where(eq(products.slug, slug));
  const [row] = await (lock ? query.for('share', { of: [products, categories] }) : query);
  return row && { ...row, quantity };
}

export function showLine({
  slug,
  quantity,
  name,
  unitPriceVnd,
  weightGrams,
  available,
}: CartLine): CartLine {
  return { slug, quantity, name, unitPriceVnd, weightGrams, available };
}

export function subtotal(items: CartLine[]): bigint {
  return items.reduce((sum, item) => sum + BigInt(item.unitPriceVnd) * BigInt(item.quantity), 0n);
}

export function shippingOptions(reader: Reader) {
  return reader
    .select({
      scope: shippingMethods.scope,
      name: shippingMethods.name,
      feeVnd: shippingMethods.feeVnd,
    })
    .from(shippingMethods)
    .where(eq(shippingMethods.active, true))
    .orderBy(asc(shippingMethods.scope));
}

export async function viewCart(owner?: CartOwner): Promise<CartView> {
  const reader = db();
  const [cart] = owner
    ? await reader.select({ id: carts.id }).from(carts).where(cartOwner(owner))
    : [];
  const [items, shipping] = await Promise.all([
    cart ? lines(reader, cart.id) : [],
    shippingOptions(reader),
  ]);
  const sum = subtotal(items);
  return {
    items: items.map(showLine),
    subtotalVnd: sum <= BigInt(databaseInt) ? Number(sum) : null,
    checkoutReady:
      items.length > 0 &&
      sum <= BigInt(databaseInt) &&
      items.every((item) => item.quantity <= item.available),
    shipping,
  };
}

export async function changeCart(
  owner: CartOwner,
  slug: string,
  quantity: number,
  action: 'add' | 'set' | 'remove',
) {
  await db().transaction(async (tx) => {
    const id = await lockCart(tx, owner, action === 'add');
    if (!id) {
      if (action === 'remove') return;
      throw new AuthError(404, 'Không tìm thấy giỏ hàng.');
    }
    const item = await findItem(tx, slug, quantity);
    if (!item) {
      if (action === 'remove') return;
      throw new AuthError(404, 'Không tìm thấy sản phẩm.');
    }
    const entry = and(eq(cartItems.cartId, id), eq(cartItems.productId, item.productId));
    if (action === 'remove') {
      await tx.delete(cartItems).where(entry);
      return;
    }
    const [saved] = await tx.select({ quantity: cartItems.quantity }).from(cartItems).where(entry);
    if (action === 'set' && !saved) throw new AuthError(404, 'Sản phẩm chưa có trong giỏ hàng.');
    const next = quantity + (action === 'add' ? (saved?.quantity ?? 0) : 0);
    if (next > item.available) {
      throw new AuthError(
        409,
        item.available > 0 ? 'Số lượng vượt quá tồn kho.' : 'Sản phẩm đã hết hàng hoặc tạm ẩn.',
      );
    }
    await tx
      .insert(cartItems)
      .values({ cartId: id, productId: item.productId, quantity: next })
      .onConflictDoUpdate({
        target: [cartItems.cartId, cartItems.productId],
        set: { quantity: next },
      });
  });
  return viewCart(owner);
}

export async function mergeGuestCart(tx: ShopTransaction, userId: string, sessionHash: string) {
  const [guest] = await tx
    .select({ id: carts.id })
    .from(carts)
    .where(eq(carts.sessionHash, sessionHash));
  if (!guest) return;
  const targetId = await lockCart(tx, { userId }, true);
  const sourceId = await lockCart(tx, { sessionHash });
  if (!targetId || !sourceId) return;
  const source = await lines(tx, sourceId);
  if (source.length === 0) return;
  const targetItems = await tx
    .select()
    .from(cartItems)
    .where(
      and(
        eq(cartItems.cartId, targetId),
        inArray(
          cartItems.productId,
          source.map((item) => item.productId),
        ),
      ),
    );
  const saved = new Map(targetItems.map((item) => [item.productId, item.quantity]));
  const combined = source.map((item) => ({
    cartId: targetId,
    productId: item.productId,
    quantity: Math.min(databaseInt, item.quantity + (saved.get(item.productId) ?? 0)),
  }));
  await tx
    .insert(cartItems)
    .values(combined)
    .onConflictDoUpdate({
      target: [cartItems.cartId, cartItems.productId],
      set: { quantity: sql`excluded.quantity` },
    });
  await tx.delete(cartItems).where(eq(cartItems.cartId, sourceId));
}
