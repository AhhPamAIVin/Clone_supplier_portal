# Supplier Portal — Mô tả hệ thống & phạm vi hỗ trợ

> **Phiên bản:** v0.2 — 28/11/2026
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
| Tài khoản nhân viên NCC | **NV** | Nhân viên thuộc NCC, dùng chung dữ liệu của NCC đó | **Admin NCC tự quản lý** |
| Tài khoản cán bộ nhân viên nội bộ | **CBNV** | Nhân viên doanh nghiệp: mua hàng, kho, kế toán, người phê duyệt | IT Support |

Quyền vào từng chức năng được cấp bằng **role** trong Admin Supplier Portal. Khi mới tạo, tài khoản chưa có quyền vào chức năng nào và cần được gán role phù hợp.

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
    A[User yêu cầu hỗ trợ tài khoản] --> B{Có MST và mã vendor?}
    B -- Chưa có --> C[Hỏi thêm thông tin]
    C --> B
    B -- Có --> D[Tra cứu email admin NCC]
    D --> E{Đã có tài khoản?}
    E -- Có --> F[Cung cấp email đăng nhập<br/>+ hướng dẫn reset mật khẩu]
    E -- Chưa --> G[Tạo tài khoản qua SAP]
    G --> F
    F --> H[Gửi tài liệu hướng dẫn sử dụng]
```

**Lưu ý:**
- Đa số yêu cầu chỉ cần **cung cấp email đăng nhập và tài liệu hướng dẫn**.
- Yêu cầu của nhân viên NCC (NV) được chuyển cho **admin NCC**, vì NCC tự quản lý tài khoản nhân viên của mình.
- Tạo tài khoản mới **cần truy cập SAP**.

### 4.2 Phân quyền

**Vấn đề:** Tài khoản NCC, NV hoặc CBNV chưa được cấp quyền vào một chức năng cụ thể.

**Xử lý:**
1. Xác định chức năng user cần dùng.
2. Gán role tương ứng trong **Admin Supplier Portal**.
3. Thông báo cho user.

### 4.3 Luồng duyệt

**Vấn đề:** Nhiều nghiệp vụ phải qua quy trình phê duyệt nhiều cấp. User không biết approver tiếp theo là ai, hoặc chọn sai approver.

**Xử lý:**
1. Nếu chọn sai approver: IT Support sửa lại trong **Admin Supplier Portal**.
2. Thông báo cho user sau khi sửa.
3. Gửi kèm tài liệu hướng dẫn sử dụng về luồng duyệt.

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

1. **Xác minh danh tính:** Chỉ cần MST và mã vendor là có thể tra ra email admin. Hai thông tin này có thể không bí mật (MST là thông tin công khai). Có cần thêm bước xác minh trước khi cung cấp email không, ví dụ chỉ gửi về chính email đã đăng ký?
2. **Reset mật khẩu:** User tự reset qua link "Quên mật khẩu", hay IT Support reset trong Admin Supplier Portal?
3. **"Hỏi thêm thông tin"** khi chưa đủ dữ liệu tra cứu: cụ thể là những thông tin nào (tên công ty, người liên hệ…)?
4. **Tạo tài khoản qua SAP:** Ai thực hiện, mất bao lâu, và user được thông báo bằng cách nào?
5. **Danh sách role:** Có bảng ánh xạ chức năng ↔ role không? Ai được phép yêu cầu cấp role cho CBNV?
6. **Chuyển tiếp:** Với nghiệp vụ chưa hỗ trợ, ticket được chuyển cho ai và qua kênh nào?
7. **Tài liệu HDSD:** Đường dẫn hoặc vị trí lưu các tài liệu hướng dẫn gửi kèm cho user.
