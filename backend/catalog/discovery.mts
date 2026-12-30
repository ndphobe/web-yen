import { Router, type Request } from 'express';
import { requestOrigin } from '../auth/security.mts';
import { publicProductSlugs } from './data.mts';

export function publicOrigin(req: Request) {
  try {
    return requestOrigin(req).origin;
  } catch {
    return undefined;
  }
}

export const discovery = Router();
discovery.get('/robots.txt', (req, res) => {
  const origin = publicOrigin(req);
  res
    .type('text')
    .set('Cache-Control', 'public, max-age=300')
    .send(
      origin
        ? `User-agent: *\nDisallow: /api/\nSitemap: ${origin}/sitemap.xml\n`
        : 'User-agent: *\nDisallow: /\n',
    );
});

discovery.get('/sitemap.xml', async (req, res) => {
  const origin = publicOrigin(req);
  if (origin) {
    try {
      const slugs = await publicProductSlugs();
      if (slugs.length + 2 <= 50_000) {
        const paths = [
          '/',
          '/san-pham',
          ...slugs.map((slug) => `/san-pham/${encodeURIComponent(slug)}`),
        ];
        const entries = paths.map(
          (path) => `  <url><loc>${(origin + path).replaceAll('&', '&amp;')}</loc></url>`,
        );
        return res
          .type('application/xml')
          .set('Cache-Control', 'public, max-age=300')
          .send(
            [
              '<?xml version="1.0" encoding="UTF-8"?>',
              '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
              ...entries,
              '</urlset>',
            ].join('\n'),
          );
      }
    } catch {
      // Return a temporary error so a catalogue interruption does not replace a valid sitemap.
    }
  }
  return res
    .status(503)
    .set({ 'Retry-After': '300', 'Cache-Control': 'no-store' })
    .send('Sitemap chưa khả dụng.');
});
