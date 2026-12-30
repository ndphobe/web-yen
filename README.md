# Yến sào Thu Thủy

Website thương mại điện tử tiếng Việt cho cửa hàng yến sào Thu Thủy. Bản demo có storefront, tài khoản, giỏ hàng, đặt hàng và hóa đơn đơn hàng có thể in.

## Chạy local

Môi trường đã kiểm tra dùng Node.js 24 và npm 11. Cài dependencies trong PowerShell tại thư mục dự án, sau đó thiết lập PostgreSQL ở mục bên dưới:

```powershell
npm ci
```

Chạy `npm start` và mở http://localhost:4200. Giữ terminal này mở để Angular tự tải lại khi mã thay đổi. Chạy các lệnh kiểm tra trong terminal thứ hai hoặc nhấn `Ctrl+C` để dừng máy chủ.

Express đọc `.env` tại thư mục dự án khi khởi động, kể cả khi chạy trực tiếp bằng `ng serve`. Nếu vừa tạo hoặc chỉnh `.env`, hãy khởi động lại máy chủ để nhận cấu hình mới.

```powershell
npm run lint
npm run type-check
npm test -- --watch=false
npm run build
```

Để chạy bản build SSR, dùng `npm run serve:ssr:Web_yen` và mở http://localhost:4000. Có thể đặt biến môi trường `PORT` để đổi cổng SSR. Trang chủ và danh mục cần PostgreSQL đang chạy để đọc dữ liệu.

### PostgreSQL cho bản demo

Mở Docker Desktop và chờ Docker sẵn sàng. Tại thư mục dự án, chạy các lệnh PowerShell sau:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
docker compose up -d --wait postgres mailpit
npm run db:migrate
npm run db:seed
npm run test:db
```

Compose chạy PostgreSQL 17 trên `127.0.0.1:5434`. `POSTGRES_PASSWORD` đặt mật khẩu khi tạo volume lần đầu. `DATABASE_URL` là chuỗi kết nối cho migration, seed và test. Cấu hình mẫu dùng thông tin công khai dành cho local. Nếu dùng PostgreSQL có sẵn, đặt `DATABASE_URL` trỏ vào database đã tạo rồi chạy các lệnh npm ở trên. Khi dừng dịch vụ bằng `docker compose stop postgres`, dữ liệu được giữ trong volume.

Seed lần đầu thêm 10 sản phẩm minh họa thuộc 5 danh mục, có cả sản phẩm hết hàng, cùng 2 phương thức giao hàng. Giá, tồn kho và phí mẫu phục vụ kiểm thử, gồm phí giao nội thành TP.HCM 25.000 ₫ và giao toàn quốc 40.000 ₫. Chạy lại seed giữ các chỉnh sửa về giá và tồn kho. Các test database dùng dữ liệu thử trong transaction rồi rollback.

Khi thay đổi `backend/db/schema.mts`, chạy `npm run db:generate -- --name=ten_thay_doi` và commit cả SQL lẫn metadata trong `backend/db/migrations/`. Sau đó dùng `npm run db:migrate` để áp dụng.

### Tài khoản và quản trị

- Mở `/dang-ky` để tạo tài khoản khách hàng hoặc `/dang-nhap` để đăng nhập. Trang `/tai-khoan` cho phép sửa họ tên, số điện thoại và địa chỉ giao hàng. Mật khẩu dài 12–128 ký tự và được băm bằng scrypt.
- Mở `/quen-mat-khau` để yêu cầu email khôi phục. Với cấu hình mẫu SMTP, xem thư tại http://localhost:8025. Liên kết chỉ dùng một lần trong vòng 20 phút. Sau khi đổi mật khẩu, các phiên cũ bị thu hồi.
- Nếu `.env` đã có từ checkpoint PostgreSQL, bổ sung `SMTP_HOST`, `SMTP_PORT` và `SMTP_FROM` từ `.env.example` để bật Mailpit. Khi triển khai, điền SMTP của dịch vụ gửi thư và đặt `APP_ORIGIN` thành origin HTTPS công khai để bật cookie Secure và tạo liên kết đúng địa chỉ.
- Để bật Google, đặt `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET` của OAuth client loại Web application. Trong Google Cloud, thêm redirect URI khớp chính xác với origin đang dùng, ví dụ `http://localhost:4200/api/auth/google/callback`. Khi đăng nhập lần đầu bằng Google, hệ thống tạo tài khoản khách hàng dựa trên email đã xác minh. Nếu email đã tồn tại, người dùng đăng nhập bằng phương thức đã đăng ký.

