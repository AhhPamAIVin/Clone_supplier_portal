# Supplier Portal (demo)

Bản demo của Supplier Portal, tập trung vào 3 nghiệp vụ trong [SYSTEM_DESCRIPTION.md](SYSTEM_DESCRIPTION.md) mà IT Support đang hỗ trợ:

1. **Cấp tài khoản, reset mật khẩu**: tra cứu email admin NCC theo MST + mã vendor, cấp tài khoản admin NCC từ dữ liệu SAP, gửi link đặt lại mật khẩu.
2. **Phân quyền**: gán role cho tài khoản NCC, nhân viên NCC (NV) và CBNV nội bộ. Admin NCC tự quản lý nhân viên của mình.
3. **Luồng duyệt**: yêu cầu duyệt nhiều cấp, hiển thị người duyệt tiếp theo; IT Support sửa approver khi user chọn sai.

Các module Báo giá, Đơn hàng, Giao hàng và Hóa đơn hiện chỉ có màn hình giữ chỗ để minh họa việc kiểm tra quyền.

**Công nghệ:** Next.js 16 (frontend và API trong cùng một project), TypeScript. Dữ liệu lưu thành một tài liệu JSON, không cần cơ sở dữ liệu riêng.

## Chạy local

```bash
npm install
cp .env.example .env   # rồi điền SESSION_SECRET, ADMIN_PASSWORD, SEED_PASSWORD
npm run dev
```

Mở http://localhost:3000. Dữ liệu được ghi vào `data/db.json`, tự tạo từ [data/seed.json](data/seed.json) ở lần chạy đầu. Xóa file này, hoặc dùng nút **Khôi phục dữ liệu mẫu** ở trang Nhật ký hệ thống, để quay về dữ liệu mẫu.

> **Không đăng nhập được tài khoản nào?** Mật khẩu được gán **lúc dữ liệu mẫu được nạp**. Nếu lúc đó chưa có `ADMIN_PASSWORD` / `SEED_PASSWORD`, mọi tài khoản sẽ nhận mật khẩu ngẫu nhiên (an toàn mặc định). Đặt biến môi trường, khởi động lại server, rồi xóa `data/db.json` (hoặc trên Vercel: xóa key `supplier-portal:db` trong Redis).

## Dữ liệu mẫu

Bên mua là **Tập đoàn Vingroup và 8 công ty thành viên** thuộc nhiều lĩnh vực: Vinhomes (bất động sản), VinFast (sản xuất ô tô), Vinpearl (du lịch, khách sạn), Vinmec (y tế), Vinschool (giáo dục phổ thông), VinUni (đại học), Xanh SM (taxi điện), V-Green (trạm sạc).

> Mọi tên người, email (đuôi `.example`), MST, số tài khoản, số chứng từ và nhà cung cấp đều là **dữ liệu giả lập** cho demo, không phải dữ liệu thật.

| Thành phần | Số lượng | Ghi chú |
|------------|----------|---------|
| Công ty | 9 | Mỗi công ty có mã SAP, lĩnh vực và các ngành hàng mua sắm |
| CBNV | 53 + 1 tài khoản quản trị | Mỗi công ty thành viên có 2 buyer (chia ngành hàng), trưởng phòng mua hàng, quản lý kho, kế toán công nợ, kế toán trưởng. Tập đoàn có IT Support và Giám đốc Mua hàng Tập đoàn. Mỗi người có quản lý trực tiếp, dùng để vẽ **Sơ đồ tổ chức** |
| Nhà cung cấp | 21 | 15 ngành hàng; mỗi NCC cung cấp cho 1–4 công ty |
| Tài khoản NCC | 18 admin + 37 nhân viên | |
| Yêu cầu phê duyệt | 39 | 6 loại, đủ trạng thái chờ duyệt / đã duyệt / từ chối, có chi tiết hàng hóa và số PO, RFQ, hóa đơn |
| Nhật ký | 75 | Sinh từ lịch sử tạo và duyệt yêu cầu |

**Luồng duyệt:**

| Loại yêu cầu | Người tạo | Cấp 1 | Cấp 2 | Cấp 3 |
|--------------|-----------|-------|-------|-------|
| Báo giá | NCC | Buyer phụ trách ngành hàng | Trưởng phòng Mua hàng | |
| Điều chỉnh đơn hàng | NCC, CBNV | Buyer phụ trách ngành hàng | Trưởng phòng Mua hàng | |
| Thay đổi lịch giao hàng | NCC | Buyer phụ trách ngành hàng | Quản lý kho | |
| Hóa đơn | NCC | Kế toán công nợ | Kế toán trưởng | |
| Cập nhật thông tin NCC | NCC | Buyer phụ trách ngành hàng | Kế toán trưởng | |
| Hợp đồng nguyên tắc | CBNV | Trưởng phòng Mua hàng | Kế toán trưởng | Giám đốc Mua hàng **Tập đoàn** |

Người duyệt phải thuộc **cùng công ty** với yêu cầu. Riêng cấp 3 của hợp đồng nguyên tắc do tập đoàn duyệt.

