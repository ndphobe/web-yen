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
  const homeResponse = await get('/');
  assert.equal(homeResponse.headers.get('x-powered-by'), null);
  assert.equal(homeResponse.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(homeResponse.headers.get('x-frame-options'), 'DENY');
  assert.match(homeResponse.headers.get('content-security-policy') ?? '', /frame-ancestors 'none'/);
  const homeHtml = await homeResponse.text();
  assert.match(homeHtml, /Sản phẩm nổi bật/);
  assert.match(homeHtml, /property="og:site_name"/);
  assert.ok(homeHtml.includes(`href="${origin}/"`));
  const robots = await get('/robots.txt');
  assert.match(robots.headers.get('content-type') ?? '', /^text\/plain/);
  assert.ok((await robots.text()).includes(`Sitemap: ${origin}/sitemap.xml`));
  const sorted = (query = '') => value<CatalogPage>(`/api/catalog/products?sort=price-asc${query}`);
  const pageOne = await sorted();
  const pageTwo = await sorted('&page=2');
  assert.equal(pageOne.total, 10);
  assert.equal(pageOne.products.length, 8);
  assert.equal(pageTwo.products.length, 2);
  assert.equal(pageTwo.query.page, 2);
  const all = [...pageOne.products, ...pageTwo.products];
  assert.equal(new Set(all.map(({ slug }) => slug)).size, 10);
  const sitemapResponse = await get('/sitemap.xml');
  assert.match(sitemapResponse.headers.get('content-type') ?? '', /^application\/xml/);
  const sitemap = await sitemapResponse.text();
  assert.equal(sitemap.match(/<loc>/g)?.length, all.length + 2);
  for (const product of all)
    assert.ok(sitemap.includes(`<loc>${origin}/san-pham/${product.slug}</loc>`));
  assert.doesNotMatch(sitemap, /\/admin|\/thanh-toan|\/don-hang/);
  const listHtml = await (await get('/san-pham?page=2')).text();
  assert.ok(listHtml.includes(`href="${origin}/san-pham?page=2"`));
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
  const searchPage = await get(`/san-pham?sort=price-asc${searchQuery}`);
  assert.equal(searchPage.headers.get('x-robots-tag'), 'noindex, follow');
  assert.match(await searchPage.text(), /2 sản phẩm/);
  await get('/api/catalog/products?min=10000&max=1', 400);
  await get('/api/catalog/products?sort=featured&sort=newest', 400);

  const slug = 'yen-rut-long-50g';
  const product = await value<ProductDetail>(`/api/catalog/products/${slug}`);
  assert.equal(product.quantity, 0);
  assert.equal(product.weightGrams, 50);
  assert.equal(product.image.illustration, true);
  const photo = await get(product.image.url);
  assert.equal(photo.headers.get('content-type'), 'image/webp');
  assert.match(photo.headers.get('cache-control') ?? '', /max-age=3600/);
  await photo.body?.cancel();

  const html = await (await get(`/san-pham/${slug}`)).text();
  assert.match(html, /<title>Yến rút lông 50 g \| Yến sào Thu Thủy<\/title>/);
  assert.match(html, /property="og:image"/);
  assert.ok(html.includes(`href="${origin}/san-pham/${slug}"`));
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
  assert.match(await (await get('/duong-dan-khong-ton-tai', 404)).text(), /Không tìm thấy trang/);
  for (const path of [
    '/admin/dang-nhap',
    '/dang-ky',
    '/dat-lai-mat-khau',
    '/gio-hang',
    '/don-hang',
  ]) {
    const privatePage = await get(path);
    assert.equal(privatePage.headers.get('x-robots-tag'), 'noindex');
    assert.equal(privatePage.headers.get('cache-control'), 'no-store');
    assert.equal(privatePage.headers.get('referrer-policy'), 'no-referrer');
    await privatePage.body?.cancel();
  }
});
