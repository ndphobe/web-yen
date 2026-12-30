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
- Commit `c35f5b5319c76216519a6b8156ad1be88df68268` (`feat: add authentication and account access`).

| Lệnh hoặc phạm vi | Kết quả |
| --- | --- |
| `npm run db:migrate` | Migration xác thực áp dụng thành công trên PostgreSQL. |
| `npm run lint`, `npm run type-check`, `npm run build` | Đạt. |
| `npm test -- --watch=false`, `npm run test:db` | 2 test Angular và 3 test PostgreSQL đạt. |
| `npm run test:auth` | Đạt kiểm thử HTTP cho đăng nhập, địa chỉ, phân quyền, đổi mật khẩu một lần và thu hồi phiên. Kiểm tra redirect Google bằng cấu hình thử. |
| Chrome và Mailpit | Đăng ký, mở hồ sơ, đặt lại mật khẩu từ email và đăng nhập lại thành công. Kiểm tra giao diện mobile và desktop. |
| `npm start` | Đã kiểm tra dev server phục vụ API xác thực. |
| `npm audit --omit=dev` | 0 cảnh báo trong dependency production. |

- Google OAuth mới được kiểm tra bước chuyển hướng bằng cấu hình thử. Kiểm thử với tài khoản Google thật cần OAuth client và redirect URI theo README. Giới hạn thử đăng nhập hiện lưu trong từng tiến trình Express.

## Giai đoạn 4 · Trang cửa hàng

- Trang chủ có banner, danh mục, sản phẩm nổi bật, thông tin cam kết, đánh giá minh họa, FAQ và liên hệ. Trang danh mục tìm kiếm có dấu hoặc không dấu, lọc nhóm và khoảng giá, sắp xếp, phân trang 8 sản phẩm mỗi trang và hiển thị tồn kho.
- Chi tiết sản phẩm hiển thị ảnh, mô tả, trọng lượng, giá, tồn kho, số lượng và phép tính tiền sản phẩm. SSR đọc PostgreSQL và trả metadata, Open Graph, canonical, Product JSON-LD và HTTP 404 khi thiếu sản phẩm.
- Tệp chính `server/catalog/`, `server/database.mts`, `shared/catalog.mts`, `src/app/storefront/`, `src/app/home.*`, `public/images/storefront/`, cấu hình route Angular, Express, npm và README.
- Commit `95f4d53859e395b62abe66632efd4c832cedd562` (`feat: add storefront catalog and product pages`).

| Lệnh hoặc phạm vi | Kết quả |
| --- | --- |
| `npm run lint`, `npm run type-check`, `npm run build` | Đạt. |
| `npm test -- --watch=false`, `npm run test:db`, `npm run test:auth` | 2 test Angular, 3 test PostgreSQL và kiểm thử tích hợp xác thực đạt. |
| `npm run test:catalog` | Đạt trên dữ liệu demo, gồm lọc, phân trang, giá, tồn kho, ảnh WebP, metadata, JSON-LD và HTTP 404. |
| Chrome ở 390, 768 và 1440 px | Kiểm tra trang chủ, danh mục, chi tiết, kết hợp bộ lọc và cập nhật số lượng. |
| Dev server Angular | Đọc được PostgreSQL và render metadata trang chi tiết qua SSR. |

### Ảnh minh họa

Ảnh tạo bằng ImageGen tích hợp, lưu dưới `public/images/storefront/` ở định dạng WebP. Prompt đã dùng:

- `yen-thu-thuy.webp`
  Use case: ads-marketing. Horizontal luxury Vietnamese bird's nest ecommerce banner photograph. On the right half, one deep warm-ivory porcelain plate supports two authentic dried edible swiftlet bird nest cups made of densely interlaced wispy translucent cream strands (not a twig nest, no eggs), beside a single plain small cylindrical glass preserve jar with brushed pale-gold lid, slightly behind. Styled on warmly lit pale limestone and ivory linen with an elegant folded edge. Warm photographic editorial lighting from upper right, crisp textures, natural shadows, studio quality. Balanced closeup with the product cluster centered toward the right and usable ivory negative space in the left third. Cropping safe at all outer edges. No text, no labels, no logo, no watermark, no people, no props beyond described.

