import { and, asc, count, desc, eq, ilike, inArray, lt, or, sql } from 'drizzle-orm';
import {
  adminAuditLogs,
  authSessions,
  categories,
  inventory,
  orderItems,
  orders,
  productImages,
  products,
  shippingMethods,
  users,
} from '../db/schema.mts';
import {
  fulfillmentActions,
  type AdminPage,
  type AdminProduct,
  type CategoryInput,
  type ProductInput,
} from '../../shared/admin.mts';
import type { OrderState, ShippingSetting } from '../../shared/shop.mts';
import { AuthError } from '../auth/security.mts';
import { db } from '../database.mts';
import { databaseInt, type ShopTransaction } from '../shop/cart.mts';
import { summary, summaryFields } from '../shop/orders.mts';
import { updateOrderStatus } from '../shop/payments.mts';

const size = 25;
const offset = (page: number) => (page - 1) * size;

function paged<T>(rows: T[]): AdminPage<T> {
  return { entries: rows.slice(0, size), more: rows.length > size };
}

function audit(
  tx: ShopTransaction,
  actorId: string,
  action: string,
  entityType: string,
  entityId: string,
) {
  return tx.insert(adminAuditLogs).values({ actorId, action, entityType, entityId });
}

export async function overview() {
  const reader = db();
  const [[catalog], [people], [sales], recent] = await Promise.all([
    reader.select({ products: count() }).from(products).where(eq(products.active, true)),
    reader
      .select({ customers: count() })
      .from(users)
      .where(and(eq(users.role, 'customer'), eq(users.active, true))),
    reader
      .select({
        orders: count(),
        paidRevenueVnd: sql<string>`coalesce(sum(${orders.totalVnd}) filter (
        where ${orders.status} in ('paid','preparing','shipping','delivered')
      ), 0)::text`,
      })
      .from(orders),
    reader
      .select({
        id: adminAuditLogs.id,
        action: adminAuditLogs.action,
        actor: users.fullName,
        createdAt: adminAuditLogs.createdAt,
      })
      .from(adminAuditLogs)
      .leftJoin(users, eq(adminAuditLogs.actorId, users.id))
      .orderBy(desc(adminAuditLogs.createdAt), desc(adminAuditLogs.id))
      .limit(12),
  ]);
  return {
    ...catalog,
    ...people,
    ...sales,
    audit: recent.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
  };
}

export function listCategories() {
  return db().select().from(categories).orderBy(asc(categories.name), asc(categories.id));
}

export async function saveShipping(actorId: string, setting: ShippingSetting) {
  return db().transaction(async (tx) => {
    const [saved] = await tx
      .insert(shippingMethods)
      .values(setting)
      .onConflictDoUpdate({
        target: shippingMethods.scope,
        set: { name: setting.name, feeVnd: setting.feeVnd, active: setting.active },
      })
      .returning({ id: shippingMethods.id });
    await audit(tx, actorId, 'shipping.update', 'shipping', saved.id);
  });
}

export async function saveCategory(actorId: string, input: CategoryInput, id?: string) {
  return db().transaction(async (tx) => {
    const [category] = await (id
      ? tx.update(categories).set(input).where(eq(categories.id, id)).returning()
      : tx.insert(categories).values(input).returning());
    if (!category) throw new AuthError(404, 'Không tìm thấy danh mục.');
    await audit(tx, actorId, id ? 'category.update' : 'category.create', 'category', category.id);
    return category;
  });
}

export async function deleteCategory(actorId: string, id: string) {
  await db().transaction(async (tx) => {
    const [category] = await tx
      .delete(categories)
      .where(eq(categories.id, id))
      .returning({ id: categories.id });
    if (!category) throw new AuthError(404, 'Không tìm thấy danh mục.');
    await audit(tx, actorId, 'category.delete', 'category', id);
  });
}

