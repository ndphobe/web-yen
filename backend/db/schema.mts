import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const userRole = pgEnum('user_role', ['customer', 'admin']);
export const shippingScope = pgEnum('shipping_scope', ['ho_chi_minh_city', 'nationwide']);
export const discountKind = pgEnum('discount_kind', ['percent', 'fixed']);
export const orderStatus = pgEnum('order_status', [
  'awaiting_payment',
  'awaiting_confirmation',
  'paid',
  'preparing',
  'shipping',
  'delivered',
  'cancelled',
  'payment_rejected',
]);
export const paymentStatus = pgEnum('payment_status', [
  'pending',
  'awaiting_review',
  'confirmed',
  'rejected',
]);

export const users = pgTable(
  'users',
  {
    id: uuid().primaryKey().defaultRandom(),
    email: varchar({ length: 254 }).notNull().unique(),
    fullName: text('full_name').notNull(),
    phone: text(),
    passwordHash: text('password_hash'),
    role: userRole().notNull().default('customer'),
    active: boolean().notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'users_email_normalized',
      sql`${table.email} = lower(trim(${table.email})) AND length(${table.email}) > 0`,
    ),
  ],
);

export const addresses = pgTable(
  'addresses',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    recipientName: text('recipient_name').notNull(),
    phone: text().notNull(),
    province: text().notNull(),
    district: text().notNull(),
    ward: text().notNull(),
    streetAddress: text('street_address').notNull(),
  },
  (table) => [index('addresses_user_idx').on(table.userId)],
);

export const authSessions = pgTable(
  'auth_sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('auth_sessions_user_idx').on(table.userId)],
);

export const passwordResetTokens = pgTable('password_reset_tokens', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

export const googleAccounts = pgTable('google_accounts', {
  subject: text().primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
});

export const categories = pgTable('categories', {
  id: uuid().primaryKey().defaultRandom(),
  slug: text().notNull().unique(),
  name: text().notNull(),
  description: text().notNull(),
  active: boolean().notNull().default(true),
});

export const products = pgTable(
  'products',
  {
    id: uuid().primaryKey().defaultRandom(),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id),
    slug: text().notNull().unique(),
    name: text().notNull(),
    description: text().notNull(),
    priceVnd: integer('price_vnd').notNull(),
    weightGrams: integer('weight_grams').notNull(),
    featured: boolean().notNull().default(false),
    active: boolean().notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('products_category_idx').on(table.categoryId),
    check(
      'products_positive_price_weight',
      sql`${table.priceVnd} > 0 AND ${table.weightGrams} > 0`,
    ),
  ],
);

export const productImages = pgTable(
  'product_images',
  {
    id: uuid().primaryKey().defaultRandom(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    url: text().notNull(),
    alt: text().notNull(),
    position: integer().notNull().default(0),
  },
  (table) => [
    unique('product_images_product_position_unique').on(table.productId, table.position),
    check('product_images_position_nonnegative', sql`${table.position} >= 0`),
  ],
);

export const inventory = pgTable(
  'inventory',
  {
    productId: uuid('product_id')
      .primaryKey()
      .references(() => products.id, { onDelete: 'cascade' }),
    quantity: integer().notNull().default(0),
  },
  (table) => [check('inventory_quantity_nonnegative', sql`${table.quantity} >= 0`)],
);

export const carts = pgTable(
  'carts',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    sessionHash: text('session_hash').unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('carts_single_owner', sql`(${table.userId} IS NULL) <> (${table.sessionHash} IS NULL)`),
  ],
);

export const cartItems = pgTable(
  'cart_items',
  {
    cartId: uuid('cart_id')
      .notNull()
      .references(() => carts.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    quantity: integer().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.cartId, table.productId] }),
    index('cart_items_product_idx').on(table.productId),
    check('cart_items_quantity_positive', sql`${table.quantity} > 0`),
  ],
);

export const discountCodes = pgTable(
  'discount_codes',
  {
    id: uuid().primaryKey().defaultRandom(),
    code: text().notNull().unique(),
    kind: discountKind().notNull(),
    value: integer().notNull(),
    minimumSubtotalVnd: integer('minimum_subtotal_vnd').notNull().default(0),
    usageLimit: integer('usage_limit'),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull().defaultNow(),
    endsAt: timestamp('ends_at', { withTimezone: true }),
    active: boolean().notNull().default(true),
  },
  (table) => [
    check('discount_codes_normalized', sql`${table.code} ~ '^[A-Z0-9_-]+$'`),
    check(
      'discount_codes_valid_value',
      sql`${table.value} > 0 AND (${table.kind} = 'fixed' OR ${table.value} <= 100)`,
    ),
    check(
      'discount_codes_valid_limits',
      sql`${table.minimumSubtotalVnd} >= 0 AND (${table.usageLimit} IS NULL OR ${table.usageLimit} > 0)`,
    ),
    check(
      'discount_codes_valid_dates',
      sql`${table.endsAt} IS NULL OR ${table.endsAt} > ${table.startsAt}`,
    ),
  ],
);