- `yen-tho.webp`
  Use case: product-mockup. Square ecommerce photograph of two small unprocessed edible swiftlet bird's nest cups made of fine tangled ivory strands with sparse fine dark feather flecks. Centered on a cream ceramic plate against pale warm stone, camera at a gentle 35 degree overhead angle, soft right daylight, authentic food editorial detail. Spacious boundaries for cropping, no eggs, twigs, labels, text, or watermarks.

- `yen-tinh-che.webp`
  Use case: product-mockup. Square ecommerce photograph of two cleaned and reshaped Vietnamese edible bird's nest cups, pale ivory translucent threads tightly layered into rounded cup shapes, without feather flecks. Centered on warm off-white handmade ceramic against pale sand limestone, camera at a gentle 35 degree overhead angle, soft right daylight, authentic food editorial detail. Spacious boundaries. No eggs, twigs, labels, text, or watermarks.

- `yen-rut-long.webp`
  Use case: product-mockup. Square ecommerce photograph of one hand-cleaned intact edible swiftlet bird's nest cup, a thin irregular crescent formed from densely interlaced ivory translucent wisps and upright fibrous edges, one small flake beside it. Centered on a warm off-white stoneware dish against pale warm stone background, camera at a gentle 35 degree overhead angle, soft right daylight. Spacious boundaries. No eggs, twigs, labels, text, or watermarks.

- `yen-chung-san.webp`
  Use case: product-mockup. Square ecommerce photograph of two petite squat plain glass jars of Vietnamese ready-to-eat bird's nest dessert, showing delicate translucent white bird's nest strands suspended in clear pale-gold liquid. Simple brushed champagne-gold lids; no labels. Centered on a pale limestone slab, off-white background, soft right daylight, gentle shadow. Spacious boundaries. No text, no watermark, no spoon.

- `set-qua-tang.webp`
  Use case: product-mockup. Square ecommerce photograph of a small open premium ivory presentation box with unprinted champagne-satin interior containing six squat glass jars with brushed gold lids of Vietnamese bird's nest dessert. A plain pale gold fabric ribbon lies beside the box. Centered on pale limestone, warm ivory background, soft right daylight and restrained fine-food editorial art direction. Spacious boundaries. No text, no branding, no logos, no watermark.

## Giai đoạn 5 · Giỏ hàng, đặt hàng và hóa đơn

- Thêm giỏ hàng cho khách và tài khoản, gộp giỏ khi đăng nhập, cập nhật số lượng, xóa sản phẩm và ước tính phí. Nút “Mua ngay” đặt riêng sản phẩm đang xem.
- Hoàn thành checkout với thông tin nhận hàng, địa chỉ đã lưu, phí giao trước khi đặt và đối chiếu lại giá, phí và tồn kho bằng PostgreSQL. Cùng một yêu cầu gửi lại trả cùng mã đơn. Tạo đơn, snapshot hóa đơn, dòng lịch sử, bản ghi thanh toán chờ xử lý và trừ tồn kho trong một giao dịch.
- Trang lịch sử, theo dõi và hóa đơn dùng quyền tài khoản hoặc cookie khách 30 ngày. Checkout phân loại TP.HCM theo mức phí nội thành trong bản demo. Hóa đơn dùng API in của trình duyệt.
- Tệp chính `server/shop/`, `shared/shop.mts`, `src/app/shop/`, `db/schema.mts`, `db/migrations/0002_checkout_order_access.sql`, route và giao diện storefront, `src/server.ts` và `README.md`.
- Commit `86ba073612958692a7648b0e3b7b466c8595aee0` (`feat: add cart checkout and order invoices`).

| Lệnh hoặc phạm vi | Kết quả |
| --- | --- |
| `npm run db:migrate`, `npm run db:generate` | Migration áp dụng thành công; schema khớp migration đã ghi. |
| `npm run lint`, `npm run type-check`, `npm run build` | Đạt. |
| `npm test -- --watch=false`, `npm run test:db`, `npm run test:auth`, `npm run test:catalog` | Kiểm thử hồi quy đạt. |
| `npm run test:shop` | Đạt trên PostgreSQL tạm. Kiểm tra phí, giá thay đổi, gộp giỏ, retry đồng thời, tranh tồn kho và quyền xem đơn. |
| Chrome 390 và 1440 px | Kiểm tra thêm giỏ, chỉnh số lượng, mua ngay, checkout, lịch sử, theo dõi, hóa đơn và xuất bản in. |

### Hộp chọn địa chỉ giao hàng

