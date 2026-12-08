# Yến sào Thu Thủy

Website thương mại điện tử tiếng Việt cho cửa hàng yến sào Thu Thủy. Checkpoint hiện tại có trang giới thiệu, liên hệ trực tiếp qua Zalo và điện thoại.

## Chạy local

Môi trường đã kiểm tra dùng Node.js 24 và npm 11. Trong PowerShell, tại thư mục dự án, chạy:

```powershell
npm ci
npm start
```

Mở http://localhost:4200. Giữ terminal của `npm start` mở để Angular tự tải lại khi mã thay đổi. Chạy các lệnh kiểm tra trong terminal thứ hai hoặc nhấn `Ctrl+C` để dừng máy chủ.

```powershell
npm run lint
npm run type-check
npm test -- --watch=false
npm run build
```

Để chạy bản build SSR, dùng `npm run serve:ssr:Web_yen` và mở http://localhost:4000. Có thể đặt biến môi trường `PORT` để đổi cổng SSR. Trang khung chạy với cấu hình mặc định.

### PostgreSQL cho bản demo

Mở Docker Desktop và chờ Docker sẵn sàng. Tại thư mục dự án, chạy các lệnh PowerShell sau:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
docker compose up -d --wait postgres
npm run db:migrate
npm run db:seed
npm run test:db
```

Compose chạy PostgreSQL 17 trên `127.0.0.1:5434`. `POSTGRES_PASSWORD` đặt mật khẩu khi tạo volume lần đầu. `DATABASE_URL` là chuỗi kết nối cho migration, seed và test. Cấu hình mẫu dùng thông tin công khai dành cho local. Nếu dùng PostgreSQL có sẵn, đặt `DATABASE_URL` trỏ vào database đã tạo rồi chạy các lệnh npm ở trên. Khi dừng dịch vụ bằng `docker compose stop postgres`, dữ liệu được giữ trong volume.

Seed lần đầu thêm 10 sản phẩm minh họa thuộc 5 danh mục, có cả sản phẩm hết hàng, cùng 2 phương thức giao hàng. Giá, tồn kho và phí mẫu phục vụ kiểm thử, gồm phí giao nội thành TP.HCM 25.000 ₫ và giao toàn quốc 40.000 ₫. Chạy lại seed giữ các chỉnh sửa về giá và tồn kho. Các test database dùng dữ liệu thử trong transaction rồi rollback.

Khi thay đổi `db/schema.mts`, chạy `npm run db:generate -- --name=ten_thay_doi` và commit cả SQL lẫn metadata trong `db/migrations/`. Sau đó dùng `npm run db:migrate` để áp dụng.

## Kiến trúc và giả định

- Giữ Angular 21, TypeScript, CSS theo component, Angular SSR và Express hiện có. Express sẽ phục vụ API cùng origin để storefront và khu vực admin chia sẻ cơ chế phiên làm việc.
- Dùng PostgreSQL, Drizzle ORM và migrations SQL có phiên bản. Tiền lưu theo đơn vị đồng Việt Nam bằng số nguyên. Đơn hàng lưu địa chỉ, tên phương thức giao, tên và giá sản phẩm tại thời điểm đặt hàng.
- Xác thực email dùng mật khẩu băm và cookie phiên. Google OAuth cần thông tin cấu hình riêng. Giá, phí giao hàng, giảm giá và tồn kho được xác thực trên máy chủ.
- VietQR dùng mã đơn hàng làm nội dung chuyển khoản. Admin đối soát thủ công. Tích hợp tự động về sau đi qua lớp xử lý thanh toán dùng chung để bảo toàn quy tắc chuyển trạng thái.
- Trang khung dùng chữ thương hiệu và bảng màu trắng, vàng ánh kim, nâu đậm. Ảnh sản phẩm minh họa sẽ đi cùng storefront và được ghi rõ là ảnh minh họa.

## Các checkpoint

| Giai đoạn | Phạm vi và tiêu chí kiểm tra |
| --- | --- |
| 1. Nền tảng | Trang khung, cấu hình Git, lint, type-check, test và SSR build. |
| 2. Database | PostgreSQL, migrations, seed 8–12 sản phẩm và kiểm tra tạo lại dữ liệu demo. |
| 3. Xác thực | Đăng ký, đăng nhập, Google, khôi phục mật khẩu, hồ sơ, địa chỉ và giới hạn quyền truy cập admin. |
| 4. Storefront | Trang chủ, danh mục, lọc, tìm kiếm, sắp xếp, phân trang, trang sản phẩm và tồn kho. |
| 5. Checkout | Giỏ hàng theo phiên hoặc tài khoản, phí giao hàng, tạo đơn từ giá máy chủ, lịch sử, theo dõi và in hóa đơn. |
| 6. VietQR | Mã QR theo đơn, khách báo đã chuyển khoản, admin xác nhận hoặc từ chối và lưu lịch sử. |
| 7. Khuyến mãi | Hai loại giảm giá, điều kiện, hiệu lực, giới hạn lượt dùng và lưu số tiền giảm trong đơn. |
| 8. Admin | Dashboard, quản lý hàng hóa, hình ảnh, tồn kho, khuyến mãi, đơn hàng, người dùng, doanh thu và nhật ký. |
| 9. SEO và UX | Metadata, schema Product, sitemap, robots, trạng thái giao diện, kiểm tra responsive và rà soát bảo mật. |
| 10. Kiểm thử và bàn giao | Kiểm thử các luồng thương mại điện tử và hoàn tất tài liệu cấu hình, vận hành, mở rộng thanh toán. |

[Tình trạng checkpoint](.copilot/PROGRESS.md) ghi kết quả gần nhất và việc cần làm tiếp.
