import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Server },
  { path: 'san-pham', renderMode: RenderMode.Server },
  { path: 'san-pham/:slug', renderMode: RenderMode.Server },
  ...[
    'dang-nhap',
    'dang-ky',
    'quen-mat-khau',
    'dat-lai-mat-khau',
    'tai-khoan',
    'admin',
    'admin/dang-nhap',
    'admin/san-pham',
    'admin/don-hang',
    'admin/khach-hang',
    'admin/ma-giam-gia',
    'gio-hang',
    'thanh-toan',
    'don-hang',
    'don-hang/:code',
    'don-hang/:code/hoa-don',
  ].map<ServerRoute>((path) => ({ path, renderMode: RenderMode.Client })),
  { path: '**', status: 404, renderMode: RenderMode.Server },
];