- Ba ô tỉnh/thành, quận/huyện và phường/xã mở cùng một hộp chọn. Danh mục mặc định dùng địa chỉ hiện hành. Chọn danh mục địa chỉ cũ để chọn thêm quận/huyện. Hai danh mục JSON được phục vụ cùng website.
- Đã kiểm tra lint, kiểu dữ liệu, build, kiểm thử tích hợp shop với PostgreSQL và thao tác trên Chrome ở 390 và 1440 px. Đổi khu vực đặt lại lựa chọn phụ thuộc, hủy giữ giá trị đã áp dụng và phép tính phí dùng tỉnh/thành đã chọn.
- Hộp chọn có nút đóng ở tiêu đề. Trên điện thoại, hộp nằm sát đáy màn hình, phần nội dung cuộn riêng và nút áp dụng luôn hiện. Kiểm tra thêm ở 320 px, gồm nút đóng và phím Escape.

## Giai đoạn 6 · VietQR và đối soát thủ công

- Trang chi tiết đơn tạo VietQR của MB Bank trên máy chủ theo mã đơn và tổng tiền. Tài khoản nhận lấy từ `.env`. Trang khách và ảnh QR dùng cùng kiểm tra quyền sở hữu đơn.
- Khách báo đã chuyển khoản, đơn chuyển sang **Chờ xác nhận**. Admin đối soát giao dịch và chọn **Xác nhận** hoặc **Từ chối** tại `/admin`. Cập nhật thanh toán, trạng thái đơn và lịch sử trong cùng giao dịch PostgreSQL. Quyết định của admin có audit log.
- Đã kiểm tra lint, type-check, build, shop và auth. Kiểm thử trên Chrome với tài khoản ngân hàng mẫu, giải mã PNG để kiểm tra BIN, tài khoản, số tiền, mã đơn và CRC. Chưa thực hiện giao dịch ngân hàng thật.
- Thêm webhook SePay xác thực HMAC để duyệt tự động khi đúng tài khoản MB, mã đơn và số tiền. Đã thử chữ ký sai, quá hạn, giao dịch lệch và gửi trùng trên PostgreSQL tạm. Chrome tự cập nhật trạng thái sau khi nhận webhook giả lập. Cấu hình SePay Test Mode và Live được ghi trong README.

## Giai đoạn 7 · Mã giảm giá

- Admin tạo, sửa, bật, tắt và xóa mã với giá trị cố định hoặc phần trăm, tiền sản phẩm tối thiểu, giới hạn lượt và mốc thời gian. Các thao tác thay đổi có audit log.
- Checkout kiểm tra mã khi báo giá và khi tạo đơn. Ghi nhận mã và số tiền giảm theo từng đơn. Khóa hàng dữ liệu mã khi đặt hàng để các đơn đồng thời không vượt giới hạn.
- Đã kiểm tra lint, type-check, build, luồng trình duyệt ở 390 và 1440 px và kiểm thử tích hợp shop với PostgreSQL cho mã không hợp lệ, báo giá cũ, hóa đơn và lượt dùng cuối.

## Giai đoạn 8 · Quản trị cửa hàng

- Dashboard hiển thị doanh thu đã ghi nhận, số đơn, số sản phẩm đang bật, khách đang hoạt động và nhật ký gần đây. Quản trị viên quản lý sản phẩm, danh mục, ảnh theo URL và tồn kho. Sản phẩm có thể ẩn khỏi cửa hàng để giữ tham chiếu trong đơn cũ.
- Có danh sách và chi tiết đơn, lọc theo mã hoặc trạng thái, cập nhật chuẩn bị, giao và hoàn tất. Hủy đơn chưa báo chuyển khoản hoặc bị từ chối thanh toán trả tồn một lần. Hủy đơn đã nhận tiền cần quy trình hoàn tiền riêng.
- Quản lý khách hàng gồm tìm theo tên hoặc email, vô hiệu hóa và bật lại. Vô hiệu hóa thu hồi phiên đang mở. API và các trang quản trị dùng kiểm tra quyền admin hiện có.
- Đã chạy lint, type-check, build, kiểm thử shop, auth và Chrome ở 390/1440 px. Kiểm tra quyền truy cập, tạo sản phẩm kèm ảnh, tồn kho, hủy trùng, hoàn tồn, chuyển trạng thái giao hàng và thu hồi phiên.

## Giai đoạn 9 · SEO, bảo mật và trải nghiệm

