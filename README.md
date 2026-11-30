# Supplier Portal (demo)

Bản demo của Supplier Portal, tập trung vào 3 nghiệp vụ trong [SYSTEM_DESCRIPTION.md](SYSTEM_DESCRIPTION.md). **Cả 3 đều do IT Support thực hiện**; người dùng (kể cả admin NCC) không tự cấp tài khoản, reset mật khẩu hay phân quyền, mà gửi yêu cầu cho IT. Yêu cầu là **ticket trên helpdesk ManageEngine ServiceDesk Plus** (group Supply Portal); trang **Yêu cầu hỗ trợ** của portal đọc ticket từ đó.

1. **Cấp tài khoản, reset mật khẩu**: user gửi yêu cầu (không cần đăng nhập). IT tra cứu theo MST + mã vendor, cấp tài khoản admin NCC từ dữ liệu SAP, gửi link đặt lại mật khẩu về email đã đăng ký.
2. **Phân quyền**: user chưa có quyền bấm "Gửi yêu cầu cấp quyền". IT gán role cho mọi loại tài khoản (CBNV, admin NCC, nhân viên NCC) sau khi quản lý trực tiếp xác nhận.
3. **Luồng duyệt**: yêu cầu duyệt nhiều cấp, hiển thị người duyệt tiếp theo. Chỉ IT Support đổi được người duyệt. Hệ thống tự phát hiện chọn nhầm buyer hoặc người duyệt bị khóa, và đề xuất người thay thế. User bấm "Báo IT Support đổi người duyệt", IT đổi bằng một cú bấm.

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
- **Tài khoản chưa có role:** phucth@vingroup.example, cuongnv@vinfast.example, ketoan@minhphat.example, thangtc@anhduongmep.example, longdh@dongxanhfood.example.
- **Ticket hỗ trợ** không nằm trong dữ liệu mẫu. Chúng nằm trên ServiceDesk Plus; ở chế độ `HELPDESK_SOURCE=mock` thì lấy từ [data/helpdesk-mock.json](data/helpdesk-mock.json) (10 ticket thuộc group Supply Portal, cùng 2 ticket của group khác để kiểm tra việc lọc).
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
| tuandm@vingroup.example | Giám đốc Mua hàng Tập đoàn |
| thaovk@vinhomes.example | Buyer Vinhomes, phụ trách Vật liệu xây dựng |
| sonht@vinhomes.example | Buyer Vinhomes, phụ trách MEP, Nội thất, Cáp điện, CNTT |
| cuongtq@vinhomes.example | Trưởng phòng Mua hàng Vinhomes |
| longvv@vinhomes.example | Kế toán trưởng Vinhomes |
| admin@minhphat.example | Admin NCC Thép Minh Phát (V100001, MST 0101234567), cung cấp cho Vinhomes và V-Green |
| sales@minhphat.example | Nhân viên kinh doanh Minh Phát |
| ketoan@minhphat.example | Nhân viên kế toán Minh Phát, **chưa có role** |

### Bảo mật trong bản demo

- **Không có tự đặt lại mật khẩu.** Trang hỗ trợ công khai chỉ tạo yêu cầu cho IT, không trả về bất kỳ thông tin tài khoản nào (kể cả email đã che). MST là thông tin công khai, nên thông tin người gửi tự khai được coi là **chưa xác minh**: IT chỉ gửi link về **email đã đăng ký**, không gửi về email người gửi nhập.
- Bản demo không gửi email thật; các email hệ thống nằm ở **Hộp thư đi (demo)**, chỉ IT Support xem được.
- Mỗi email liên hệ có tối đa 3 yêu cầu đang chờ (chống spam).
- Role cấp cao (Trưởng phòng Mua hàng, Kế toán trưởng, Giám đốc Mua hàng Tập đoàn, IT Support) không bao giờ được đề xuất gán một chạm; IT gán thủ công sau khi có xác nhận bằng văn bản.
- Đăng nhập sai 5 lần liên tiếp thì tài khoản bị **tạm khóa 15 phút**.
- Không có mật khẩu mặc định: thiếu biến môi trường thì mật khẩu là chuỗi ngẫu nhiên.

## Deploy lên Vercel

1. Đưa thư mục này lên một repo GitHub riêng, rồi import repo đó trên vercel.com. Cách khác: chạy `npx vercel` ngay trong thư mục.
2. Trong **Settings → Environment Variables**, thêm `SESSION_SECRET`, `ADMIN_PASSWORD`, `SEED_PASSWORD`. **Dùng giá trị khác với local.**
3. **Lưu dữ liệu bền vững (nên làm):** vào tab **Storage**, tạo database Redis rồi kết nối với project. Dùng được cả hai loại:
   - **Redis** (Redis Cloud): Vercel tự thêm biến `REDIS_URL`.
   - **Upstash for Redis**: Vercel tự thêm `KV_REST_API_URL` và `KV_REST_API_TOKEN`.

   Khi kết nối, để trống ô *Custom Prefix*. Gói miễn phí là đủ dùng cho demo.
