import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  imports: [RouterLink],
  template: `
    <main class="store-container store-state missing-page">
      <h1 class="store-heading">Không tìm thấy trang</h1>
      <p>Đường dẫn có thể đã thay đổi. Bạn có thể tiếp tục từ trang sản phẩm.</p>
      <a class="store-button" routerLink="/san-pham">Xem sản phẩm</a>
    </main>
  `,
  styles: '.missing-page { margin-block: 2rem; }',
})
export class NotFound {}
