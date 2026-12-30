import { Routes } from '@angular/router';
import { adminGuard, accountGuard } from './account/access';
import { resolveCatalog, resolveHome, resolveProduct } from './storefront/catalog-client';

const authForm = () => import('./account/auth-form').then((module) => module.AuthForm);
const orderPage = () => import('./shop/order-page').then((module) => module.OrderPage);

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
    path: 'admin/san-pham',
    title: 'Sản phẩm và danh mục | Thu Thủy',
    canActivate: [adminGuard],
    loadComponent: () => import('./account/admin-catalog').then((module) => module.AdminCatalog),
  },
  {
    path: 'admin/don-hang',
    title: 'Quản lý đơn hàng | Thu Thủy',
    canActivate: [adminGuard],
    loadComponent: () => import('./account/admin-orders').then((module) => module.AdminOrders),
  },
  {
    path: 'admin/khach-hang',
    title: 'Quản lý khách hàng | Thu Thủy',
    canActivate: [adminGuard],
    loadComponent: () => import('./account/admin-users').then((module) => module.AdminUsers),
  },
  {
    path: 'admin/ma-giam-gia',
    title: 'Mã giảm giá | Thu Thủy',
    canActivate: [adminGuard],
    loadComponent: () => import('./account/discount-admin').then((module) => module.DiscountAdmin),
  },
  {
    path: 'admin',
    title: 'Quản trị | Thu Thủy',
    canActivate: [adminGuard],
    loadComponent: () => import('./account/admin').then((module) => module.Admin),
  },
  {
    path: 'gio-hang',
    title: 'Giỏ hàng | Thu Thủy',
    loadComponent: () => import('./shop/cart-page').then((module) => module.CartPage),
  },
  {
    path: 'thanh-toan',
    title: 'Đặt hàng | Thu Thủy',
    loadComponent: () => import('./shop/checkout').then((module) => module.Checkout),
  },
  {
    path: 'don-hang',
    title: 'Đơn hàng | Thu Thủy',
    loadComponent: () => import('./shop/order-history').then((module) => module.OrderHistory),
  },
  {
    path: 'don-hang/:code/hoa-don',
    title: 'Hóa đơn | Thu Thủy',
    data: { invoice: true },
    loadComponent: orderPage,
  },
  { path: 'don-hang/:code', title: 'Chi tiết đơn hàng | Thu Thủy', loadComponent: orderPage },
  {
    path: '**',
    title: 'Không tìm thấy trang | Thu Thủy',
    loadComponent: () => import('./not-found').then((module) => module.NotFound),
  },
];
