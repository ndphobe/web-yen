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

Để chạy bản build SSR, dùng `npm run serve:ssr:Web_yen` và mở http://localhost:4000. Có thể đặt biến môi trường `PORT` để đổi cổng SSR. Checkpoint này chạy với cấu hình mặc định, không cần tệp `.env`.

## Kiến trúc và giả định

- Giữ Angular 21, TypeScript, CSS theo component, Angular SSR và Express hiện có. Express sẽ phục vụ API cùng origin để storefront và khu vực admin chia sẻ cơ chế phiên làm việc.
- Dự kiến dùng PostgreSQL, migrations có phiên bản và seed riêng cho bản demo. Database cục bộ sẽ chạy được với cấu hình mẫu.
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