4. Redeploy.

> **Vì sao cần Redis?** Trên Vercel, ổ đĩa chỉ đọc, nên không ghi được file JSON bền vững. Nếu chưa cấu hình Redis, app vẫn chạy nhưng lưu dữ liệu ở `/tmp`. Thay đổi sẽ mất khi Vercel khởi động lại instance, và mỗi instance có một bản dữ liệu riêng. Dashboard sẽ hiện cảnh báo trong trường hợp này. Kiểm tra tại `/api/health`: kết quả cần có `"storage":"redis"`, và `pingMs` là thời gian một lệnh PING thật tới Redis. Nếu không kết nối được, endpoint trả 503.

| Biến môi trường | Bắt buộc | Ý nghĩa |
|-----------------|----------|---------|
| `SESSION_SECRET` | Có | Khóa ký cookie phiên đăng nhập |
| `ADMIN_PASSWORD` | Có | Mật khẩu `admin@vingroup.example` |
| `SEED_PASSWORD` | Có | Mật khẩu chung của các tài khoản mẫu còn lại |
| `API_KEY` | Không | API key cho test / tích hợp (≥ 16 ký tự). Để trống để tắt |
| `HELPDESK_SOURCE` | Không | `sdp`: đọc ticket từ ServiceDesk Plus. `mock`: dữ liệu giả lập. Mặc định là `sdp` nếu có `SDP_BASE_URL`, ngược lại là `mock` |
| `SDP_BASE_URL`, `SDP_GROUP_ID`, `SDP_GROUP_NAME` | Khi dùng `sdp` | Địa chỉ API v3 và group Supply Portal (lọc theo **id** group) |
| `SDP_ACCESS_TOKEN` hoặc `SDP_REFRESH_TOKEN` + `SDP_CLIENT_ID` + `SDP_CLIENT_SECRET` (+ `SDP_ACCOUNTS_URL`) | Khi dùng `sdp` | Xác thực Zoho OAuth. Access token chỉ sống khoảng 1 giờ; nếu có refresh token, portal tự xin token mới |
| `REDIS_URL` | Nên có (một trong hai) | Redis qua kết nối TCP (`redis://` hoặc `rediss://`), ví dụ Redis Cloud trên Vercel. Cũng chấp nhận `KV_URL` |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Nên có (một trong hai) | Upstash Redis qua REST. Cũng chấp nhận `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`. Có cả hai loại thì ưu tiên REST |
| `DEMO_MODE` | Không | Mặc định `true`: khi IT Support tạo tài khoản hoặc reset mật khẩu, màn hình của IT hiện luôn link đặt mật khẩu. Trang hỗ trợ công khai không bao giờ nhận link. Đặt `false` để ẩn link cả với admin |

## Cấu trúc

```
app/
  api/              REST API (backend)
  (portal)/         Các trang sau khi đăng nhập
  login/, forgot-password/ (form gửi yêu cầu hỗ trợ), reset-password/
components/         UI dùng chung (client)
lib/
  db.ts             Lưu trữ JSON: file local / Redis / /tmp
  auth.ts           Cookie phiên ký HMAC
  rules.ts          Quy tắc nghiệp vụ: ai quản lý ai, role hợp lệ, approver hợp lệ
  server.ts         Helper cho API: lỗi, phân quyền, audit log
  helpdesk.ts       Kết nối ServiceDesk Plus: đọc ticket group Supply Portal, ghi vào bản giả lập
data/seed.json      Dữ liệu mẫu (sinh bởi scripts/generate-seed.mjs)
scripts/            Script sinh dữ liệu mẫu
```

## API

Mọi API trả JSON. Khi lỗi, response có dạng `{ "error": "<thông báo tiếng Việt>" }` với HTTP status tương ứng.

**Xác thực:** API hỗ trợ hai cách:

1. **API key (tiện test, tích hợp, AI agent):** gửi header `x-api-key: <API_KEY>`. Không cần gửi header `Authorization`. Request chạy dưới tài khoản kỹ thuật `api@vingroup.example` (quyền IT Support), và mọi thao tác ghi nhật ký dưới tên này. Key sai thì nhận 401.
2. **Cookie:** gọi `POST /api/auth/login` rồi gửi kèm cookie `sp_session` ở các request sau.

```bash
curl -H "x-api-key: $API_KEY" "http://localhost:3000/api/org?role=BUYER&format=flat"
```

File [docs/api.http](docs/api.http) có sẵn request mẫu cho mọi API tài khoản và sơ đồ tổ chức. Dùng với extension REST Client của VS Code; key được đọc thẳng từ `.env`.

