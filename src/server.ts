import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadEnvFile } from 'node:process';
import { storeAdminRouter } from '../server/admin/router.mts';
import {
  accountRouter,
  adminRouter,
  authErrorHandler,
  authRouter,
  startPrivateRoutes,
} from '../server/auth/router.mts';
import { getSessionUser } from '../server/auth/store.mts';
import { catalog } from '../server/catalog/data.mts';
import { catalogRouter } from '../server/catalog/router.mts';
import type { StorefrontContext } from '../shared/catalog.mts';
import { discountAdminRouter, paymentAdminRouter, shopRouter } from '../server/shop/router.mts';
import { sepayRouter } from '../server/shop/sepay.mts';

// The Angular CLI can start the Express handler directly, outside the npm start script.
if (existsSync('.env')) loadEnvFile();

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();

const privateRoutes = startPrivateRoutes();
app.use('/api/auth', privateRoutes, authRouter);
app.use('/api/account', privateRoutes, accountRouter);
app.use(
  '/api/admin',
  privateRoutes,
  adminRouter,
  paymentAdminRouter,
  discountAdminRouter,
  storeAdminRouter,
);
app.use('/api/catalog', catalogRouter);
app.use('/api/shop', privateRoutes, shopRouter);
app.use('/api/webhooks/sepay', sepayRouter);
app.use('/api', (_req, res) => res.status(404).json({ message: 'Không tìm thấy yêu cầu.' }));
app.use('/api', authErrorHandler);

app.get(/^\/(?:gio-hang|thanh-toan|don-hang)(?:\/.*)?$/, (_req, res, next) => {
  res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
  next();
});

app.get(/^\/(?:tai-khoan|admin)(?:\/|$)/, async (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (req.path.replace(/\/$/, '') === '/admin/dang-nhap') return next();
  const admin = /^\/admin(?:\/|$)/.test(req.path);
  try {
    const user = await getSessionUser(req);
    if (!user || (admin && user.role !== 'admin')) {
      return res.redirect(admin ? '/admin/dang-nhap' : '/dang-nhap');
    }
    return next();
  } catch {
    return res.status(503).send('Dịch vụ tài khoản đang gián đoạn.');
  }
});

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
const storefrontContext: StorefrontContext = { catalog, origin: process.env['APP_ORIGIN'] };
app.use((req, res, next) => {
  angularApp
    .handle(req, storefrontContext)
    .then((response) => (response ? writeResponseToNodeResponse(response, res) : next()))
    .catch(next);
});

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = Number(process.env['PORT'] || 4000);
  const server = app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    const address = server.address();
    const boundPort = address && typeof address === 'object' ? address.port : port;
    console.log(`Node Express server listening on http://localhost:${boundPort}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);
