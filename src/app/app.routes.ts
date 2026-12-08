import { Routes } from '@angular/router';
import { adminGuard, accountGuard } from './account/access';
import { resolveCatalog, resolveHome, resolveProduct } from './storefront/catalog-client';

const authForm = () => import('./account/auth-form').then((module) => module.AuthForm);

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Yến sào Thu Thủy',
    resolve: { storefront: resolveHome },
    loadComponent: () => import('./home').then((module) => module.Home),
  },
  {
    path: 'san-pham',
    title: 'Sản phẩm | Yến sào Thu Thủy',
    resolve: { storefront: resolveCatalog },
    runGuardsAndResolvers: 'paramsOrQueryParamsChange',
    loadComponent: () => import('./storefront/product-list').then((module) => module.ProductList),
  },
  {
    path: 'san-pham/:slug',
    resolve: { storefront: resolveProduct },
    loadComponent: () => import('./storefront/product-page').then((module) => module.ProductPage),
  },
  {
    path: 'dang-nhap',
    title: 'Đăng nhập | Thu Thủy',
    loadComponent: authForm,
    data: { mode: 'login' },
  },
  {
    path: 'dang-ky',
    title: 'Đăng ký | Thu Thủy',
    loadComponent: authForm,
    data: { mode: 'register' },
  },
  {
    path: 'quen-mat-khau',
    title: 'Quên mật khẩu | Thu Thủy',
    loadComponent: authForm,
    data: { mode: 'forgot' },
  },
  {
    path: 'dat-lai-mat-khau',
    title: 'Đặt lại mật khẩu | Thu Thủy',
    loadComponent: authForm,
    data: { mode: 'reset' },
  },
  {
    path: 'tai-khoan',
    title: 'Tài khoản | Thu Thủy',
    canActivate: [accountGuard],
    loadComponent: () => import('./account/account').then((module) => module.Account),
  },
  {
    path: 'admin/dang-nhap',
    title: 'Đăng nhập quản trị | Thu Thủy',
    loadComponent: authForm,
    data: { mode: 'admin' },
  },
  {
    path: 'admin',
    title: 'Quản trị | Thu Thủy',
    canActivate: [adminGuard],
    loadComponent: () => import('./account/admin').then((module) => module.Admin),
  },
  { path: '**', redirectTo: '' },
];
