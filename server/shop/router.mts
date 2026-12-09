import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { deliveryFields } from '../../shared/delivery-validation.mts';
import { AuthError, tokenInput } from '../auth/security.mts';
import { getSessionUser } from '../auth/store.mts';
import { changeCart, databaseInt, viewCart } from './cart.mts';
import { deleteDiscount, listDiscounts, saveDiscount } from './discounts.mts';
import { ensureGuest, guestDigest } from './guest.mts';
import { listOrders, ownerOf, placeOrder, quoteOrder, readOrder, type Shopper } from './orders.mts';
import { paymentQueue, recordPayment } from './payments.mts';
import { vietQrPng } from './vietqr.mts';

const slugInput = z
  .string()
  .max(150)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const quantityInput = z.number().int().min(1).max(databaseInt);
const discountCodeInput = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9_-]{1,32}$/);
const orderCodeInput = z.string().regex(/^[A-Za-z0-9-]{1,64}$/);
const itemInput = z.strictObject({ slug: slugInput, quantity: quantityInput });
function deliveryInput(field: keyof typeof deliveryFields) {
  return z
    .string()
    .normalize()
    .trim()
    .superRefine((value, context) => {
      const message = deliveryFields[field](value);
      if (message) context.addIssue({ code: 'custom', message });
    });
}
const provinceInput = z.strictObject({
  province: deliveryInput('province'),
  item: itemInput.optional(),
  discountCode: discountCodeInput.optional(),
});
const orderInput = provinceInput.extend({
  recipientName: deliveryInput('recipientName'),
  phone: deliveryInput('phone'),
  email: deliveryInput('email')
    .transform((value) => value.toLowerCase())
    .default(''),
  district: deliveryInput('district'),
  ward: deliveryInput('ward'),
  streetAddress: deliveryInput('streetAddress'),
  note: deliveryInput('note').default(''),
  quoteId: tokenInput,
  checkoutKey: z.uuid(),
});

async function currentShopper(req: Request): Promise<Shopper> {
  const user = await getSessionUser(req);
  return { userId: user?.id, guestHash: guestDigest(req) };
}

async function cartForWrite(req: Request, res: Response) {
  const shopper = await currentShopper(req);
  return ownerOf(shopper) ?? { sessionHash: ensureGuest(req, res) };
}

export const shopRouter = Router();
shopRouter.get('/cart', async (req, res) =>
  res.json(await viewCart(ownerOf(await currentShopper(req)))),
);
shopRouter.post('/cart', async (req, res) => {
  const { slug, quantity } = itemInput.parse(req.body);
  return res.json(await changeCart(await cartForWrite(req, res), slug, quantity, 'add'));
});
shopRouter.patch('/cart/:slug', async (req, res) => {
  const slug = slugInput.parse(req.params.slug);
  const { quantity } = z.strictObject({ quantity: quantityInput }).parse(req.body);
  const owner = ownerOf(await currentShopper(req));
  if (!owner) throw new AuthError(404, 'Không tìm thấy giỏ hàng.');
  return res.json(await changeCart(owner, slug, quantity, 'set'));
});
shopRouter.delete('/cart/:slug', async (req, res) => {
  const slug = slugInput.parse(req.params.slug);
  const owner = ownerOf(await currentShopper(req));
  return res.json(owner ? await changeCart(owner, slug, 0, 'remove') : await viewCart());
});
shopRouter.post('/quote', async (req, res) => {
  const { province, item, discountCode } = provinceInput.parse(req.body);
  return res.json(await quoteOrder(await cartForWrite(req, res), province, item, discountCode));
});
shopRouter.post('/orders', async (req, res) => {
  const input = orderInput.parse(req.body);
  const shopper = await currentShopper(req);
  const owner = ownerOf(shopper);
  if (!owner) throw new AuthError(409, 'Hãy cập nhật tổng tiền trước khi đặt hàng.');
  const { code, created } = await placeOrder(shopper, owner, input);
  return res.status(created ? 201 : 200).json({ code });
});
shopRouter.get('/orders', async (req, res) =>
  res.json(await listOrders(await currentShopper(req))),
);
shopRouter.get('/orders/:code', async (req, res) => {
  const code = orderCodeInput.parse(req.params.code);
  return res.json(await readOrder(await currentShopper(req), code));
});
shopRouter.get('/orders/:code/vietqr.png', async (req, res) => {
  const code = orderCodeInput.parse(req.params.code);
  const order = await readOrder(await currentShopper(req), code);
  if (!order.bankTransfer) throw new AuthError(404, 'Mã VietQR không khả dụng cho đơn này.');
  return res
    .type('png')
    .send(await vietQrPng(order.bankTransfer.accountNumber, order.totalVnd, order.code));
});
shopRouter.post('/orders/:code/payment-report', async (req, res) => {
  z.strictObject({}).parse(req.body);
  const code = orderCodeInput.parse(req.params.code);
  const shopper = await currentShopper(req);
  await recordPayment(code, { kind: 'report', shopper });
  return res.json(await readOrder(shopper, code));
});

export const paymentAdminRouter = Router();
paymentAdminRouter.get('/payments', async (_req, res) => res.json(await paymentQueue()));
paymentAdminRouter.patch('/payments/:code', async (req, res) => {
  const code = orderCodeInput.parse(req.params.code);
  const { decision } = z.strictObject({ decision: z.enum(['confirm', 'reject']) }).parse(req.body);
  return res.json(await recordPayment(code, { kind: decision, adminId: res.locals['user'].id }));
});

const discountInput = z.strictObject({
  code: discountCodeInput,
  kind: z.enum(['percent', 'fixed']),
  value: quantityInput,
  minimumSubtotalVnd: z.number().int().min(0).max(databaseInt),
  usageLimit: quantityInput.nullable(),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime().nullable(),
  active: z.boolean(),
});

function parseDiscount(body: unknown) {
  const input = discountInput.parse(body);
  if (input.kind === 'percent' && input.value > 100) {
    throw new AuthError(400, 'Mức giảm theo phần trăm phải từ 1 đến 100.');
  }
  if (input.endsAt && Date.parse(input.endsAt) <= Date.parse(input.startsAt)) {
    throw new AuthError(400, 'Thời gian kết thúc phải sau thời gian bắt đầu.');
  }
  return input;
}

export const discountAdminRouter = Router();
discountAdminRouter.get('/discounts', async (_req, res) => res.json(await listDiscounts()));
discountAdminRouter.post('/discounts', async (req, res) =>
  res.status(201).json(await saveDiscount(res.locals['user'].id, parseDiscount(req.body))),
);
discountAdminRouter.put('/discounts/:id', async (req, res) =>
  res.json(
    await saveDiscount(
      res.locals['user'].id,
      parseDiscount(req.body),
      z.uuid().parse(req.params.id),
    ),
  ),
);
discountAdminRouter.delete('/discounts/:id', async (req, res) => {
  await deleteDiscount(res.locals['user'].id, z.uuid().parse(req.params.id));
  res.sendStatus(204);
});
