// NCC = tài khoản admin của nhà cung cấp (mỗi NCC đúng 1)
// NV  = nhân viên của nhà cung cấp (do admin NCC tự quản lý)
// CBNV = cán bộ nhân viên nội bộ của tập đoàn / công ty thành viên
export type AccountType = "NCC" | "NV" | "CBNV";

export type UserStatus = "ACTIVE" | "LOCKED";

/** Pháp nhân bên mua: tập đoàn hoặc công ty thành viên. */
export interface Company {
  code: string;
  sapCode: string;
  shortName: string;
  name: string;
  sector: string;
  isHolding: boolean;
  address: string;
  /** Ngành hàng mua sắm chính của công ty. */
  categories: string[];
}

/** Dữ liệu vendor master đồng bộ từ SAP (portal chỉ đọc). */
export interface Vendor {
  code: string;
  mst: string;
  name: string;
  shortName: string;
  category: string;
  /** Các công ty thành viên mà NCC đang cung cấp. */
  companies: string[];
  address: string;
  contactName: string;
  contactEmail: string;
  phone: string;
  bankName: string;
  bankAccount: string;
  paymentTerm: string;
  since: string;
  status: "ACTIVE" | "BLOCKED";
}

export interface User {
  id: string;
  email: string;
  name: string;
  accountType: AccountType;
  vendorCode?: string;
  companyCode?: string;
  title?: string;
  department?: string;
  phone?: string;
  /** Ngành hàng buyer phụ trách (dùng để biết ai là "Buyer phụ trách"). */
  categories?: string[];
  /** Quản lý trực tiếp (người xác nhận khi xin cấp quyền). */
  managerId?: string;
  /** Tài khoản kỹ thuật (VD: quản trị hệ thống), không hiển thị trong sơ đồ tổ chức. */
  system?: boolean;
  roles: string[];
  status: UserStatus;
  passwordHash: string;
  createdAt: string;
  lastLoginAt?: string;
  /** Số lần đăng nhập sai liên tiếp và thời điểm hết tạm khóa. */
  failedLogins?: number;
  lockUntil?: string;
}

export type TicketCategory = "FORGOT_PASSWORD" | "NO_ACCOUNT" | "PERMISSION" | "APPROVAL" | "OTHER";

/**
 * Yêu cầu hỗ trợ tài khoản gửi IT Support. Mọi việc cấp tài khoản, reset mật khẩu, phân quyền
 * đều đi qua hàng đợi này; người dùng không tự làm được.
 */
export interface SupportTicket {
  id: string;
  code: string;
  createdAt: string;
  category: TicketCategory;
  /** Người gửi đã đăng nhập (VD: xin cấp quyền) — danh tính tin cậy được. */
  requesterId?: string;
  /** Thông tin người gửi tự khai (chưa xác minh nếu không có requesterId). */
  contactEmail: string;
  contactName?: string;
  phone?: string;
  mst?: string;
  vendorCode?: string;
  /** Quyền cần cấp (với yêu cầu PERMISSION). */
  permission?: string;
  /** Yêu cầu phê duyệt liên quan (với yêu cầu APPROVAL: chọn sai / cần đổi người duyệt). */
  approvalId?: string;
  message?: string;
  status: "OPEN" | "DONE" | "REJECTED";
  resolvedBy?: string;
  resolvedAt?: string;
  resolution?: string;
}

/** Email hệ thống "gửi đi". Bản demo không gửi email thật; chỉ IT Support xem được hộp thư này. */
export interface OutboxEmail {
  id: string;
  at: string;
  to: string;
  subject: string;
  body: string;
  link?: string;
}

export type PublicUser = Omit<User, "passwordHash">;

export interface Role {
  id: string;
  name: string;
  description: string;
  scope: "SUPPLIER" | "INTERNAL";
  permissions: string[];
}

export interface WorkflowLevel {
  label: string;
  /** Approver của cấp này phải có ít nhất một trong các role sau. */
  roles: string[];
  /** COMPANY: approver thuộc cùng công ty với yêu cầu. GROUP: approver thuộc tập đoàn (holding). */
  scope: "COMPANY" | "GROUP";
}

export interface Workflow {
  type: string;
  name: string;
  description: string;
  /** Ai được tạo loại yêu cầu này. */
  creators: ("SUPPLIER" | "INTERNAL")[];
  levels: WorkflowLevel[];
}

export type StepStatus = "WAITING" | "PENDING" | "APPROVED" | "REJECTED";

export interface ApprovalStep {
  level: number;
  label: string;
  approverId: string;
  status: StepStatus;
  decidedAt?: string;
  comment?: string;
}

export interface LineItem {
  name: string;
  quantity: number;
  unit: string;
  unitPrice: number;
}

export interface ApprovalRequest {
  id: string;
  code: string;
  type: string;
  companyCode: string;
  title: string;
  reference?: string;
  amount: number;
  items?: LineItem[];
  note?: string;
  vendorCode?: string;
  createdBy: string;
  createdAt: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  currentLevel: number;
  steps: ApprovalStep[];
}

export interface ResetToken {
  token: string;
  userId: string;
  expiresAt: string;
}

export interface AuditEntry {
  id: string;
  at: string;
  actorId: string | null;
  action: string;
  target: string;
  detail?: string;
}

export interface DB {
  version: number;
  companies: Company[];
  vendors: Vendor[];
  users: User[];
  roles: Role[];
  workflows: Workflow[];
  approvals: ApprovalRequest[];
  tickets: SupportTicket[];
  resetTokens: ResetToken[];
  outbox: OutboxEmail[];
  audit: AuditEntry[];
  counters: { approval: number; ticket: number };
}
