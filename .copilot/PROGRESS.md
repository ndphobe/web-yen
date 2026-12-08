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
- Commit `b15e2b740a526b731e34e76dc771c4d53aaa826d` (`feat: add database models and demo seed`).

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

- Audit toàn bộ ghi nhận cảnh báo trong dependency phát triển của Angular CLI và Drizzle Kit.

## Giai đoạn 3 · Xác thực và phân quyền

- Hoàn thành đăng ký và đăng nhập email, đăng xuất, hồ sơ, địa chỉ giao hàng, khôi phục qua SMTP và đăng nhập admin tại route riêng. Express kiểm tra quyền khi mở trang quản trị và khi gọi API quản trị. Có lệnh tạo admin từ terminal.
- Thêm migrations cho phiên đăng nhập, mã khôi phục mật khẩu và liên kết tài khoản Google. Mật khẩu băm scrypt, mã phiên và mã khôi phục được lưu dạng băm, cookie phiên đặt HttpOnly và bật Secure trên HTTPS.
- Tích hợp Google OAuth với PKCE, state, nonce và kiểm tra ID token. Đăng nhập với tài khoản Google thật cần cấu hình OAuth client. Mailpit phục vụ gửi thư khôi phục trên máy local.
- Tệp chính `server/auth/`, `src/app/account/`, `db/schema.mts`, `db/migrations/0001_account_authentication.sql`, `src/server.ts`, `compose.yaml`, `.env.example`, `README.md` và cấu hình npm, Angular, TypeScript, ESLint.
- Commit `feat: add authentication and account access`. Lấy SHA checkpoint hiện tại bằng `git log -1 --format=%H -- .copilot/PROGRESS.md`.

| Lệnh hoặc phạm vi | Kết quả |
| --- | --- |
| `npm run db:migrate` | Migration xác thực áp dụng thành công trên PostgreSQL. |
| `npm run lint`, `npm run type-check`, `npm run build` | Đạt. |
| `npm test -- --watch=false`, `npm run test:db` | 2 test Angular và 3 test PostgreSQL đạt. |
| `npm run test:auth` | Đạt kiểm thử HTTP cho đăng nhập, địa chỉ, phân quyền, đổi mật khẩu một lần và thu hồi phiên. Kiểm tra redirect Google bằng cấu hình thử. |
| Chrome và Mailpit | Đăng ký, mở hồ sơ, đặt lại mật khẩu từ email và đăng nhập lại thành công. Kiểm tra giao diện mobile và desktop. |
| `npm start` | Đã kiểm tra dev server phục vụ API xác thực. |
| `npm audit --omit=dev` | 0 cảnh báo trong dependency production. |

### Việc tiếp theo

- Sau khi người dùng xác nhận, xây storefront đọc sản phẩm demo từ PostgreSQL, trang danh mục và trang chi tiết sản phẩm.
- Google OAuth mới được kiểm tra bước chuyển hướng bằng cấu hình thử. Kiểm thử với tài khoản Google thật cần OAuth client và redirect URI theo README. Giới hạn thử đăng nhập hiện lưu trong từng tiến trình Express.
- Khi tiếp tục ở session mới, chạy `git pull origin main` và `git status`, sau đó đọc `README.md`, `package.json` và tệp này.
