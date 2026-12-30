import { Router } from 'express';
import { z } from 'zod';
import { orderStates, shippingScopes } from '../../shared/shop.mts';
import { shippingMethods } from '../db/schema.mts';
import { db } from '../database.mts';
import { AuthError } from '../auth/security.mts';
import { validImage } from '../catalog/data.mts';
import { databaseInt } from '../shop/cart.mts';
import { readOrderMatching } from '../shop/orders.mts';
import {
  deleteCategory,
  fulfillOrder,
  hideProduct,
  listCategories,
  listOrdersForAdmin,
  listProducts,
  listUsers,
  overview,
  saveCategory,
  saveProduct,
  saveShipping,
  setInventory,
  setUserActive,
} from './store.mts';

const page = z.object({
  page: z
    .string()
    .regex(/^\d{1,4}$/)
    .transform(Number)
    .pipe(z.number().min(1))
    .optional(),
  q: z.string().trim().max(100).default(''),
});
const orderPage = page.extend({ status: z.enum(orderStates).optional() });
const details = {
  name: z.string().trim().min(1).max(150),
  slug: z
    .string()
    .trim()
    .max(150)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: z.string().trim().min(1).max(3000),
  active: z.boolean(),
};
const category = z.strictObject(details);
const product = z.strictObject({
  ...details,
  categoryId: z.uuid(),
  priceVnd: z.number().int().min(1).max(databaseInt),
  weightGrams: z.number().int().min(1).max(databaseInt),
  featured: z.boolean(),
  images: z
    .array(
      z.strictObject({
        url: z.string().trim().max(500).refine(validImage),
        alt: z.string().trim().min(1).max(150),
      }),
    )
    .max(8),
});

const stock = z.number().int().min(0).max(databaseInt);
const code = z.string().regex(/^[A-Za-z0-9-]{1,64}$/);

export const storeAdminRouter = Router();
storeAdminRouter.get('/shipping', async (_req, res) => {
  res.json(
    await db()
      .select({
        scope: shippingMethods.scope,
        name: shippingMethods.name,
        feeVnd: shippingMethods.feeVnd,
        active: shippingMethods.active,
      })
      .from(shippingMethods),
  );
});
storeAdminRouter.put('/shipping/:scope', async (req, res) => {
  const scope = z.enum(shippingScopes).parse(req.params.scope);
  const input = z
    .strictObject({
      name: z.string().trim().min(1).max(150),
      feeVnd: stock,
      active: z.boolean(),
    })
    .parse(req.body);
  await saveShipping(res.locals['user'].id, { ...input, scope });
  res.sendStatus(204);
});
storeAdminRouter.get('/overview', async (_req, res) => res.json(await overview()));
storeAdminRouter.get('/categories', async (_req, res) => res.json(await listCategories()));
storeAdminRouter.post('/categories', async (req, res) =>
  res.status(201).json(await saveCategory(res.locals['user'].id, category.parse(req.body))),
);
storeAdminRouter.put('/categories/:id', async (req, res) =>
  res.json(
    await saveCategory(
      res.locals['user'].id,
      category.parse(req.body),
      z.uuid().parse(req.params.id),
    ),
  ),
);
storeAdminRouter.delete('/categories/:id', async (req, res) => {
  await deleteCategory(res.locals['user'].id, z.uuid().parse(req.params.id));
  res.sendStatus(204);
});
storeAdminRouter.get('/products', async (req, res) => {
  const query = page.parse(req.query);
  res.json(await listProducts(query.page ?? 1, query.q));
});
storeAdminRouter.post('/products', async (req, res) =>
  res.status(201).json(await saveProduct(res.locals['user'].id, product.parse(req.body))),
);
storeAdminRouter.put('/products/:id', async (req, res) =>
  res.json(
    await saveProduct(
      res.locals['user'].id,
      product.parse(req.body),
      z.uuid().parse(req.params.id),
    ),
  ),
);
storeAdminRouter.delete('/products/:id', async (req, res) => {
  await hideProduct(res.locals['user'].id, z.uuid().parse(req.params.id));
  res.sendStatus(204);
});
storeAdminRouter.patch('/products/:id/inventory', async (req, res) => {
  const { expectedQuantity, quantity } = z
    .strictObject({ expectedQuantity: stock, quantity: stock })
    .parse(req.body);
  res.json(
    await setInventory(
      res.locals['user'].id,
      z.uuid().parse(req.params.id),
      expectedQuantity,
      quantity,
    ),
  );
});
storeAdminRouter.get('/orders', async (req, res) => {
  const query = orderPage.parse(req.query);
  res.json(await listOrdersForAdmin(query.page ?? 1, query.q, query.status));
});
storeAdminRouter.get('/orders/:code', async (req, res) =>
  res.json(await readOrderMatching(code.parse(req.params.code))),
);
storeAdminRouter.patch('/orders/:code', async (req, res) => {
  const orderCode = code.parse(req.params.code);
  const { status } = z.strictObject({ status: z.enum(orderStates) }).parse(req.body);
  await fulfillOrder(res.locals['user'].id, orderCode, status);
  res.json(await readOrderMatching(orderCode));
});
storeAdminRouter.get('/users', async (req, res) => {
  const query = page.parse(req.query);
  res.json(await listUsers(query.page ?? 1, query.q));
});
storeAdminRouter.patch('/users/:id', async (req, res) => {
  const { active } = z.strictObject({ active: z.boolean() }).parse(req.body);
  res.json(await setUserActive(res.locals['user'].id, z.uuid().parse(req.params.id), active));
});

storeAdminRouter.use(
  (error: unknown, _req: unknown, _res: unknown, next: (error: unknown) => void) => {
    const cause: unknown = error instanceof Error ? error.cause : undefined;
    if (cause && typeof cause === 'object' && 'code' in cause) {
      if (cause.code === '23505') return next(new AuthError(409, 'Đường dẫn đã tồn tại.'));
      if (cause.code === '23503')
        return next(new AuthError(409, 'Danh mục đang được sử dụng hoặc đã bị xóa.'));
    }
    next(error);
  },
);
