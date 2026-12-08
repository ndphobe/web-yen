import { HttpClient } from '@angular/common/http';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AccountUser, AddressFields, authMessage, SavedAddress } from './access';

function emptyAddress(): AddressFields {
  return { recipientName: '', phone: '', province: '', district: '', ward: '', streetAddress: '' };
}

@Component({
  imports: [FormsModule, RouterLink],
  templateUrl: './account.html',
  styleUrl: './account.css',
})
export class Account implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  protected readonly person = signal<AccountUser | null>(null);
  protected readonly addresses = signal<SavedAddress[]>([]);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected profile = { fullName: '', phone: '' };
  protected draft = emptyAddress();
  protected editing: string | null = null;
  protected deleting: string | null = null;
  protected readonly addressFields = [
    { key: 'recipientName', label: 'Họ tên người nhận', autocomplete: 'shipping name', max: 100 },
    { key: 'phone', label: 'Điện thoại người nhận', autocomplete: 'shipping tel', max: 12 },
    { key: 'province', label: 'Tỉnh/thành', autocomplete: 'shipping address-level1', max: 100 },
    { key: 'district', label: 'Quận/huyện', autocomplete: 'shipping address-level2', max: 100 },
    { key: 'ward', label: 'Phường/xã', autocomplete: 'shipping address-level3', max: 100 },
    {
      key: 'streetAddress',
      label: 'Địa chỉ cụ thể',
      autocomplete: 'shipping street-address',
      max: 200,
    },
  ] as const;

  async ngOnInit() {
    try {
      const [user, addresses] = await Promise.all([
        firstValueFrom(this.http.get<AccountUser | null>('/api/auth/me', { transferCache: false })),
        firstValueFrom(
          this.http.get<SavedAddress[]>('/api/account/addresses', { transferCache: false }),
        ),
      ]);
      if (!user) {
        await this.router.navigateByUrl('/dang-nhap');
        return;
      }
      this.person.set(user);
      this.profile = { fullName: user.fullName, phone: user.phone ?? '' };
      this.addresses.set(addresses);
    } catch (error) {
      this.error.set(authMessage(error));
    } finally {
      this.loading.set(false);
    }
  }

  private async action(work: () => Promise<void>) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      await work();
    } catch (error) {
      this.error.set(authMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async saveProfile(form: NgForm) {
    if (form.invalid) {
      this.error.set('Hãy kiểm tra lại họ tên và số điện thoại.');
      return;
    }
    await this.action(async () => {
      const user = await firstValueFrom(
        this.http.patch<AccountUser>('/api/account/profile', {
          fullName: this.profile.fullName,
          phone: this.profile.phone.trim() || null,
        }),
      );
      this.person.set(user);
      this.profile = { fullName: user.fullName, phone: user.phone ?? '' };
      this.notice.set('Đã lưu thông tin cá nhân.');
    });
  }

  protected showAddress(address?: SavedAddress) {
    this.editing = address?.id ?? null;
    this.draft = address
      ? {
          recipientName: address.recipientName,
          phone: address.phone,
          province: address.province,
          district: address.district,
          ward: address.ward,
          streetAddress: address.streetAddress,
        }
      : emptyAddress();
  }

  protected async saveAddress(form: NgForm) {
    if (form.invalid) {
      this.error.set('Hãy điền đủ thông tin địa chỉ.');
      return;
    }
    await this.action(async () => {
      const address = await firstValueFrom(
        this.editing
          ? this.http.patch<SavedAddress>(`/api/account/addresses/${this.editing}`, this.draft)
          : this.http.post<SavedAddress>('/api/account/addresses', this.draft),
      );
      this.addresses.update((addresses) =>
        this.editing
          ? addresses.map((item) => (item.id === address.id ? address : item))
          : [...addresses, address],
      );
      this.showAddress();
      form.resetForm(this.draft);
      this.notice.set('Đã lưu địa chỉ.');
    });
  }

  protected async removeAddress(id: string) {
    await this.action(async () => {
      await firstValueFrom(this.http.delete(`/api/account/addresses/${id}`));
      this.addresses.update((addresses) => addresses.filter((address) => address.id !== id));
      if (this.editing === id) this.showAddress();
      this.deleting = null;
      this.notice.set('Đã xóa địa chỉ.');
    });
  }

  protected async logout() {
    await this.action(async () => {
      await firstValueFrom(this.http.post('/api/auth/logout', {}));
      await this.router.navigateByUrl('/dang-nhap');
    });
  }
}