Tạo quản trị viên bằng một email chưa dùng rồi đăng nhập tại `/admin/dang-nhap`. Dùng PowerShell trong terminal thứ hai:

```powershell
$env:ADMIN_EMAIL = 'admin@example.test'
$env:ADMIN_PASSWORD = Read-Host 'Mật khẩu quản trị (tối thiểu 12 ký tự)' -MaskInput
try {
  npm run auth:create-admin
} finally {
  Remove-Item Env:ADMIN_PASSWORD -ErrorAction SilentlyContinue
}
```

Khi PostgreSQL và Mailpit sẵn sàng, chạy `npm run build` rồi `npm run test:auth` để kiểm tra tài khoản và quyền quản trị qua HTTP. Test dùng tài khoản tạm và hộp thư local. Giới hạn thử đăng nhập hiện lưu trong bộ nhớ của từng tiến trình Express.

### Trang cửa hàng

- `/san-pham` hỗ trợ tìm tên có dấu hoặc không dấu, chọn danh mục, khoảng giá và sắp xếp. Mỗi trang có tối đa 8 sản phẩm. Điều kiện lọc và số trang nằm trong URL.
- `/san-pham/:slug` hiển thị chi tiết, ảnh, trọng lượng, giá, tồn kho và tiền sản phẩm theo số lượng. Đường dẫn sản phẩm đã ẩn hoặc không tồn tại trả HTTP 404.
- Bản SSR của chi tiết sản phẩm có metadata, Open Graph và dữ liệu có cấu trúc Product. `APP_ORIGIN` đặt địa chỉ công khai dùng cho canonical khi triển khai.
- Ảnh trong `frontend/public/images/storefront/` được tạo để minh họa và dùng chung theo danh mục khi chưa có ảnh sản phẩm riêng. Giá và số lượng của storefront đọc từ PostgreSQL.
- Sau khi seed dữ liệu demo và build, chạy `npm run test:catalog` để kiểm tra API danh mục, phân trang, tồn kho và HTML SSR.

### Giỏ hàng, đặt hàng và hóa đơn

- Từ trang chi tiết, chọn **Thêm vào giỏ hàng** để gom sản phẩm hoặc **Mua ngay** để đặt riêng sản phẩm đang xem. Khách dùng giỏ theo phiên trình duyệt. Khi đăng nhập, sản phẩm trong giỏ phiên được gộp vào giỏ tài khoản và kiểm tra tồn kho lại trước khi đặt.
- Điền tỉnh/thành rồi bấm **Tính phí và tổng tiền**. Bản demo áp mức nội thành cho địa chỉ nhập tỉnh/thành TP.HCM và áp mức toàn quốc cho các tỉnh/thành còn lại. Phí hiện hành được đọc từ PostgreSQL.
- Khi bấm **Đặt hàng**, máy chủ kiểm tra lại giá, phí và tồn kho. Nếu số tiền thay đổi, cập nhật tổng tiền trước khi xác nhận lại. Tạo đơn thành công giữ hàng bằng cách trừ tồn kho và đặt trạng thái **Chờ thanh toán**.
- Mở `/don-hang` hoặc mục **Lịch sử đơn hàng** trong tài khoản để theo dõi. Đơn của khách xuất hiện trên cùng trình duyệt trong thời hạn cookie phiên 30 ngày. Đơn tạo khi đã đăng nhập có thể xem lại từ thiết bị khác sau khi đăng nhập.
- Trong chi tiết đơn, chọn **Xem hóa đơn** rồi **In hóa đơn**. Hộp thoại in của trình duyệt cũng hỗ trợ lưu PDF nếu máy có tùy chọn đó.
- Chạy `npm run build` rồi `npm run test:shop` để kiểm tra luồng mua hàng. Bài test dùng một database tạm qua cùng kết nối PostgreSQL, nên tài khoản dùng cho test cần quyền tạo database.

