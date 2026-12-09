import type { OrderState } from './shop.mts';

export interface AdminPage<T> {
  entries: T[];
  more: boolean;
}

export interface CategoryInput {
  slug: string;
  name: string;
  description: string;
  active: boolean;
}

export interface AdminCategory extends CategoryInput {
  id: string;
}

export interface ProductInput extends CategoryInput {
  categoryId: string;
  priceVnd: number;
  weightGrams: number;
  featured: boolean;
  images: { url: string; alt: string }[];
}

export interface AdminProduct extends ProductInput {
  id: string;
  quantity: number;
}

export interface AdminUser {
  id: string;
  fullName: string;
  email: string;
  role: 'customer' | 'admin';
  active: boolean;
}

export interface AdminAuditEntry {
  id: string;
  action: string;
  actor: string | null;
  createdAt: string;
}

export interface AdminDashboard {
  products: number;
  customers: number;
  orders: number;
  paidRevenueVnd: string;
  audit: AdminAuditEntry[];
}

export const fulfillmentActions: Partial<Record<OrderState, readonly OrderState[]>> = {
  awaiting_payment: ['cancelled'],
  payment_rejected: ['cancelled'],
  paid: ['preparing'],
  preparing: ['shipping'],
  shipping: ['delivered'],
};
