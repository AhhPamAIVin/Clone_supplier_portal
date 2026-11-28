// Danh mục dùng chung cho cả client và server.

export const PERMISSION_LABELS: Record<string, string> = {
  "approval.create": "Tạo yêu cầu phê duyệt",
  "approval.approve": "Phê duyệt",
  "quotation.view": "Báo giá",
  "po.view": "Đơn hàng",
  "delivery.view": "Giao hàng, nhập kho",
  "invoice.view": "Hóa đơn",
  "admin.users": "Quản trị tài khoản & phân quyền",
  "admin.workflow": "Chỉnh luồng duyệt",
  "admin.vendors": "Tra cứu vendor SAP & cấp tài khoản",
  "admin.audit": "Xem nhật ký hệ thống",
};

export const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  NCC: "Admin NCC",
  NV: "Nhân viên NCC",
  CBNV: "CBNV nội bộ",
};

/** Các module nghiệp vụ chưa được xây dựng chi tiết trong bản demo. */
export const MODULES = [
  { slug: "quotation", name: "Báo giá", permission: "quotation.view" },
  { slug: "po", name: "Đơn hàng", permission: "po.view" },
  { slug: "delivery", name: "Giao hàng, nhập kho", permission: "delivery.view" },
  { slug: "invoice", name: "Hóa đơn", permission: "invoice.view" },
] as const;

export const TICKET_CATEGORY_LABELS: Record<string, string> = {
  FORGOT_PASSWORD: "Quên mật khẩu / email",
  NO_ACCOUNT: "Chưa có tài khoản",
  PERMISSION: "Xin cấp quyền",
  APPROVAL: "Luồng duyệt",
  OTHER: "Khác",
};

export const STATUS_LABELS: Record<string, string> = {
  OPEN: "Chờ xử lý",
  DONE: "Đã xử lý",
  PENDING: "Đang chờ duyệt",
  APPROVED: "Đã duyệt",
  REJECTED: "Từ chối",
  WAITING: "Chưa tới lượt",
  ACTIVE: "Hoạt động",
  LOCKED: "Đã khóa",
  BLOCKED: "Bị chặn trên SAP",
};

export function formatVnd(amount: number): string {
  return new Intl.NumberFormat("vi-VN").format(amount) + " ₫";
}

export function formatDate(iso?: string): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });
}
