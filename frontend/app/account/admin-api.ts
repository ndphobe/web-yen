import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type {
  AdminCategory,
  AdminDashboard,
  AdminPage,
  AdminProduct,
  AdminUser,
  CategoryInput,
  ProductInput,
} from '../../../shared/admin.mts';
import type { OrderState, OrderSummary, OrderView } from '../../../shared/shop.mts';

const base = '/api/admin';

@Injectable({ providedIn: 'root' })
export class AdminApi {
  private readonly http = inject(HttpClient);

  dashboard() {
    return this.get<AdminDashboard>('/overview');
  }
  categories() {
    return this.get<AdminCategory[]>('/categories');
  }
  products(page: number, q: string) {
    return this.get<AdminPage<AdminProduct>>('/products', { page, q });
  }
  orders(page: number, q: string, status: OrderState | '') {
    return this.get<AdminPage<OrderSummary>>('/orders', status ? { page, q, status } : { page, q });
  }
  order(code: string) {
    return this.get<OrderView>(`/orders/${code}`);
  }
  users(page: number, q: string) {
    return this.get<AdminPage<AdminUser>>('/users', { page, q });
  }
  saveCategory(input: CategoryInput, id?: string) {
    return this.save('/categories', input, id);
  }
  saveProduct(input: ProductInput, id?: string) {
    return this.save('/products', input, id);
  }
  remove(path: 'products' | 'categories', id: string) {
    return firstValueFrom(this.http.delete<void>(`${base}/${path}/${id}`));
  }
  inventory(id: string, expectedQuantity: number, quantity: number) {
    return firstValueFrom(
      this.http.patch(`${base}/products/${id}/inventory`, { expectedQuantity, quantity }),
    );
  }
  orderStatus(code: string, status: OrderState) {
    return firstValueFrom(this.http.patch<OrderView>(`${base}/orders/${code}`, { status }));
  }
  userStatus(id: string, active: boolean) {
    return firstValueFrom(this.http.patch<AdminUser>(`${base}/users/${id}`, { active }));
  }

  private get<T>(path: string, params?: Record<string, string | number>) {
    return firstValueFrom(this.http.get<T>(base + path, { params, transferCache: false }));
  }
  private save(path: string, input: CategoryInput | ProductInput, id?: string) {
    return firstValueFrom(
      id
        ? this.http.put<object>(`${base}${path}/${id}`, input)
        : this.http.post<object>(base + path, input),
    );
  }
}
