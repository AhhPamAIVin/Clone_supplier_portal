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

/** Loại yêu cầu gửi từ các form trong portal (form hỗ trợ tài khoản, xin cấp quyền, báo đổi người duyệt). */
export type TicketCategory = "FORGOT_PASSWORD" | "NO_ACCOUNT" | "PERMISSION" | "APPROVAL" | "OTHER";

// ---------- Helpdesk: ManageEngine ServiceDesk Plus ----------
// Ticket nằm ở hệ thống helpdesk bên ngoài. Portal chỉ ĐỌC ticket thuộc group Supply Portal;
// mọi thao tác GHI (tạo ticket, sửa ticket, thêm ghi chú) đi qua bản giả lập (mock) lưu trong portal.

export interface SdpRef {
  id?: string;
  name: string;
}

export interface SdpTime {
  /** Epoch milliseconds dạng chuỗi (định dạng của ServiceDesk Plus API v3). */
  value: string;
  display_value?: string;
}

/** Một request theo cấu trúc ServiceDesk Plus API v3 (chỉ các trường portal dùng). */
export interface SdpRequest {
  id: string;
  display_id: string;
  subject: string;
  description?: string | null;
  status?: SdpRef | null;
  priority?: SdpRef | null;
  group?: SdpRef | null;
  category?: SdpRef | null;
  subcategory?: SdpRef | null;
  requester?: (SdpRef & { email_id?: string | null }) | null;
  technician?: (SdpRef & { email_id?: string | null }) | null;
  level?: SdpRef | null;
  urgency?: SdpRef | null;
  impact?: SdpRef | null;
  sla?: SdpRef | null;
  site?: SdpRef | null;
  department?: SdpRef | null;
  mode?: SdpRef | null;
  created_time?: SdpTime | null;
  due_by_time?: SdpTime | null;
  last_updated_time?: SdpTime | null;
  resolved_time?: SdpTime | null;
  is_overdue?: boolean;
}

/**
 * Trường admin đã sửa trên ticket (ghi vào mock, không gửi lên ServiceDesk Plus).
 * Có key = đã sửa; giá trị null = đã xóa trường đó. Group không sửa được (ticket phải ở lại group Supply Portal).
 */
export interface HelpdeskOverride {
  subject?: string;
  description?: string;
  status?: string;
  priority?: string | null;
  urgency?: string | null;
  impact?: string | null;
  level?: string | null;
  category?: string | null;
  subcategory?: string | null;
  mode?: string | null;
  department?: string | null;
  site?: string | null;
  /** ISO time hoặc null. */
  dueBy?: string | null;
  technician?: SdpRef | null;
  requester?: { name: string; email: string | null };
}

export interface HelpdeskNote {
  id: string;
  at: string;
  author: string;
  text: string;
  source: "sdp" | "mock";
}

export interface HelpdeskHistory {
  at: string;
  by: string;
  changes: string[];
}

/** Kho giả lập cho phần GHI lên helpdesk. */
export interface HelpdeskStore {
  /** Ticket tạo từ portal (giả lập POST /requests lên ServiceDesk Plus). */
  created: SdpRequest[];
  /** Thay đổi của admin, ghép lên dữ liệu đọc được khi hiển thị (giả lập PUT /requests/{id}). */
  overrides: Record<string, HelpdeskOverride>;
  /** Ghi chú thêm từ portal (giả lập POST /requests/{id}/notes). */
  notes: Record<string, HelpdeskNote[]>;
  history: Record<string, HelpdeskHistory[]>;
  seq: number;
}

/** Ticket đã chuẩn hóa, trả về cho giao diện / API của portal. */
export interface HelpdeskTicket {
  id: string;
  displayId: string;
  subject: string;
  /** Mô tả dạng văn bản thuần (đã bỏ HTML). */
  description: string;
  status: string;
  priority: string | null;
  group: SdpRef | null;
  category: string | null;
  subcategory: string | null;
  requester: { name: string; email: string | null } | null;
  technician: SdpRef | null;
  level: string | null;
  urgency: string | null;
  impact: string | null;
  sla: string | null;
  site: string | null;
  department: string | null;
  mode: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  dueBy: string | null;
  resolvedAt: string | null;
  overdue: boolean;
  /** sdp: đọc từ ServiceDesk Plus; mock: ticket tạo từ portal (giả lập). */
  source: "sdp" | "mock";
  /** Có thay đổi từ portal (mock) đang được ghép lên dữ liệu gốc. */
  edited: boolean;
  notes?: HelpdeskNote[];
  history?: HelpdeskHistory[];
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
  helpdesk: HelpdeskStore;
  resetTokens: ResetToken[];
  outbox: OutboxEmail[];
  audit: AuditEntry[];
  counters: { approval: number };
}