| Method | Đường dẫn | Quyền | Mô tả |
|--------|-----------|-------|-------|
| POST | `/api/auth/login` | — | `{ email, password }` |
| POST | `/api/auth/logout` | — | |
| GET | `/api/auth/me` | đăng nhập | Thông tin user, danh sách quyền, NCC |
| POST | `/api/auth/reset` | — | `{ token, password }` |
| GET | `/api/users?q=&company=&vendor=&type=&role=&noRole=1` | `admin.users` | Danh sách tài khoản |
| POST | `/api/users` | `admin.users` | Tạo CBNV hoặc NV: `{ email, name, accountType, companyCode? (CBNV), vendorCode? (NV), title?, department?, phone?, roles?, categories?, managerId?, temporaryPassword? }`. Không có `temporaryPassword` thì gửi link đặt mật khẩu |
| GET | `/api/users/{id}` | `admin.users` (hoặc chính mình) | Xem tài khoản kèm quyền, công ty / NCC, quản lý trực tiếp, cấp dưới. `{id}` là id hoặc email |
| PATCH | `/api/users/{id}` | `admin.users` | Sửa: chỉ gửi trường cần đổi trong `{ name, title, department, phone, email, roles, status, categories, managerId, companyCode }`. `status: ACTIVE` cũng gỡ tạm khóa đăng nhập. Trả kèm danh sách `changes` |
| DELETE | `/api/users/{id}` | `admin.users` | Xóa tài khoản. Trả 409 nếu tài khoản đã có lịch sử phê duyệt, còn người báo cáo cho mình, hoặc là admin NCC còn nhân viên; khi đó nên khóa thay vì xóa |
| POST | `/api/users/{id}/reset-password` | `admin.users` | Mặc định gửi link đặt lại tới email đăng ký. Body `{ temporaryPassword }` để đặt luôn mật khẩu tạm. Cả hai đều gỡ tạm khóa đăng nhập |
| GET | `/api/roles` | đăng nhập | Danh sách role và quyền |
| GET | `/api/companies` | đăng nhập | Tập đoàn và công ty thành viên. CBNV nhận thêm danh sách NCC và số liệu tổng hợp |
| GET | `/api/vendors?mst=&code=&q=&company=&category=` | `admin.vendors` | Tra cứu vendor SAP, kèm email admin NCC trên portal |
| POST | `/api/vendors/{code}/provision` | `admin.vendors` | Tạo tài khoản admin NCC từ dữ liệu SAP (mỗi NCC chỉ 1) |
| GET | `/api/workflows?company=` | đăng nhập | Luồng duyệt. Khi có `company`, kèm approver hợp lệ cho từng cấp, gồm chức danh và ngành hàng phụ trách |
| GET | `/api/approvals?scope=todo\|mine\|all&status=&company=&type=&vendor=&q=&issues=1` | đăng nhập | Danh sách yêu cầu, kèm `nextApprover`, `vendorCategory`, `issues` (người duyệt có vấn đề + người thay thế đề xuất). `issues=1`: chỉ yêu cầu có vấn đề |
| POST | `/api/approvals` | `approval.create` | `{ companyCode, type, title, reference?, items? \| amount?, note?, vendorCode? (CBNV), approvers: [id cấp 1, …] }`. Có `items` thì `amount` được tính tự động |
| GET | `/api/approvals/{id}` | liên quan | `{id}` có thể là mã `YC-0001` |
| POST | `/api/approvals/{id}/decision` | approver hiện tại | `{ decision: "APPROVE" \| "REJECT", comment? }` |
| PATCH | `/api/approvals/{id}/approver` | `admin.workflow` | Sửa approver: `{ level, approverId, reason? }` |
| GET | `/api/audit?limit=` | `admin.audit` | Nhật ký thao tác |
| POST | `/api/admin/reset` | `admin.users` | Khôi phục dữ liệu mẫu |
| GET | `/api/health` | — | Kiểm tra app và kho lưu trữ: `storage`, `redis` (`rest` / `tcp`), `pingMs` (PING thật tới Redis) |
| GET | `/api/org` | đăng nhập | Sơ đồ tổ chức, xem chi tiết bên dưới |
| GET | `/api/outbox?to=` | `admin.users` | Hộp thư đi (demo): email đặt lại mật khẩu / tài khoản mới |
| POST | `/api/support-requests` | — / đăng nhập | Form trong portal tạo ticket helpdesk (**giả lập**, mã `M-xxxx`). Chưa đăng nhập: `{ category: FORGOT_PASSWORD / NO_ACCOUNT / OTHER, contactEmail, contactName?, phone?, mst?, vendorCode?, message? }`. Đã đăng nhập: `{ category: PERMISSION / APPROVAL / OTHER, permission?, approvalId?, message? }`. Response chỉ có mã ticket |
| GET | `/api/tickets` | `admin.users` | Ticket group Supply Portal, xem chi tiết bên dưới |
| GET | `/api/tickets/{id}` | `admin.users` | Chi tiết ticket: mô tả (văn bản thuần), ghi chú, lịch sử sửa. Ticket ngoài group thì trả 404 |
| PATCH | `/api/tickets/{id}` | `admin.users` | Sửa thông tin ticket (**giả lập**), chỉ gửi trường cần đổi: `{ subject, description, status, priority, urgency, impact, level, category, subcategory, mode, department, site, dueBy (ISO), technicianId, requesterName, requesterEmail, note }`. Gửi `null` hoặc `""` để xóa trường không bắt buộc. Group không sửa được |
| GET | `/api/tickets/meta` | `admin.users` | Danh mục hợp lệ cho form sửa: trạng thái, ưu tiên, urgency, impact, level, danh mục, danh mục con (gợi ý), kênh tạo, phòng ban, site, kỹ thuật viên. `lookupsFrom: "default"` khi không đọc được từ ServiceDesk Plus |