Danh mục địa chỉ giao hàng dùng dữ liệu đóng gói từ [Vietnam Provinces Open API](https://provinces.open-api.vn/).
Bản v2 dùng tỉnh/thành và phường/xã hiện hành. Bản v1 dùng tên địa chỉ cũ và có thêm quận/huyện.

### Thanh toán VietQR qua MB Bank

- Điền `VIETQR_ACCOUNT_NUMBER` và `VIETQR_ACCOUNT_NAME` trong `.env` rồi khởi động lại máy chủ. Nếu chưa có cấu hình, cửa hàng vẫn tạo đơn và trang chi tiết báo chuyển khoản chưa khả dụng.
- Trang chi tiết hiển thị VietQR tạo ngay trên máy chủ từ tổng tiền và mã đơn, kèm thông tin nhập tay trên điện thoại. Khách bấm **Tôi đã chuyển khoản** để đưa đơn sang **Chờ xác nhận**.
- Đăng nhập quản trị và mở `/admin`. Đối chiếu mã đơn và số tiền với giao dịch thực tế trong MB Bank trước khi bấm **Xác nhận** hoặc **Từ chối**. Hai thao tác cập nhật lịch sử đơn và audit log. Nếu bị từ chối, khách liên hệ cửa hàng với mã đơn.
- Kiểm thử chạy với tài khoản mẫu trên cơ sở dữ liệu tạm. Có thể chạy lại với `npm run build` và `npm run test:shop`.

### Tự động đối soát VietQR với SePay

- Webhook nhận `POST /api/webhooks/sepay`. Chọn sự kiện **Có tiền vào**, định dạng JSON và xác thực **HMAC-SHA256**. Đặt cùng khóa HMAC (ít nhất 32 ký tự) trên SePay và trong `SEPAY_WEBHOOK_SECRET` của máy chủ. Khởi động lại máy chủ sau khi chỉnh cấu hình.
- Chọn tài khoản MB Bank khớp `VIETQR_ACCOUNT_NUMBER`. Tắt tùy chọn **Chỉ gửi khi có mã thanh toán** và bộ lọc tiền tố trên SePay để web tự đọc mã đơn `TT-…` từ nội dung chuyển khoản.
- Đơn chỉ tự chuyển sang **Đã thanh toán** khi chữ ký hợp lệ và giao dịch khớp tài khoản MB Bank, mã đơn, số tiền. Giao dịch đã ghi nhận không được dùng lại. Trường hợp không khớp vẫn có thể báo chuyển khoản để admin đối soát.
- Chạy `npm run build` rồi `npm run test:shop` để kiểm thử bằng dữ liệu mẫu ngay tại máy. Để thử với SePay Test Mode, dùng cơ sở dữ liệu và tài khoản ngân hàng mẫu cùng khóa HMAC riêng. Chọn **Nhận qua SePay CLI** và chuyển tiếp tới `http://localhost:4200/api/webhooks/sepay` bằng lệnh SePay hiển thị. Mô phỏng giao dịch tiền vào bằng số tiền và mã đơn trên trang chi tiết. Xem [hướng dẫn SePay Test Mode](https://developer.sepay.vn/vi/sepay-webhooks/test-mode/bat-dau-nhanh).
- Khi nhận giao dịch thật, cấu hình webhook Live với URL HTTPS công khai, khóa HMAC riêng và tài khoản MB Bank thực tế.

### Mã giảm giá

- Đăng nhập admin và mở `/admin/ma-giam-gia` để tạo, sửa, bật, tắt hoặc xóa mã. Giới hạn lượt dùng và thời điểm kết thúc có thể để trống. Các mốc thời gian dùng giờ Việt Nam.
- Tại thanh toán, nhập mã và bấm **Áp dụng mã và tính tổng**. Mức tối thiểu và phần giảm tính trên tiền sản phẩm. Giảm theo phần trăm làm tròn xuống đến đồng. Tiền giảm tối đa bằng tiền sản phẩm.
- Máy chủ kiểm tra lại điều kiện mã khi đặt hàng. Lượt dùng, số tiền giảm đã áp dụng và đơn hàng được lưu cùng một giao dịch. Đơn cũ vẫn hiển thị mã đã dùng sau khi mã bị sửa hoặc xóa.

### Quản trị cửa hàng

- `/admin` hiển thị số lượng đơn, sản phẩm đang bật, khách hàng đang hoạt động, tổng tiền của các đơn đã ghi nhận thanh toán và 12 thao tác quản trị gần nhất.
- `/admin/san-pham` quản lý danh mục, sản phẩm, đường dẫn ảnh và tồn kho. Ảnh dùng tệp có sẵn trong website hoặc URL HTTPS. Ẩn sản phẩm gỡ mặt hàng khỏi cửa hàng và giữ tham chiếu trong đơn cũ. Có thể xóa danh mục khi không còn sản phẩm liên kết.
- `/admin/don-hang` hỗ trợ lọc theo mã và trạng thái, xem chi tiết, chuyển đơn đã thanh toán qua các bước chuẩn bị, giao, hoàn tất. Quản trị viên có thể hủy đơn chưa báo chuyển khoản hoặc đơn bị từ chối thanh toán để trả hàng vào tồn kho. Kiểm tra giao dịch thực tế trước khi hủy. Các đơn đã trả tiền cần xử lý hoàn tiền riêng.
- `/admin/khach-hang` hỗ trợ tìm khách, vô hiệu hóa và bật lại tài khoản. Vô hiệu hóa thu hồi các phiên đăng nhập của khách. Tài khoản admin được quản lý bằng quy trình riêng.

### SEO và bảo mật khi triển khai

- Đặt `APP_ORIGIN` thành địa chỉ HTTPS công khai của website. Trang chủ, danh mục và chi tiết sản phẩm dùng địa chỉ đó cho canonical và Open Graph. Website phục vụ `/robots.txt` và `/sitemap.xml` từ cùng máy chủ.
- Sitemap gồm trang chủ, danh mục chính và sản phẩm đang hiển thị. Trang riêng tư dùng `X-Robots-Tag: noindex` và `Cache-Control: no-store`. Đăng nhập và phân quyền tiếp tục kiểm soát truy cập. Trang danh mục có từ khóa tìm kiếm, lọc giá hoặc đổi sắp xếp cũng dùng `noindex`.
- Máy chủ đặt các header chặn nhúng trong khung, ngăn suy đoán kiểu nội dung và bật HSTS khi cấu hình HTTPS. CSP giới hạn khung, đối tượng nhúng, URL cơ sở và đích gửi form. Đặt bí mật trong biến môi trường của máy chủ.
- Khi có tên miền công khai, nộp sitemap trong Google Search Console. [Hướng dẫn sitemap của Google](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)

## Kiến trúc và giả định

- Giữ Angular 21, TypeScript, CSS theo component, Angular SSR và Express hiện có. Express sẽ phục vụ API cùng origin để storefront và khu vực admin chia sẻ cơ chế phiên làm việc.
- Dùng PostgreSQL, Drizzle ORM và migrations SQL có phiên bản. Tiền lưu theo đơn vị đồng Việt Nam bằng số nguyên. Đơn hàng lưu địa chỉ, tên phương thức giao, tên và giá sản phẩm tại thời điểm đặt hàng.
- Xác thực email dùng mật khẩu băm và cookie phiên. Google OAuth cần thông tin cấu hình riêng. Giá, phí giao hàng, giảm giá và tồn kho được xác thực trên máy chủ.
- VietQR dùng mã đơn hàng làm nội dung chuyển khoản. SePay có thể tự động đối soát khi được cấu hình. Admin có thể xử lý các yêu cầu đối soát thủ công.
- Storefront dùng chữ thương hiệu với bảng màu trắng, vàng ánh kim và nâu đậm. Ảnh minh họa được ghi chú trên giao diện.

## Bàn giao và kiểm thử

### Chạy từ bản clone mới

Chạy trong PowerShell tại thư mục dự án khi Docker Desktop đã sẵn sàng. Sau khi máy chủ khởi động, mở [cửa hàng](http://localhost:4200). Dùng mục **Tài khoản và quản trị** để tạo tài khoản admin ở lần chạy đầu.

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm ci
docker compose up -d --wait postgres mailpit
npm run db:migrate
npm run db:seed
npm start
```

Giữ terminal chạy `npm start` và mở terminal thứ hai để chạy `npm run verify`. Lệnh này chạy lint, type-check, test Angular, build SSR và kiểm thử database, xác thực, danh mục, đặt hàng, VietQR và quản trị. Dùng database demo đã seed và Mailpit local. Tài khoản PostgreSQL cần quyền tạo database tạm cho bộ test đặt hàng.

### Tệp và cấu hình chính

| Tệp hoặc thư mục | Dùng khi cần |
| --- | --- |
| `.env.example`, `compose.yaml` | Khởi tạo cấu hình local, PostgreSQL và Mailpit. |
| `frontend/app/`, `frontend/public/` | Giao diện Angular, CSS, dialog và ảnh. |
| `backend/server.ts`, `backend/shop/`, `backend/admin/`, `backend/auth/` | Express SSR, API đặt hàng, thanh toán, quản trị và tài khoản. |
| `backend/db/` | Schema PostgreSQL, migrations và seed demo. |
| `shared/` | Kiểu dữ liệu API dùng chung giữa frontend và backend. |

`DATABASE_URL` là cấu hình bắt buộc để dùng dữ liệu. `POSTGRES_PASSWORD` khởi tạo dịch vụ PostgreSQL local qua Compose. Khi dùng tên miền công khai, cấu hình `APP_ORIGIN` qua HTTPS. Điền biến `SMTP_*` để gửi thư, `GOOGLE_CLIENT_*` để bật Google, `VIETQR_ACCOUNT_*` để hiển thị QR và `SEPAY_WEBHOOK_SECRET` để nhận webhook tự động.

### Phạm vi vận hành

- Kiểm thử Google OAuth tự động xác minh điều hướng. Đăng nhập Google thực tế cần OAuth client riêng. Chuyển khoản thật cần liên kết MB Bank, cấu hình SePay Live và webhook HTTPS như mục **Tự động đối soát VietQR với SePay**.
- Admin quản lý ảnh qua URL. Đơn đã thanh toán dùng quy trình hoàn tiền riêng. Lịch sử đơn của khách vãng lai gắn với cookie trên trình duyệt.

### Cấu hình bán hàng thật

1. Chuẩn bị máy chủ Node và PostgreSQL. Tại môi trường triển khai, đặt `DATABASE_URL` và `APP_ORIGIN=https://ten-mien-cua-ban`. Proxy HTTPS cần chuyển tiếp đúng hostname. Angular dùng hostname trong `APP_ORIGIN` để render SSR. [Cấu hình host Angular SSR](https://angular.dev/best-practices/security#preventing-server-side-request-forgery-ssrf)
2. Chạy `npm ci`, `npm run db:migrate`, `npm run build` và khởi động bằng `npm run serve:ssr:Web_yen`. Backend phục vụ API và bản Angular đã build trên cùng origin. Tạo admin rồi nhập mô tả, ảnh thật, quy cách và tồn kho. Đặt mức phí tại mục **Phí giao hàng** trên trang `/admin`. Lệnh `db:seed` dùng cho môi trường demo.
3. Đặt `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` và URI callback `https://ten-mien-cua-ban/api/auth/google/callback` trong Google Cloud. Cấu hình tài khoản SMTP, địa chỉ gửi đã được nhà cung cấp xác minh và TLS.
4. Đặt `VIETQR_ACCOUNT_NUMBER`, `VIETQR_ACCOUNT_NAME` và `SEPAY_WEBHOOK_SECRET`. Cấu hình SePay Live gửi giao dịch tiền vào đến `https://ten-mien-cua-ban/api/webhooks/sepay`. Đối chiếu số tài khoản với thông tin hiển thị trong SePay.
5. Chạy `npm run check:live`. Lệnh kiểm tra cấu hình, kết nối PostgreSQL, dữ liệu storefront và kết nối SMTP qua TLS. Sau khi tên miền hoạt động, kiểm tra đăng nhập bằng Google, nhận thư đặt lại mật khẩu và xác nhận webhook với giao dịch thực tế do chủ cửa hàng thực hiện.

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