export async function listProducts(page: number, q: string): Promise<AdminPage<AdminProduct>> {
  return db().transaction(
    async (reader) => {
      const rows = await reader
        .select({
          product: products,
          quantity: sql<number>`coalesce(${inventory.quantity}, 0)`,
        })
        .from(products)
        .leftJoin(inventory, eq(inventory.productId, products.id))
        .where(
          q ? or(ilike(products.name, pattern(q)), ilike(products.slug, pattern(q))) : undefined,
        )
        .orderBy(asc(products.name), asc(products.id))
        .limit(size + 1)
        .offset(offset(page));
      const result = paged(rows);
      const ids = result.entries.map(({ product }) => product.id);
      const images = ids.length
        ? await reader
            .select()
            .from(productImages)
            .where(inArray(productImages.productId, ids))
            .orderBy(asc(productImages.position))
        : [];
      const grouped = new Map<string, AdminProduct['images']>();
      for (const { productId, url, alt } of images) {
        const saved = grouped.get(productId) ?? [];
        saved.push({ url, alt });
        grouped.set(productId, saved);
      }
      return {
        more: result.more,
        entries: result.entries.map(({ product, quantity }) => ({
          ...product,
          quantity,
          images: grouped.get(product.id) ?? [],
        })),
      };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}

export async function saveProduct(actorId: string, input: ProductInput, id?: string) {
  const { images, ...values } = input;
  return db().transaction(async (tx) => {
    const [product] = await (id
      ? tx.update(products).set(values).where(eq(products.id, id)).returning()
      : tx.insert(products).values(values).returning());
    if (!product) throw new AuthError(404, 'Không tìm thấy sản phẩm.');
    if (id) {
      await tx.delete(productImages).where(eq(productImages.productId, id));
    } else {
      await tx.insert(inventory).values({ productId: product.id });
    }
    if (images.length) {
      await tx.insert(productImages).values(
        images.map((image, position) => ({
          ...image,
          position,
          productId: product.id,
        })),
      );
    }
    await audit(tx, actorId, id ? 'product.update' : 'product.create', 'product', product.id);
    return { id: product.id };
  });
}

export async function hideProduct(actorId: string, id: string) {
  await db().transaction(async (tx) => {
    const [product] = await tx
      .update(products)
      .set({ active: false })
      .where(eq(products.id, id))
      .returning({ id: products.id });
    if (!product) throw new AuthError(404, 'Không tìm thấy sản phẩm.');
    await audit(tx, actorId, 'product.hide', 'product', id);
  });
}

export async function setInventory(
  actorId: string,
  id: string,
  expectedQuantity: number,
  quantity: number,
) {
  return db().transaction(async (tx) => {
    const [product] = await tx
      .select({ id: products.id })
      .from(products)
      .where(eq(products.id, id))
      .for('key share');
    if (!product) throw new AuthError(404, 'Không tìm thấy sản phẩm.');
    await tx.insert(inventory).values({ productId: id }).onConflictDoNothing();
    const [updated] = await tx
      .update(inventory)
      .set({ quantity })
      .where(and(eq(inventory.productId, id), eq(inventory.quantity, expectedQuantity)))
      .returning({ quantity: inventory.quantity });
    if (!updated)
      throw new AuthError(409, 'Tồn kho đã thay đổi. Hãy tải lại danh sách trước khi cập nhật.');
    await audit(tx, actorId, 'inventory.update', 'product', id);
    return updated;
  });
}

const pattern = (q: string) => `%${q.replace(/[\\%_]/g, '\\$&')}%`;

export async function listOrdersForAdmin(page: number, q: string, status?: OrderState) {
  const rows = await db()
    .select(summaryFields)
    .from(orders)
    .where(
      and(
        q ? ilike(orders.code, pattern(q)) : undefined,
        status ? eq(orders.status, status) : undefined,
      ),
    )
    .orderBy(desc(orders.createdAt), desc(orders.code))
    .limit(size + 1)
    .offset(offset(page));
  return paged(rows.map(summary));
}

export async function fulfillOrder(actorId: string, code: string, status: OrderState) {
  await db().transaction(async (tx) => {
    const [order] = await tx
      .select({ id: orders.id, status: orders.status })
      .from(orders)
      .where(eq(orders.code, code))
      .for('update');
    if (!order) throw new AuthError(404, 'Không tìm thấy đơn hàng.');
    if (order.status === status) return;
    if (!fulfillmentActions[order.status]?.includes(status)) {
      throw new AuthError(409, 'Không thể chuyển từ trạng thái hiện tại sang trạng thái đã chọn.');
    }
    if (status === 'cancelled') {
      const lines = await tx
        .select({ productId: orderItems.productId, quantity: orderItems.quantity })
        .from(orderItems)
        .where(eq(orderItems.orderId, order.id))
        .orderBy(asc(orderItems.productId));
      for (const { productId, quantity } of lines) {
        if (!productId) continue;
        const [restored] = await tx
          .insert(inventory)
          .values({ productId, quantity })
          .onConflictDoUpdate({
            target: inventory.productId,
            set: { quantity: sql`${inventory.quantity} + ${quantity}` },
            setWhere: lt(inventory.quantity, databaseInt - quantity + 1),
          })
          .returning({ id: inventory.productId });
        if (!restored) throw new AuthError(409, 'Không thể hoàn tồn vì số lượng vượt giới hạn.');
      }
    }
    await updateOrderStatus(tx, order, status, actorId);
    await audit(tx, actorId, `order.${status}`, 'order', order.id);
  });
}

const accountFields = {
  id: users.id,
  fullName: users.fullName,
  email: users.email,
  role: users.role,
  active: users.active,
};

export async function listUsers(page: number, q: string) {
  const rows = await db()
    .select(accountFields)
    .from(users)
    .where(q ? or(ilike(users.email, pattern(q)), ilike(users.fullName, pattern(q))) : undefined)
    .orderBy(desc(users.createdAt), asc(users.id))
    .limit(size + 1)
    .offset(offset(page));
  return paged(rows);
}

export async function setUserActive(actorId: string, id: string, active: boolean) {
  return db().transaction(async (tx) => {
    const [account] = await tx
      .update(users)
      .set({ active })
      .where(and(eq(users.id, id), eq(users.role, 'customer')))
      .returning(accountFields);
    if (!account) throw new AuthError(404, 'Không tìm thấy tài khoản khách hàng.');
    if (!active) await tx.delete(authSessions).where(eq(authSessions.userId, id));
    await audit(tx, actorId, active ? 'user.enable' : 'user.disable', 'user', id);
    return account;
  });
}
