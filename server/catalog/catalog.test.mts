import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';
import type {
  CatalogPage,
  CatalogResult,
  HomeCatalog,
  ProductDetail,
} from '../../shared/catalog.mts';

test('catalog filters, pagination, product pages and metadata', { timeout: 20000 }, async (t) => {
  const server = spawn(process.execPath, ['dist/Web_yen/server/server.mjs'], {
    env: { ...process.env, APP_ORIGIN: '', PORT: '0' },
    windowsHide: true,
  });
  t.after(async () => {
    if (server.exitCode === null) {
      const exited = once(server, 'exit');
      server.kill();
      await exited;
    }
  });
  const [output] = await once(server.stdout, 'data', { signal: AbortSignal.timeout(8000) });
  const origin = /http:\/\/localhost:\d+/.exec(output.toString())?.[0];
  assert.ok(origin, 'Expected a local URL from the built server');

  async function get(path: string, expectedStatus = 200) {
    const response = await fetch(origin + path, { signal: AbortSignal.timeout(5000) });
    assert.equal(response.status, expectedStatus, path);
    return response;
  }
  async function value<T>(path: string): Promise<T> {
    const body = (await (await get(path)).json()) as CatalogResult<T>;
    assert.equal(body.status, 'ok', path);
    return body.value;
  }

  const home = await value<HomeCatalog>('/api/catalog/home');
  assert.equal(home.categories.length, 5);
  assert.equal(home.featured.length, 4);
  assert.match(await (await get('/')).text(), /Sản phẩm nổi bật/);
  const sorted = (query = '') => value<CatalogPage>(`/api/catalog/products?sort=price-asc${query}`);
  const pageOne = await sorted();
  const pageTwo = await sorted('&page=2');
  assert.equal(pageOne.total, 10);
  assert.equal(pageOne.products.length, 8);
  assert.equal(pageTwo.products.length, 2);
  assert.equal(pageTwo.query.page, 2);
  const all = [...pageOne.products, ...pageTwo.products];
  assert.equal(new Set(all.map(({ slug }) => slug)).size, 10);
  const prices = all.map(({ priceVnd }) => priceVnd);
  assert.deepEqual(
    prices,
    [...prices].sort((a, b) => a - b),
  );

  const searchQuery = '&q=yen+chung&category=yen-chung-san&max=100000';
  const filtered = await sorted(searchQuery);
  assert.equal(filtered.total, 2);
  assert.ok(
    filtered.products.every(
      ({ category, priceVnd }) => category.slug === 'yen-chung-san' && priceVnd <= 100000,
    ),
  );
  assert.equal((await sorted('&q=%25')).total, 0);
  assert.match(await (await get(`/san-pham?sort=price-asc${searchQuery}`)).text(), /2 sản phẩm/);
  await get('/api/catalog/products?min=10000&max=1', 400);
  await get('/api/catalog/products?sort=featured&sort=newest', 400);

  const slug = 'yen-rut-long-50g';
  const product = await value<ProductDetail>(`/api/catalog/products/${slug}`);
  assert.equal(product.quantity, 0);
  assert.equal(product.weightGrams, 50);
  assert.equal(product.image.illustration, true);
  const photo = await get(product.image.url);
  assert.equal(photo.headers.get('content-type'), 'image/webp');
  await photo.body?.cancel();

  const html = await (await get(`/san-pham/${slug}`)).text();
  assert.match(html, /<title>Yến rút lông 50 g \| Yến sào Thu Thủy<\/title>/);
  assert.match(html, /property="og:image"/);
  const json = /<script[^>]*id="store-product-schema"[^>]*>([^<]+)<\/script>/.exec(html)?.[1];
  assert.ok(json, 'Expected server-rendered Product JSON-LD');
  const offer = JSON.parse(json).offers;
  assert.equal(offer.availability, 'https://schema.org/OutOfStock');
  assert.equal(offer.priceCurrency, 'VND');
  assert.equal(offer.price, product.priceVnd);
  assert.match(
    await (await get('/san-pham/chua-co-san-pham-nay', 404)).text(),
    /Không tìm thấy sản phẩm/,
  );
});
