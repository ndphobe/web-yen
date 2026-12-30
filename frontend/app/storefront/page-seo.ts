import { isPlatformBrowser } from '@angular/common';
import {
  DOCUMENT,
  inject,
  Injectable,
  makeStateKey,
  PLATFORM_ID,
  REQUEST_CONTEXT,
  TransferState,
} from '@angular/core';
import { Meta } from '@angular/platform-browser';
import type { StorefrontContext } from '../../../shared/catalog.mts';

const originKey = makeStateKey<string>('storefront:origin');
const defaultImage = '/images/storefront/yen-thu-thuy.webp';
const defaultAlt = 'Tổ yến và hũ yến chưng minh họa';

@Injectable({ providedIn: 'root' })
export class PageSeo {
  readonly document = inject(DOCUMENT);
  private readonly meta = inject(Meta);
  private readonly state = inject(TransferState);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly context = inject(REQUEST_CONTEXT, {
    optional: true,
  }) as StorefrontContext | null;
  readonly origin =
    this.context?.origin ??
    (this.browser ? this.state.get(originKey, new URL(this.document.baseURI).origin) : undefined);

  constructor() {
    if (this.context?.origin) this.state.set(originKey, this.context.origin);
  }

  apply(detail: {
    title: string;
    description: string;
    path: string;
    image?: string;
    imageAlt?: string;
    type?: 'website' | 'product';
  }) {
    const description = detail.description.replace(/\s+/g, ' ').trim();
    const tags = [
      this.meta.updateTag({ name: 'description', content: description }),
      this.meta.updateTag({ property: 'og:type', content: detail.type ?? 'website' }),
      this.meta.updateTag({ property: 'og:title', content: detail.title }),
      this.meta.updateTag({ property: 'og:description', content: description }),
      this.meta.updateTag({ property: 'og:site_name', content: 'Yến sào Thu Thủy' }),
      this.meta.updateTag({ property: 'og:locale', content: 'vi_VN' }),
    ];
    let canonical: HTMLLinkElement | null = null;
    if (this.origin) {
      const url = new URL(detail.path, this.origin).href;
      tags.push(
        this.meta.updateTag({ property: 'og:url', content: url }),
        this.meta.updateTag({
          property: 'og:image',
          content: new URL(detail.image ?? defaultImage, this.origin).href,
        }),
        this.meta.updateTag({ property: 'og:image:alt', content: detail.imageAlt ?? defaultAlt }),
      );
      canonical =
        this.document.querySelector('link[data-store-canonical]') ??
        this.document.createElement('link');
      canonical.rel = 'canonical';
      canonical.setAttribute('data-store-canonical', '');
      canonical.href = url;
      if (!canonical.parentNode) this.document.head.appendChild(canonical);
    }
    return () => {
      if (!this.browser) return;
      tags.forEach((tag) => {
        if (tag) this.meta.removeTagElement(tag);
      });
      canonical?.remove();
    };
  }
}
