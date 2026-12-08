import { Router, type Response } from 'express';
import { catalogStatus, type CatalogResult } from '../../shared/catalog.mts';
import { catalog } from './data.mts';

export const catalogRouter = Router();
catalogRouter.use((_request, response, next) => {
  response.set('Cache-Control', 'no-store');
  next();
});

function send<T>(response: Response, result: CatalogResult<T>) {
  return response.status(catalogStatus[result.status]).json(result);
}

catalogRouter.get('/home', async (_request, response) => send(response, await catalog.home()));
catalogRouter.get('/products', async (request, response) =>
  send(response, await catalog.list(request.query)),
);
catalogRouter.get('/products/:slug', async (request, response) =>
  send(response, await catalog.detail(request.params.slug)),
);
