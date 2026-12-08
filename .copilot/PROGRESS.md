# Tiến độ Yến sào Thu Thủy

## Giai đoạn 1 · Nền tảng dự án

- Hoàn thành khảo sát mã Angular 21 và Express, xác minh `origin/main`, thiết lập trang khung tiếng Việt và bảng màu, cấu hình lint, type-check và host SSR cục bộ.
- Thay đổi `angular.json`, `.gitignore`, `eslint.config.mjs`, `package.json`, `package-lock.json`, `README.md`, `src/index.html`, `src/styles.css`, `src/app/app.{ts,html,css,spec.ts}` và tệp này.
- Commit `9be18be120f23330b6dae54a6f65543a701c7a22` (`feat: initialize storefront foundation`).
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

## Giai đoạn 2 · PostgreSQL và dữ liệu demo

- Hoàn thành PostgreSQL 17 chạy local qua Compose, Drizzle ORM, migration SQL gồm 16 bảng và seed cho 10 sản phẩm, 5 danh mục và 2 phương thức giao hàng. Dữ liệu có một sản phẩm hết hàng.
- Tính giá theo số nguyên VND. Schema giữ dữ liệu tại thời điểm đặt hàng và kiểm tra các ràng buộc về tồn kho, giảm giá và tổng tiền. Trạng thái thanh toán VietQR mặc định là chờ thanh toán.
- Thay đổi `compose.yaml`, `.env.example`, `db/`, `drizzle.config.ts`, `tsconfig.db.json`, `eslint.config.mjs`, `package.json`, `package-lock.json`, `README.md` và tệp này.
- Commit `feat: add database models and demo seed`. Lấy SHA checkpoint hiện tại bằng `git log -1 --format=%H -- .copilot/PROGRESS.md`.

### Kiểm tra

| Lệnh hoặc phạm vi | Kết quả |
| --- | --- |
| `docker compose up -d --wait postgres` | PostgreSQL 17.12 healthy trên cổng local 5434. |
| `npm run db:generate` | Schema khớp migration đã tạo. |
| `npm run db:migrate` và `npm run db:seed` | Đạt trên database mới. Hai tiến trình migration đồng thời chỉ áp dụng một lần. Chạy lại seed giữ nguyên giá và tồn kho đã chỉnh sửa. |
| `npm run test:db` | 3/3 test đạt, gồm ràng buộc tồn kho, tổng tiền đơn và dữ liệu lưu theo đơn. |
| `npm run lint`, `npm run type-check`, `npm run build` | Đạt. |
| `npm test -- --watch=false` | 2/2 test Angular đạt. |
| `npm audit --omit=dev` | 0 cảnh báo trong dependency production. |

### Việc tiếp theo

- Sau khi người dùng xác nhận, triển khai xác thực, phiên đăng nhập và phân quyền. Storefront sẽ đọc dữ liệu demo ở giai đoạn 4.
- `npm audit` toàn bộ báo 15 mục trong dependency phát triển. Một mục mức cao ở `tar` qua Angular CLI đã có từ trước, và bốn mục mức trung bình thuộc chuỗi công cụ Drizzle Kit. Rà soát lại khi nâng cấp công cụ phát triển.
- Khi tiếp tục ở session mới, chạy `git pull origin main` và `git status`, sau đó đọc `README.md`, `package.json` và tệp này.