### Sơ đồ tổ chức: `GET /api/org`

| Tham số | Ý nghĩa |
|---------|---------|
| `scope` | `internal` (mặc định): tập đoàn và công ty thành viên. `vendors`: các NCC. `all`: cả hai |
| `company` | Lọc công ty, nhiều mã cách nhau dấu phẩy: `VHM,VFS` |
| `vendor` | Lọc NCC: `V100001,V100002` (tự bật nhóm NCC) |
| `q` | Tìm theo tên, email, chức danh, phòng ban, ngành hàng, role |
| `department` | Phòng ban: `Phòng Mua hàng,Phòng Kế toán` |
| `role` | Có ít nhất một role trong danh sách: `BUYER,AP_ACCOUNTANT` |
| `type` | Loại tài khoản: `CBNV`, `NCC`, `NV` |
| `category` | Ngành hàng buyer phụ trách: `Vật liệu xây dựng` |
| `status` | `ACTIVE` hoặc `LOCKED` |
| `noRole=1` | Chỉ người chưa có role |
| `includeSystem=1` | Kèm tài khoản kỹ thuật (quản trị hệ thống, API) |
| `format` | `tree` (mặc định) hoặc `flat` |
| `ancestors=0` | Dạng cây: bỏ các cấp trên được giữ lại cho cây khỏi đứt |

Các bộ lọc kết hợp theo kiểu AND. Response luôn có `summary`, gồm số nhóm, số người, số người khớp lọc, số người chưa có role, số tài khoản bị khóa.

- **`format=tree`:** `groups[]`, đi theo công ty → `departments[]` → `roots[]` → `children[]`. Mỗi node có `matched` (`false` nếu node chỉ được giữ lại làm cấp trên của người khớp lọc). Node có `reportsTo` nếu báo cáo cho người ở đơn vị khác, và `remoteReports` nếu có người ở đơn vị khác báo cáo cho mình.
- **`format=flat`:** `people[]`, mỗi người kèm `managerId`, `managerName`, `directReports`, `level` (số cấp quản lý phía trên) và `path` (chuỗi báo cáo từ cấp cao nhất).

Tài khoản NCC chỉ xem được cây của NCC mình; các tham số phạm vi bị bỏ qua.

### Ticket helpdesk: `/api/tickets`

Ticket nằm trên **ManageEngine ServiceDesk Plus**. Portal:

- **Chỉ đọc** ticket thuộc group Supply Portal. Lọc theo id group ngay khi gọi ServiceDesk Plus, và kiểm tra lại id group khi xem chi tiết.
- **Không ghi** gì lên ServiceDesk Plus. Sửa ticket, thêm ghi chú và tạo ticket từ form đều được lưu ở **bản giả lập** trong portal, rồi ghép lên dữ liệu đọc được khi hiển thị. Ticket có thay đổi được đánh dấu `edited: true`; mọi response đều có `writeMode: "mock"`.
- Mô tả và ghi chú từ ServiceDesk Plus được chuyển thành văn bản thuần, không render HTML từ hệ thống ngoài.

Lọc danh sách: `status` (nhiều giá trị, cách nhau dấu phẩy, ví dụ `Open,In Progress`), `priority`, `technician=<id>|none`, `q`, `overdue=1`, `source=sdp|mock`.

Khi thay bản giả lập bằng tích hợp thật, chỉ cần sửa `updateTicket` và `createTicket` trong [lib/helpdesk.ts](lib/helpdesk.ts) để gọi `PUT /requests/{id}`, `POST /requests/{id}/notes` và `POST /requests` của ServiceDesk Plus API v3.
