import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  imports: [RouterLink],
  styleUrl: './account.css',
  template: `
    <main class="account-shell">
      <h1>Khu vực quản trị</h1>
      <p>Các chức năng quản lý cửa hàng sẽ có ở giai đoạn tiếp theo của khu vực quản trị.</p>
      <a routerLink="/tai-khoan">Về tài khoản</a>
    </main>
  `,
})
export class Admin {}