export const shippingMethods = pgTable(
  'shipping_methods',
  {
    id: uuid().primaryKey().defaultRandom(),
    scope: shippingScope().notNull().unique(),
    name: text().notNull(),
    feeVnd: integer('fee_vnd').notNull(),
    active: boolean().notNull().default(true),
  },
  (table) => [check('shipping_methods_fee_nonnegative', sql`${table.feeVnd} >= 0`)],
);

export const orders = pgTable(
  'orders',
  {
    id: uuid().primaryKey().defaultRandom(),
    code: text().notNull().unique(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    guestSessionHash: text('guest_session_hash'),
    checkoutKey: uuid('checkout_key').unique(),
    shippingMethodId: uuid('shipping_method_id').references(() => shippingMethods.id, {
      onDelete: 'set null',
    }),
    shippingMethodName: text('shipping_method_name').notNull(),
    recipientName: text('recipient_name').notNull(),
    phone: text().notNull(),
    email: text(),
    province: text().notNull(),
    district: text().notNull(),
    ward: text().notNull(),
    streetAddress: text('street_address').notNull(),
    note: text(),
    status: orderStatus().notNull().default('awaiting_payment'),
    subtotalVnd: integer('subtotal_vnd').notNull(),
    discountVnd: integer('discount_vnd').notNull().default(0),
    shippingFeeVnd: integer('shipping_fee_vnd').notNull(),
    totalVnd: integer('total_vnd').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('orders_user_created_idx').on(table.userId, table.createdAt),
    index('orders_guest_created_idx').on(table.guestSessionHash, table.createdAt),
    index('orders_status_created_idx').on(table.status, table.createdAt),
    check(
      'orders_valid_totals',
      sql`
    ${table.subtotalVnd} >= 0
    AND ${table.discountVnd} BETWEEN 0 AND ${table.subtotalVnd}
    AND ${table.shippingFeeVnd} >= 0
    AND ${table.totalVnd} = ${table.subtotalVnd} - ${table.discountVnd} + ${table.shippingFeeVnd}
  `,
    ),
  ],
);

export const orderItems = pgTable(
  'order_items',
  {
    id: uuid().primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    productId: uuid('product_id').references(() => products.id, { onDelete: 'set null' }),
    productName: text('product_name').notNull(),
    weightGrams: integer('weight_grams').notNull(),
    unitPriceVnd: integer('unit_price_vnd').notNull(),
    quantity: integer().notNull(),
  },
  (table) => [
    index('order_items_order_idx').on(table.orderId),
    index('order_items_product_idx').on(table.productId),
    check(
      'order_items_valid_values',
      sql`${table.weightGrams} > 0 AND ${table.quantity} > 0 AND ${table.unitPriceVnd} >= 0`,
    ),
  ],
);

export const discountUsages = pgTable(
  'discount_usages',
  {
    orderId: uuid('order_id')
      .primaryKey()
      .references(() => orders.id, { onDelete: 'cascade' }),
    discountCodeId: uuid('discount_code_id').references(() => discountCodes.id, {
      onDelete: 'set null',
    }),
    code: text().notNull(),
    amountVnd: integer('amount_vnd').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('discount_usages_code_idx').on(table.discountCodeId),
    check('discount_usages_amount_positive', sql`${table.amountVnd} > 0`),
  ],
);

export const payments = pgTable(
  'payments',
  {
    id: uuid().primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .unique()
      .references(() => orders.id, { onDelete: 'cascade' }),
    provider: text().notNull().default('vietqr_manual'),
    externalReference: text('external_reference'),
    amountVnd: integer('amount_vnd').notNull(),
    status: paymentStatus().notNull().default('pending'),
    reportedAt: timestamp('reported_at', { withTimezone: true }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    reviewedBy: uuid('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
  },
  (table) => [
    unique('payments_provider_reference_unique').on(table.provider, table.externalReference),
    check('payments_amount_nonnegative', sql`${table.amountVnd} >= 0`),
  ],
);

export const orderStatusHistory = pgTable(
  'order_status_history',
  {
    id: uuid().primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    previousStatus: orderStatus('previous_status'),
    status: orderStatus().notNull(),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('order_status_history_order_created_idx').on(table.orderId, table.createdAt)],
);

export const adminAuditLogs = pgTable(
  'admin_audit_logs',
  {
    id: uuid().primaryKey().defaultRandom(),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    action: text().notNull(),
    entityType: text('entity_type').notNull(),
    entityId: uuid('entity_id').notNull(),
    // Callers should only store fields relevant to the action, never credentials or payment details.
    details: jsonb().$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('admin_audit_logs_entity_created_idx').on(
      table.entityType,
      table.entityId,
      table.createdAt,
    ),
  ],
);
