import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Server },
  { path: 'san-pham', renderMode: RenderMode.Server },
  { path: 'san-pham/:slug', renderMode: RenderMode.Server },
  {
    path: '**',
    renderMode: RenderMode.Client,
  },
];
