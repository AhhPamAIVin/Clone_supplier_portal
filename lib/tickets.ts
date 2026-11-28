import { approverIssues, type ApproverIssue } from "./approvalChecks";
import { PERMISSION_LABELS } from "./catalog";
import type { ApprovalRequest, DB, SupportTicket, User } from "./types";

/** Role có quyền duyệt cấp cao / quản trị: không bao giờ gán một chạm từ hàng đợi, kể cả cho AI agent sau này. */
export const HIGH_PRIVILEGE_ROLES = ["IT_SUPPORT", "PROCUREMENT_DIRECTOR", "PROCUREMENT_MANAGER", "CHIEF_ACCOUNTANT"];

const brief = (u: User) => ({
  id: u.id,
  email: u.email,
  name: u.name,
  title: u.title,
  accountType: u.accountType,
  companyCode: u.companyCode,
  vendorCode: u.vendorCode,
  roles: u.roles,
  status: u.status,
  lockUntil: u.lockUntil,
});

/**
 * Tra cứu tự động cho một yêu cầu hỗ trợ: vendor trên SAP, tài khoản liên quan, role nên cấp,
 * người cần xác nhận, và các gợi ý xử lý. IT Support (và sau này AI agent) dựa vào đây để quyết định.
 * Dữ liệu người gửi tự khai (email, MST, mã vendor) chưa được xác minh; luật xử lý nằm trong `hints`.
 */
