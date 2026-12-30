import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

export interface AccountUser {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: 'customer' | 'admin';
}

export interface AddressFields {
  recipientName: string;
  phone: string;
  province: string;
  district: string;
  ward: string;
  streetAddress: string;
}

export interface SavedAddress extends AddressFields {
  id: string;
}

function permissionGuard(admin: boolean) {
  return () => {
    const http = inject(HttpClient);
    const router = inject(Router);
    const login = router.parseUrl(admin ? '/admin/dang-nhap' : '/dang-nhap');
    return http
      .get<AccountUser | null>(admin ? '/api/admin/access' : '/api/auth/me', {
        transferCache: false,
      })
      .pipe(
        map((user) => (user ? true : login)),
        catchError(() => of(login)),
      );
  };
}

export const accountGuard = permissionGuard(false);
export const adminGuard = permissionGuard(true);

export function authMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse && typeof error.error?.message === 'string') {
    return error.error.message;
  }
  return 'Không thể kết nối. Vui lòng thử lại.';
}