**Các tình huống có sẵn để thử:**

- **Chọn nhầm approver:** YC-0024 (VinFast), YC-0025 (Vinschool), YC-0028 (Vinhomes), YC-0029 (V-Green), YC-0032 (Vinpearl). NCC chọn buyer không phụ trách ngành hàng của mình. Trang chi tiết hiện cảnh báo và gợi ý người đúng.
- **Tài khoản chưa có role:** huonghm@vingroup.example, phuchq@vinfast.example, ketoan@minhphat.example, thangdt@anhduongmep.example, lantt@dongxanhfood.example.
- **NCC chưa có tài khoản:** V100003 (MST 0401122334), V100019, V100021. Dùng để thử cấp tài khoản từ SAP.
- **Vendor bị chặn trên SAP:** V100004. **Tài khoản admin NCC bị khóa:** V100020 (MST 0204445556).

**Sinh lại dữ liệu:** sửa danh mục trong [scripts/generate-seed.mjs](scripts/generate-seed.mjs), rồi chạy `npm run seed:generate`. Nếu đổi cấu trúc dữ liệu, tăng `SEED_VERSION` trong script; khi đó các bản dữ liệu đang lưu (file local hoặc Redis) sẽ tự nạp lại từ seed mới.

### Tài khoản và mật khẩu

Mật khẩu **không** nằm trong mã nguồn hay README:

- `admin@vingroup.example`: tài khoản quản trị hệ thống, mật khẩu là `ADMIN_PASSWORD`. Chỉ chính nó tự quản lý được; IT Support khác không khóa hay sửa được.
- Mọi tài khoản mẫu còn lại: mật khẩu là `SEED_PASSWORD`.

Trang đăng nhập không liệt kê tài khoản nào. Đăng nhập admin rồi vào **Tài khoản & phân quyền** để xem toàn bộ danh sách. Một số tài khoản tiêu biểu:

| Email | Vai trò |
|-------|---------|
| admin@vingroup.example | Quản trị hệ thống |
| it.support@vingroup.example | Trưởng nhóm IT Support |
| hanhpt@vingroup.example | Giám đốc Mua hàng Tập đoàn |
| lantk@vinhomes.example | Buyer Vinhomes, phụ trách Vật liệu xây dựng |
| dungnt@vinhomes.example | Buyer Vinhomes, phụ trách MEP, Nội thất, Cáp điện, CNTT |
| linhnn@vinhomes.example | Trưởng phòng Mua hàng Vinhomes |
| hungmv@vinhomes.example | Kế toán trưởng Vinhomes |
| admin@minhphat.example | Admin NCC Thép Minh Phát (V100001, MST 0101234567), cung cấp cho Vinhomes và V-Green |
| sales@minhphat.example | Nhân viên kinh doanh Minh Phát |
| ketoan@minhphat.example | Nhân viên kế toán Minh Phát, **chưa có role** |

### Bảo mật trong bản demo

- **Link đặt lại mật khẩu không bao giờ được trả về trang "Quên mật khẩu" công khai.** MST là thông tin công khai; nếu trả link ở đó, ai biết MST + mã vendor cũng chiếm được tài khoản NCC. Link chỉ được "gửi" tới email của chủ tài khoản. Vì bản demo không gửi email thật, các email này nằm ở **Hộp thư đi (demo)**, chỉ IT Support xem được.
- Đăng nhập sai 5 lần liên tiếp thì tài khoản bị **tạm khóa 15 phút**.
- Không có mật khẩu mặc định: thiếu biến môi trường thì mật khẩu là chuỗi ngẫu nhiên.

## Deploy lên Vercel

1. Đưa thư mục này lên một repo GitHub riêng, rồi import repo đó trên vercel.com. Cách khác: chạy `npx vercel` ngay trong thư mục.
2. Trong **Settings → Environment Variables**, thêm `SESSION_SECRET`, `ADMIN_PASSWORD`, `SEED_PASSWORD`. **Dùng giá trị khác với local.**
3. **Lưu dữ liệu bền vững (nên làm):** vào **Storage → Marketplace → Upstash (Redis)**, tạo database và kết nối với project. Vercel sẽ tự thêm `KV_REST_API_URL` và `KV_REST_API_TOKEN`. Gói miễn phí là đủ dùng cho demo.
4. Redeploy.

> **Vì sao cần Redis?** Trên Vercel, ổ đĩa chỉ đọc, nên không ghi được file JSON bền vững. Nếu chưa cấu hình Redis, app vẫn chạy nhưng lưu dữ liệu ở `/tmp`. Thay đổi sẽ mất khi Vercel khởi động lại instance, và mỗi instance có một bản dữ liệu riêng. Dashboard sẽ hiện cảnh báo trong trường hợp này. Kiểm tra chế độ lưu trữ đang dùng tại `/api/health`.