export function ticketLookup(db: DB, t: SupportTicket) {
  const hints: string[] = [];
  const vendorByCode = t.vendorCode ? db.vendors.find((v) => v.code === t.vendorCode) : undefined;
  const mstMismatch = !!vendorByCode && !!t.mst && vendorByCode.mst !== t.mst;
  const vendor = vendorByCode && !mstMismatch ? vendorByCode : undefined;
  const vendorAdmin = vendor ? db.users.find((u) => u.accountType === "NCC" && u.vendorCode === vendor.code) : undefined;

  // Tài khoản liên quan: người gửi đã đăng nhập, hoặc tài khoản trùng email người gửi khai.
  const account = t.requesterId
    ? db.users.find((u) => u.id === t.requesterId)
    : db.users.find((u) => u.email === t.contactEmail.toLowerCase());

  // Tài khoản cần xử lý (reset / mở khóa): tài khoản trùng email, nếu không thì admin của NCC khớp MST + mã vendor.
  const target = account ?? vendorAdmin;
  const manager = account?.managerId ? db.users.find((u) => u.id === account.managerId) : undefined;

  if (t.vendorCode && !vendorByCode) hints.push(`Mã vendor ${t.vendorCode} không tồn tại trên SAP.`);
  if (mstMismatch) {
    hints.push(
      `MST ${t.mst} không khớp mã vendor ${t.vendorCode} (MST trên SAP: ${vendorByCode!.mst}). Chưa xác minh được NCC — hỏi thêm tên công ty, người liên hệ trước khi xử lý.`,
    );
  }
  if (vendor?.status === "BLOCKED") hints.push(`Vendor ${vendor.code} đang bị chặn trên SAP — chuyển bộ phận mua hàng, không cấp/reset tài khoản.`);

  let suggestedRoles: { id: string; name: string }[] = [];
  let approval: ReturnType<typeof approvalBrief> | null = null;
  let issues: ApproverIssue[] = [];

  switch (t.category) {
    case "APPROVAL": {
      const a = db.approvals.find((x) => x.id === t.approvalId);
      if (!a) {
        hints.push("Không tìm thấy yêu cầu phê duyệt được nhắc tới.");
        break;
      }
      approval = approvalBrief(db, a);
      if (a.status !== "PENDING") {
        hints.push(`Yêu cầu ${a.code} đã kết thúc (${a.status === "APPROVED" ? "đã duyệt" : "bị từ chối"}) — không đổi người duyệt được; hướng dẫn user tạo yêu cầu mới nếu cần.`);
        break;
      }
      issues = approverIssues(db, a);
      if (!issues.length) {
        hints.push("Không phát hiện người duyệt sai theo luật tự động (ngành hàng, tài khoản bị khóa). Đọc nội dung user báo và kiểm tra thủ công.");
      }
      for (const i of issues) {
        hints.push(`Cấp ${i.level} (${i.label}): ${i.message}`);
        if (i.suggestions.length) hints.push(`Đề xuất đổi cấp ${i.level} sang: ${i.suggestions.map((s) => s.name).join(", ")}.`);
        else hints.push(`Không có người thay thế hợp lệ cho cấp ${i.level} — cần IT cấp role cho người phù hợp trước.`);
      }
      hints.push("Sau khi đổi, thông báo cho người tạo và người duyệt mới.");
      break;
    }
    case "FORGOT_PASSWORD":
      if (!target && !mstMismatch) hints.push("Không tìm thấy tài khoản khớp email hoặc MST + mã vendor — hỏi thêm thông tin.");
      if (target) {
        if (target.email !== t.contactEmail.toLowerCase()) {
          hints.push(`Email người gửi (${t.contactEmail}) khác email đăng ký (${target.email}). Chỉ gửi link đặt lại mật khẩu về email đăng ký.`);
        }
        if (target.status === "LOCKED") hints.push("Tài khoản đang bị khóa — xác minh lý do khóa trước khi mở.");
        else if (target.lockUntil && Date.parse(target.lockUntil) > Date.now()) hints.push("Tài khoản đang tạm khóa do đăng nhập sai nhiều lần; gửi link đặt lại mật khẩu sẽ giúp user đăng nhập lại.");
        else hints.push(`Có thể gửi link đặt lại mật khẩu tới ${target.email}.`);
      }
      break;
    case "NO_ACCOUNT":
      if (vendor && vendor.status === "ACTIVE" && !vendorAdmin) {
        hints.push(`NCC chưa có tài khoản — có thể cấp tài khoản admin từ SAP, email theo SAP: ${vendor.contactEmail}.`);
        if (vendor.contactEmail !== t.contactEmail.toLowerCase()) {
          hints.push(`Email người gửi (${t.contactEmail}) khác email liên hệ trên SAP — tài khoản sẽ được tạo với email trên SAP.`);
        }
      }
      if (vendorAdmin) hints.push(`NCC đã có tài khoản admin (${vendorAdmin.email}). Nếu người gửi là nhân viên NCC, xác nhận với admin NCC rồi tạo tài khoản nhân viên.`);
      if (!vendor && !mstMismatch && !t.vendorCode) hints.push("Thiếu MST / mã vendor — hỏi thêm thông tin.");
      break;
    case "PERMISSION":
      if (!account) {
        hints.push("Không xác định được tài khoản người xin quyền.");
        break;
      }
      if (t.permission && account.roles.some((r) => db.roles.find((x) => x.id === r)?.permissions.includes(t.permission!))) {
        hints.push(`Tài khoản đã có quyền "${PERMISSION_LABELS[t.permission] ?? t.permission}" — có thể user chỉ cần đăng xuất / tải lại trang.`);
      } else if (t.permission) {
        const scope = account.accountType === "CBNV" ? "INTERNAL" : "SUPPLIER";
        const matching = db.roles
          .filter((r) => r.scope === scope && r.id !== "SUPPLIER_ADMIN" && r.permissions.includes(t.permission!))
          .sort((a, b) => a.permissions.length - b.permissions.length);
        // Chỉ đề xuất role thường, ít quyền nhất (least privilege), tối đa 2. Role cấp cao không gán một chạm.
        suggestedRoles = matching
          .filter((r) => !HIGH_PRIVILEGE_ROLES.includes(r.id))
          .slice(0, 2)
          .map((r) => ({ id: r.id, name: r.name }));
        if (!matching.length) {
          hints.push("Không có role phù hợp với loại tài khoản này cho quyền được xin.");
        } else if (!suggestedRoles.length) {
          hints.push(
            `Chỉ role cấp cao có quyền này (${matching.map((r) => r.name).join(", ")}): gán thủ công tại "Mở tài khoản" sau khi có xác nhận bằng văn bản.`,
          );
        }
      }
      if (manager) {
        hints.push(`Cần ${manager.name} (${manager.title ?? manager.email}) xác nhận trước khi cấp quyền.`);
      } else if (account.accountType === "CBNV") {
        hints.push("Chưa có thông tin quản lý trực tiếp — xác nhận với trưởng bộ phận trước khi cấp quyền.");
      }
      break;
  }

  return {
    vendor: vendorByCode
      ? { code: vendorByCode.code, name: vendorByCode.name, mst: vendorByCode.mst, status: vendorByCode.status, contactEmail: vendorByCode.contactEmail }
      : null,
    mstMismatch,
    vendorAdmin: vendorAdmin ? brief(vendorAdmin) : null,
    account: account ? brief(account) : null,
    target: target ? brief(target) : null,
    manager: manager && t.category !== "APPROVAL" ? { name: manager.name, title: manager.title, email: manager.email } : null,
    suggestedRoles,
    approval,
    approverIssues: issues,
    hints,
  };
}

function approvalBrief(db: DB, a: ApprovalRequest) {
  const name = (id: string) => db.users.find((u) => u.id === id)?.name ?? id;
  return {
    id: a.id,
    code: a.code,
    title: a.title,
    status: a.status,
    company: db.companies.find((c) => c.code === a.companyCode)?.shortName ?? a.companyCode,
    type: db.workflows.find((w) => w.type === a.type)?.name ?? a.type,
    vendorCategory: db.vendors.find((v) => v.code === a.vendorCode)?.category,
    creator: name(a.createdBy),
    steps: a.steps.map((s) => ({ level: s.level, label: s.label, approver: name(s.approverId), status: s.status })),
  };
}
