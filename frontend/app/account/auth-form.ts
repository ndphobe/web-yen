import { isPlatformBrowser, Location } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, inject, OnInit, PLATFORM_ID, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { authMessage } from './access';

const formLabels = {
  login: 'Đăng nhập',
  register: 'Tạo tài khoản',
  forgot: 'Quên mật khẩu',
  reset: 'Đặt lại mật khẩu',
  admin: 'Đăng nhập quản trị',
};

@Component({
  imports: [FormsModule, RouterLink],
  templateUrl: './auth-form.html',
  styleUrl: './account.css',
})
export class AuthForm implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);
  private readonly location = inject(Location);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private token = '';
  protected readonly mode = this.route.snapshot.data['mode'] as keyof typeof formLabels;
  protected readonly heading = formLabels[this.mode];
  protected readonly error = signal('');
  protected readonly success = signal('');
  protected readonly busy = signal(false);
  protected readonly google = signal(false);
  protected email = '';
  protected fullName = '';
  protected password = '';
  protected confirmation = '';

  protected get canReset() {
    return /^[A-Za-z0-9_-]{43}$/.test(this.token);
  }

  ngOnInit() {
    if (!this.browser) return;
    if (this.mode === 'reset') {
      this.token = new URLSearchParams(this.route.snapshot.fragment ?? '').get('token') ?? '';
      if (this.canReset) this.location.replaceState('/dat-lai-mat-khau');
      else this.error.set('Hãy mở liên kết đặt lại mật khẩu trong email.');
    }
    if (this.mode === 'login') {
      const result = this.route.snapshot.queryParamMap.get('google');
      if (result === 'existing')
        this.error.set('Email đã có tài khoản. Hãy đăng nhập bằng mật khẩu.');
      else if (result) this.error.set('Chưa thể đăng nhập bằng Google. Vui lòng thử lại.');
      this.http.get<{ google: boolean }>('/api/auth/options', { transferCache: false }).subscribe({
        next: ({ google }) => this.google.set(google),
        error: () => this.google.set(false),
      });
    }
  }

  protected async submit(form: NgForm) {
    this.error.set('');
    this.success.set('');
    if (form.invalid) {
      form.control.markAllAsTouched();
      this.error.set('Hãy kiểm tra các thông tin đã nhập.');
      return;
    }
    if (
      (this.mode === 'reset' || this.mode === 'register') &&
      this.confirmation !== this.password
    ) {
      this.error.set('Hai mật khẩu chưa khớp.');
      return;
    }
    this.busy.set(true);
    try {
      const credentials = { email: this.email, password: this.password };
      switch (this.mode) {
        case 'forgot':
          await firstValueFrom(this.http.post('/api/auth/forgot-password', { email: this.email }));
          this.success.set(
            'Nếu email có tài khoản dùng mật khẩu, bạn sẽ nhận được liên kết đặt lại.',
          );
          break;
        case 'reset':
          await firstValueFrom(
            this.http.post('/api/auth/reset-password', {
              token: this.token,
              password: this.password,
            }),
          );
          this.token = '';
          this.success.set('Đã đổi mật khẩu. Bạn có thể đăng nhập bằng mật khẩu mới.');
          break;
        case 'register':
          await firstValueFrom(
            this.http.post('/api/auth/register', { ...credentials, fullName: this.fullName }),
          );
          await this.router.navigateByUrl('/tai-khoan');
          break;
        case 'login':
        case 'admin':
          await firstValueFrom(
            this.http.post(
              this.mode === 'admin' ? '/api/auth/admin-login' : '/api/auth/login',
              credentials,
            ),
          );
          await this.router.navigateByUrl(this.mode === 'admin' ? '/admin' : '/tai-khoan');
          break;
      }
      this.password = '';
      this.confirmation = '';
    } catch (error) {
      this.error.set(authMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}
