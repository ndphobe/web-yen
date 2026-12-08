# Tiến độ Yến sào Thu Thủy

## Giai đoạn 1 · Nền tảng dự án

- Hoàn thành khảo sát mã Angular 21 và Express, xác minh `origin/main`, thiết lập trang khung tiếng Việt và bảng màu, cấu hình lint, type-check và host SSR cục bộ.
- Thay đổi `angular.json`, `.gitignore`, `eslint.config.mjs`, `package.json`, `package-lock.json`, `README.md`, `src/index.html`, `src/styles.css`, `src/app/app.{ts,html,css,spec.ts}` và tệp này.
- Commit `feat: initialize storefront foundation`. Lấy SHA của checkpoint này từ bản hiện tại của tệp bằng `git log -1 --format=%H -- .copilot/PROGRESS.md`. SHA được tạo từ cả nội dung commit và mã cha, nên cùng một commit không thể ghi sẵn SHA của chính nó vào tệp.
- Kế hoạch và giả định kỹ thuật nằm trong [README.md](../README.md).

### Kiểm tra

| Lệnh hoặc phạm vi | Kết quả |
| --- | --- |
| `npm ci` | Cài đặt thành công từ lockfile. |
| `npm run lint` | Đạt, gồm TypeScript và template Angular. |
| `npm run type-check` | Đạt, gồm app và test. |
| `npm test -- --watch=false` | 2/2 test đạt. |
| `npm run build` | Đạt, tạo bundle browser, server và prerender trang chủ. |
| Chạy `dist/Web_yen/server/server.mjs` và gọi trang chủ | HTTP 200, HTML tiếng Việt có tiêu đề và liên kết liên hệ. |
| Chrome ở 390, 768 và 1440 px | Kiểm tra ảnh chụp cả ba kích thước, nội dung vừa chiều rộng và có đủ hai liên kết. |
| `npm audit --omit=dev` | 0 cảnh báo trong dependency production. |

### Việc tiếp theo

- Sau khi người dùng xác nhận, triển khai PostgreSQL, ORM, migrations, seed demo và kiểm tra khởi tạo lại database. Chọn ORM và xác nhận cách chạy PostgreSQL local trong giai đoạn này.
- `npm audit` toàn bộ báo 11 mục từ các dependency phát triển có sẵn trong phiên bản trước, gồm một mục mức cao ở `tar` bắc cầu qua Angular CLI. Thử bản vá tương thích ở lần rà soát dependency. Phương án nâng major Angular CLI cần được kiểm tra cùng Angular SSR và build.
- Khi tiếp tục ở session mới, chạy `git pull origin main` và `git status`, sau đó đọc `README.md`, `package.json` và tệp này.
