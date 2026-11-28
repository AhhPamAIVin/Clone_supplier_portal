# Supplier Portal — Mô tả hệ thống & phạm vi hỗ trợ

> **Phiên bản:** v0.3 — 28/11/2026 (chốt: IT Support xử lý toàn bộ tài khoản)
> Tài liệu mô tả các nhóm nghiệp vụ của Supplier Portal và phạm vi mà IT Support / agent hỗ trợ hiện có thể xử lý. Những điểm chưa rõ nằm ở [mục 7](#7-vấn-đề-cần-làm-rõ).

---

## 1. Tổng quan

**Supplier Portal** là cổng làm việc giữa doanh nghiệp và nhà cung cấp (NCC). Hệ thống **kết nối với SAP**, và SAP là nơi lưu dữ liệu gốc về nhà cung cấp (mã vendor, MST) và các chứng từ mua hàng.

Hệ thống có hai lớp giao diện:

| Thành phần | Người dùng | Mục đích |
|------------|-----------|----------|
| **Supplier Portal** | NCC, nhân viên NCC, CBNV nội bộ | Thực hiện nghiệp vụ: báo giá, đơn hàng, giao hàng, hóa đơn, phê duyệt |
| **Admin Supplier Portal** | IT Support | Quản trị tài khoản, gán role, chỉnh luồng duyệt |
| **SAP** | Bộ phận nội bộ | Dữ liệu gốc về vendor; nơi tạo tài khoản mới; đồng bộ chứng từ |

---

## 2. Loại tài khoản

| Loại | Ký hiệu | Đặc điểm | Ai quản lý |
|------|---------|----------|-----------|
| Tài khoản admin NCC | **NCC** | Mỗi NCC chỉ có **1 email admin**. Định danh theo **MST** và **mã vendor** | Được tạo qua SAP |
| Tài khoản nhân viên NCC | **NV** | Nhân viên thuộc NCC, dùng chung dữ liệu của NCC đó | IT Support |
| Tài khoản cán bộ nhân viên nội bộ | **CBNV** | Nhân viên doanh nghiệp: mua hàng, kho, kế toán, người phê duyệt | IT Support |

**Nguyên tắc:** IT Support là đầu mối **duy nhất** cấp tài khoản, reset mật khẩu và phân quyền cho **mọi** loại tài khoản. Admin NCC không tự thêm, khóa hay phân quyền cho nhân viên. Mọi yêu cầu đi vào một hàng đợi **Yêu cầu hỗ trợ**:
- Chưa đăng nhập (quên mật khẩu, chưa có tài khoản): gửi qua form hỗ trợ ở trang đăng nhập.
- Đã đăng nhập (xin cấp quyền): bấm nút gửi yêu cầu ngay trên màn hình.

Quyền vào từng chức năng được cấp bằng **role** trong Admin Supplier Portal. Khi mới tạo, tài khoản chưa có quyền vào chức năng nào và cần được gán role phù hợp. Người dùng chỉ thấy các chức năng mình có quyền; chức năng không có quyền được ẩn đi.

---

## 3. Các nhóm nghiệp vụ và phạm vi hỗ trợ

| # | Nhóm nghiệp vụ | Trạng thái hỗ trợ | Blocker |
|---|----------------|-------------------|---------|
| 1 | Cấp tài khoản, reset mật khẩu | ✅ Có thể | Tài khoản chưa tồn tại thì phải tạo qua SAP |
| 2 | Phân quyền | ✅ Có thể | — |
| 3 | Luồng duyệt | ✅ Có thể | — |
| 4 | Báo giá | ❌ Chưa hỗ trợ | Nghiệp vụ phức tạp, nguyên nhân lỗi đa dạng, gọi workflow không đủ để agent giải quyết |
| 5 | Đơn hàng | ❌ Chưa hỗ trợ | Như trên |
| 6 | Giao hàng, nhập kho | ❌ Chưa hỗ trợ | Như trên |
| 7 | Hóa đơn | ❌ Chưa hỗ trợ | Như trên |
| 8 | Đồng bộ SAP | ❌ Chưa hỗ trợ | Cần truy cập SAP |

---

## 4. Nghiệp vụ đang hỗ trợ

### 4.1 Cấp tài khoản, reset mật khẩu

**Vấn đề:** User không biết email đăng nhập, quên mật khẩu, hoặc chưa có tài khoản.

**Quy trình xử lý:**

```mermaid
flowchart TD
    A[User gửi yêu cầu hỗ trợ<br/>form ở trang đăng nhập] --> B{MST và mã vendor<br/>khớp dữ liệu SAP?}
    B -- Thiếu / không khớp --> C[Hỏi thêm thông tin<br/>tên công ty, người liên hệ]
    C --> B
    B -- Khớp --> V{Vendor bị chặn trên SAP?}
    V -- Có --> X[Chuyển bộ phận mua hàng]
    V -- Không --> E{Đã có tài khoản?}
    E -- Có, đang khóa --> L[Xác minh lý do rồi mở khóa]
    E -- Có --> F[IT gửi link đặt lại mật khẩu<br/>về EMAIL ĐÃ ĐĂNG KÝ]
    E -- Chưa --> G[IT cấp tài khoản admin từ SAP<br/>email theo dữ liệu SAP]
    G --> F
    L --> F
    F --> H[Đóng yêu cầu, gửi kèm tài liệu HDSD]
```

**Lưu ý:**
- Thông tin người gửi tự khai (email, MST, mã vendor) được coi là **chưa xác minh**, vì MST là thông tin công khai. Link đặt lại mật khẩu / tài khoản mới **chỉ** gửi về email đã đăng ký (trên portal hoặc trên SAP), không gửi về email người gửi nhập. Form hỗ trợ không trả về bất kỳ thông tin tài khoản nào.
- Yêu cầu của nhân viên NCC (NV) cũng do **IT Support** xử lý.
- Tạo tài khoản mới **cần dữ liệu vendor trên SAP**.

### 4.2 Phân quyền

**Vấn đề:** Tài khoản NCC, NV hoặc CBNV chưa được cấp quyền vào một chức năng cụ thể.

**Xử lý:**
1. User bấm **"Gửi yêu cầu cấp quyền"** trên màn hình (danh tính lấy từ phiên đăng nhập, tin cậy được).
2. Hệ thống đề xuất role **ít quyền nhất** có chức năng cần dùng, và chỉ ra **người cần xác nhận**: quản lý trực tiếp (CBNV) hoặc admin NCC (nhân viên NCC).
3. IT Support lấy xác nhận, rồi gán role trong **Admin Supplier Portal**.
4. Thông báo cho user tải lại trang.

Role cấp cao (Trưởng phòng Mua hàng, Kế toán trưởng, Giám đốc Mua hàng Tập đoàn, IT Support) không được gán nhanh từ hàng đợi; bắt buộc có xác nhận bằng văn bản.

### 4.3 Luồng duyệt

**Vấn đề:** Nhiều nghiệp vụ phải qua quy trình phê duyệt nhiều cấp. User không biết approver tiếp theo là ai, hoặc chọn sai approver.

**Ai được làm gì:**

| Việc | Ai làm |
|------|--------|
| Tạo yêu cầu, chọn người duyệt cho từng cấp | Người tạo (NCC hoặc CBNV có quyền tạo) |
| Duyệt / từ chối | Đúng người duyệt của cấp hiện tại |
| Sửa nội dung yêu cầu sau khi gửi | Không ai (giữ nguyên giá trị của các chữ ký duyệt đã có) |
| **Đổi người duyệt** | **Chỉ IT Support** |

**Phòng ngừa:** khi NCC tạo yêu cầu, ô chọn người duyệt cấp "Buyer phụ trách ngành hàng" đánh dấu ✓ buyer phụ trách đúng ngành hàng của NCC. Người duyệt chỉ được chọn trong cùng công ty với yêu cầu.

**Phát hiện tự động** (luật cố định, chạy ở server cho mọi yêu cầu đang chờ):
- Buyer được chọn không phụ trách ngành hàng của NCC.
- Người duyệt bị khóa hoặc không còn tồn tại (yêu cầu sẽ bị treo).

Mỗi vấn đề kèm **người thay thế đề xuất**: cùng công ty, đúng role, ưu tiên đúng ngành hàng. IT lọc nhanh các yêu cầu này bằng bộ lọc "Nghi chọn nhầm người duyệt".

**Xử lý:**
1. Người tạo, người duyệt hoặc admin NCC bấm **"Báo IT Support đổi người duyệt"** trên trang yêu cầu. Yêu cầu hỗ trợ loại "Luồng duyệt" vào hàng đợi của IT.
2. IT xem vấn đề phát hiện tự động và người thay thế đề xuất, rồi bấm **"Đổi cấp N sang X"**. IT cũng có thể đổi thẳng từ trang yêu cầu, không cần chờ user báo.
3. Chỉ đổi được ở cấp chưa có quyết định; không chọn người tạo làm người duyệt.
4. Thông báo cho người tạo và người duyệt mới, gửi kèm tài liệu HDSD về luồng duyệt.
5. Yêu cầu đã kết thúc (đã duyệt / từ chối) thì không đổi được; hướng dẫn user tạo yêu cầu mới.

---

## 5. Nghiệp vụ chưa hỗ trợ

Các nhóm dưới đây **chuyển cho bộ phận nghiệp vụ hoặc người phụ trách SAP xử lý**:

| Nhóm | Lý do chưa hỗ trợ |
|------|-------------------|
| Báo giá | Nghiệp vụ phức tạp, nguyên nhân lỗi đa dạng; gọi workflow có sẵn không đủ để xử lý |
| Đơn hàng | Như trên |
| Giao hàng, nhập kho | Như trên |
| Hóa đơn | Như trên |
| Đồng bộ SAP | Cần quyền truy cập SAP |

---

## 6. Tích hợp SAP

- SAP là **nguồn dữ liệu gốc** về vendor: MST, mã vendor, thông tin NCC.
- Tài khoản NCC mới được **tạo từ SAP**.
- Chứng từ nghiệp vụ (báo giá, đơn hàng, nhập kho, hóa đơn) được đồng bộ giữa Supplier Portal và SAP. Lỗi đồng bộ hiện **ngoài phạm vi hỗ trợ**.

---

## 7. Vấn đề cần làm rõ

1. ~~**Xác minh danh tính**~~ — **Đã chốt:** không tiết lộ email; chỉ gửi link về email đã đăng ký.
2. ~~**Reset mật khẩu**~~ — **Đã chốt:** IT Support thực hiện qua hàng đợi Yêu cầu hỗ trợ; không có tự reset.
3. **"Hỏi thêm thông tin"** khi chưa đủ dữ liệu tra cứu: cụ thể là những thông tin nào (tên công ty, người liên hệ…)?
4. **Tạo tài khoản qua SAP:** Ai thực hiện, mất bao lâu, và user được thông báo bằng cách nào?
5. **Danh sách role:** Có bảng ánh xạ chức năng ↔ role không? Ai được phép yêu cầu cấp role cho CBNV?
6. **Chuyển tiếp:** Với nghiệp vụ chưa hỗ trợ, ticket được chuyển cho ai và qua kênh nào?
7. **Tài liệu HDSD:** Đường dẫn hoặc vị trí lưu các tài liệu hướng dẫn gửi kèm cho user.