- Có sitemap cập nhật theo danh mục, robots.txt, canonical và Open Graph cho trang công khai. Trang không tồn tại trả 404. Trang tài khoản, giỏ, thanh toán và đơn hàng dùng noindex và no-store.
- Bổ sung các header bảo mật ở máy chủ và HSTS cho cấu hình HTTPS. Thêm liên kết bỏ qua điều hướng, thông báo khi áp dụng mã và định dạng địa chỉ trên hóa đơn. Giữ hộp thoại thêm giỏ theo yêu cầu trước đó.
- Đã kiểm tra sitemap khi ẩn sản phẩm, canonical khi đổi trang, noindex, header bảo mật, thao tác bàn phím và checkout ở 320 px. Build, lint, type-check, catalog, shop và auth đạt. Kiểm tra dependency production bằng `npm audit --omit=dev`.

## Giai đoạn 10 · Kiểm thử và bàn giao

- Bổ sung `npm run verify` trong `package.json` để chạy lint, type-check, test Angular, build SSR và các bộ test PostgreSQL, xác thực, danh mục và đặt hàng. `README.md` có quy trình chạy từ bản clone mới, bảng tệp và cấu hình chính, phạm vi vận hành và hướng dẫn nối SePay.
- `npm ci`, migrations, seed và toàn bộ `npm run verify` đã chạy thành công với bản clone và database thử nghiệm. Chrome ở 390 và 1440 px đã đi qua hộp thoại giỏ hàng, địa chỉ giao, mã giảm giá, ảnh VietQR, duyệt chuyển khoản thủ công, theo dõi và in hóa đơn.
- Rà soát dependency ngày 31/12/2026 bằng `npm audit --omit=dev` ghi nhận 0 mục production. Kiểm tra toàn bộ dependency lúc `npm ci` ghi nhận 23 cảnh báo thuộc nhóm dependency phát triển, gồm 5 mức cao.
- Google OAuth đã được kiểm tra bước chuyển hướng trong bộ test. Kiểm thử SePay Test Mode từng xác nhận giao dịch giả. Cấu hình SePay Live và thử chuyển khoản thật thuộc môi trường triển khai.

## Chuẩn bị bán hàng thật và bàn giao phiên tiếp theo

- Mã nguồn nằm trong `frontend/` (Angular, CSS, ảnh), `backend/` (Express, API, PostgreSQL) và `shared/` (hợp đồng dữ liệu). Chạy các lệnh npm từ thư mục gốc. Bản SSR phục vụ frontend và API trên cùng một địa chỉ.
- Admin dùng dialog có CSS chung cho xác nhận thanh toán, hủy đơn, ẩn sản phẩm, xóa danh mục hoặc mã giảm giá và vô hiệu hóa tài khoản. Hộp chọn địa chỉ và hộp thêm vào giỏ có CSS riêng. Trang chủ đã bỏ lời đánh giá minh họa.
- Admin có thể cấu hình tên, phí và trạng thái giao hàng cho TP.HCM và toàn quốc. `npm run check:live` kiểm tra PostgreSQL, admin, phí giao, HTTPS, SMTP, Google, VietQR và cấu hình khóa SePay.
- `npm run verify` đạt sau khi chuyển thư mục. Kiểm tra Chrome ở 320, 390 và 1440 px đã đi qua giỏ, địa chỉ, checkout, duyệt VietQR, hóa đơn và các dialog xác nhận. Phí giao thay đổi trong admin được dùng cho báo giá mới. SSR với hostname triển khai mô phỏng trả đúng HTML sản phẩm và canonical.
- Kiểm tra cấu hình local cho thấy PostgreSQL, phí giao và thông tin nhận VietQR đã có. Local còn thiếu tài khoản admin đang bật, HTTPS công khai, thông tin Google OAuth, SMTP thật và khóa SePay Live.
- Trước khi mở bán, cần tên miền HTTPS, môi trường chạy Node/PostgreSQL, tài khoản Google OAuth, SMTP, cấu hình webhook SePay Live và dữ liệu thực tế của cửa hàng gồm ảnh, mô tả, giá, tồn kho và phí giao hàng. Làm theo [Cấu hình bán hàng thật](../README.md#cấu-hình-bán-hàng-thật), sau đó kiểm thử email, đăng nhập Google và một giao dịch do chủ cửa hàng thực hiện.