| Biến môi trường | Bắt buộc | Ý nghĩa |
|-----------------|----------|---------|
| `SESSION_SECRET` | Có | Khóa ký cookie phiên đăng nhập |
| `ADMIN_PASSWORD` | Có | Mật khẩu `admin@vingroup.example` |
| `SEED_PASSWORD` | Có | Mật khẩu chung của các tài khoản mẫu còn lại |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Nên có | Upstash Redis. Cũng chấp nhận `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` |
| `DEMO_MODE` | Không | Mặc định `true`: khi IT Support / admin NCC tạo tài khoản hoặc reset mật khẩu, màn hình của họ hiện luôn link đặt mật khẩu. Trang "Quên mật khẩu" công khai không bao giờ nhận link. Đặt `false` để ẩn link cả với admin |

## Cấu trúc

```
app/
  api/              REST API (backend)
  (portal)/         Các trang sau khi đăng nhập
  login/, forgot-password/, reset-password/
components/         UI dùng chung (client)
lib/
  db.ts             Lưu trữ JSON: file local / Redis / /tmp
  auth.ts           Cookie phiên ký HMAC
  rules.ts          Quy tắc nghiệp vụ: ai quản lý ai, role hợp lệ, approver hợp lệ
  server.ts         Helper cho API: lỗi, phân quyền, audit log
data/seed.json      Dữ liệu mẫu (sinh bởi scripts/generate-seed.mjs)
scripts/            Script sinh dữ liệu mẫu
```

## API

Mọi API trả JSON. Khi lỗi, response có dạng `{ "error": "<thông báo tiếng Việt>" }` với HTTP status tương ứng. Đăng nhập bằng cookie: gọi `POST /api/auth/login` rồi gửi kèm cookie `sp_session` ở các request sau.

| Method | Đường dẫn | Quyền | Mô tả |
|--------|-----------|-------|-------|
| POST | `/api/auth/login` | — | `{ email, password }` |
| POST | `/api/auth/logout` | — | |
| GET | `/api/auth/me` | đăng nhập | Thông tin user, danh sách quyền, NCC |
| POST | `/api/auth/forgot` | — | `{ email }` hoặc `{ mst, vendorCode }`. Trả `status`: `SENT` / `NOT_FOUND` / `NO_ACCOUNT` / `VENDOR_BLOCKED` / `LOCKED`. Email chỉ hiển thị dạng đã che |
| POST | `/api/auth/reset` | — | `{ token, password }` |
| GET | `/api/users?q=&company=&vendor=&type=&role=&noRole=1` | `admin.users` hoặc `team.manage` | Danh sách tài khoản. Admin NCC chỉ thấy tài khoản của NCC mình |
| POST | `/api/users` | `admin.users` hoặc `team.manage` | Tạo CBNV hoặc NV: `{ email, name, accountType, companyCode? (CBNV), vendorCode? (NV), title?, department?, roles }` |
| GET / PATCH | `/api/users/{id}` | như trên | Xem / sửa `{ roles?, status?, name? }`. `{id}` có thể là email |
| POST | `/api/users/{id}/reset-password` | như trên | Gửi link đặt lại mật khẩu |
| GET | `/api/roles` | đăng nhập | Danh sách role và quyền |
| GET | `/api/companies` | đăng nhập | Tập đoàn và công ty thành viên. CBNV nhận thêm danh sách NCC và số liệu tổng hợp |
| GET | `/api/vendors?mst=&code=&q=&company=&category=` | `admin.vendors` | Tra cứu vendor SAP, kèm email admin NCC trên portal |
| POST | `/api/vendors/{code}/provision` | `admin.vendors` | Tạo tài khoản admin NCC từ dữ liệu SAP (mỗi NCC chỉ 1) |
| GET | `/api/workflows?company=` | đăng nhập | Luồng duyệt. Khi có `company`, kèm approver hợp lệ cho từng cấp, gồm chức danh và ngành hàng phụ trách |
| GET | `/api/approvals?scope=todo\|mine\|all&status=&company=&type=&vendor=&q=` | đăng nhập | Danh sách yêu cầu, kèm `nextApprover` và `vendorCategory` |
| POST | `/api/approvals` | `approval.create` | `{ companyCode, type, title, reference?, items? \| amount?, note?, vendorCode? (CBNV), approvers: [id cấp 1, …] }`. Có `items` thì `amount` được tính tự động |
| GET | `/api/approvals/{id}` | liên quan | `{id}` có thể là mã `YC-0001` |
| POST | `/api/approvals/{id}/decision` | approver hiện tại | `{ decision: "APPROVE" \| "REJECT", comment? }` |
| PATCH | `/api/approvals/{id}/approver` | `admin.workflow` | Sửa approver: `{ level, approverId, reason? }` |
| GET | `/api/audit?limit=` | `admin.audit` | Nhật ký thao tác |
| POST | `/api/admin/reset` | `admin.users` | Khôi phục dữ liệu mẫu |
| GET | `/api/health` | — | Kiểm tra app và chế độ lưu trữ |
| GET | `/api/org?company=` | đăng nhập | Sơ đồ tổ chức theo công ty → phòng ban → quan hệ báo cáo. Tài khoản NCC chỉ nhận cây của NCC mình |
| GET | `/api/outbox?to=` | `admin.users` | Hộp thư đi (demo): email đặt lại mật khẩu / tài khoản mới |
