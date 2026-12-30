import { ApprovalDialog } from './approval-dialog';
import { Component, inject, OnInit, signal, viewChild } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import type { AdminUser } from '../../../shared/admin.mts';
import { authMessage } from './access';
import { AdminApi } from './admin-api';

@Component({
  imports: [ApprovalDialog, ReactiveFormsModule, RouterLink],
  templateUrl: './admin-users.html',
  styleUrls: ['./account.css', './admin-workspace.css'],
})
export class AdminUsers implements OnInit {
  private readonly approval = viewChild.required(ApprovalDialog);
  private readonly api = inject(AdminApi);
  protected readonly users = signal<AdminUser[]>([]);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly page = signal(1);
  protected readonly more = signal(false);
  protected readonly search = new FormControl('', { nonNullable: true });
  private query = '';

  ngOnInit() {
    void this.load();
  }

  protected find() {
    this.query = this.search.value.trim();
    void this.load(1);
  }

  protected async load(page = this.page()) {
    await this.run(async () => {
      const list = await this.api.users(page, this.query);
      this.users.set(list.entries);
      this.more.set(list.more);
      this.page.set(page);
    });
  }

  protected async toggle(user: AdminUser) {
    if (
      user.active &&
      !(await this.approval().ask({
        title: 'Vô hiệu hóa tài khoản',
        detail: `${user.fullName} sẽ bị đăng xuất khỏi các phiên đang mở. Bạn có thể bật lại tài khoản sau.`,
        action: 'Vô hiệu hóa',
        destructive: true,
      }))
    )
      return;
    void this.run(async () => {
      const updated = await this.api.userStatus(user.id, !user.active);
      this.users.update((list) => list.map((entry) => (entry.id === updated.id ? updated : entry)));
      this.notice.set(updated.active ? 'Đã bật lại tài khoản.' : 'Đã vô hiệu hóa tài khoản.');
    });
  }

  private async run(task: () => Promise<void>) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      await task();
    } catch (error) {
      this.error.set(authMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}
