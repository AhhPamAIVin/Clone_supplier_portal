import { can, HttpError } from "./server";
import type { AccountType, ApprovalRequest, DB, User } from "./types";

// ---------- Tài khoản & phân quyền ----------

/** IT Support quản lý mọi tài khoản; admin NCC chỉ quản lý nhân viên (NV) thuộc NCC của mình. */
export function canManageUser(db: DB, actor: User, target: User): boolean {
  // Tài khoản kỹ thuật (quản trị hệ thống) chỉ tự quản lý được chính nó.
  if (target.system) return actor.id === target.id;
  if (can(db, actor, "admin.users")) return true;
  return (
    can(db, actor, "team.manage") &&
    target.accountType === "NV" &&
    !!actor.vendorCode &&
    target.vendorCode === actor.vendorCode
  );
}

/** Kiểm tra danh sách role có hợp lệ với loại tài khoản và quyền của người gán hay không. */
export function validateRoles(db: DB, actor: User, accountType: AccountType, roles: unknown): string[] {
  if (!Array.isArray(roles) || roles.some((r) => typeof r !== "string")) {
    throw new HttpError(400, "roles phải là mảng mã role");
  }
  const unique = [...new Set(roles as string[])];
  const isItSupport = can(db, actor, "admin.users");
  for (const id of unique) {
    const role = db.roles.find((r) => r.id === id);
    if (!role) throw new HttpError(400, `Role không tồn tại: ${id}`);
    const expectedScope = accountType === "CBNV" ? "INTERNAL" : "SUPPLIER";
    if (role.scope !== expectedScope) {
      throw new HttpError(400, `Role ${id} không dùng được cho tài khoản loại ${accountType}`);
    }
    if (id === "SUPPLIER_ADMIN" && accountType !== "NCC") {
      throw new HttpError(400, "Mỗi NCC chỉ có 1 tài khoản admin; không gán SUPPLIER_ADMIN cho nhân viên");
    }
    if (!isItSupport && id === "SUPPLIER_ADMIN") {
      throw new HttpError(403, "Chỉ IT Support được gán role SUPPLIER_ADMIN");
    }
  }
  return unique;
}

// ---------- Luồng duyệt ----------

export function workflowOf(db: DB, type: string) {
  const wf = db.workflows.find((w) => w.type === type);
  if (!wf) throw new HttpError(400, `Loại yêu cầu không tồn tại: ${type}`);
  return wf;
}

export function companyOf(db: DB, code: string | undefined) {
  const c = db.companies.find((x) => x.code === code);
  if (!c) throw new HttpError(400, `Công ty không tồn tại: ${code ?? "(trống)"}`);
  return c;
}

/**
 * Người đủ điều kiện duyệt một cấp: CBNV đang hoạt động, có role phù hợp, có quyền phê duyệt,
 * và thuộc cùng công ty với yêu cầu (hoặc thuộc tập đoàn nếu cấp duyệt ở phạm vi GROUP).
 */
export function eligibleApprovers(db: DB, type: string, level: number, companyCode: string): User[] {
  const lv = workflowOf(db, type).levels[level - 1];
  if (!lv) return [];
  const holding = db.companies.find((c) => c.isHolding)?.code;
  const requiredCompany = lv.scope === "GROUP" ? holding : companyCode;
  return db.users.filter(
    (u) =>
      u.accountType === "CBNV" &&
      u.status === "ACTIVE" &&
      u.companyCode === requiredCompany &&
      u.roles.some((r) => lv.roles.includes(r)) &&
      can(db, u, "approval.approve"),
  );
}

export function assertEligible(db: DB, type: string, level: number, companyCode: string, approverId: string): void {
  if (!eligibleApprovers(db, type, level, companyCode).some((u) => u.id === approverId)) {
    const label = workflowOf(db, type).levels[level - 1]?.label ?? `cấp ${level}`;
    throw new HttpError(400, `Người được chọn không đủ điều kiện duyệt cấp ${level} (${label}) cho công ty ${companyCode}`);
  }
}

/**
 * Ai được xem yêu cầu: IT Support; người tạo; approver; admin NCC của NCC liên quan;
 * CBNV thuộc cùng công ty với yêu cầu.
 */
export function canViewApproval(db: DB, user: User, a: ApprovalRequest): boolean {
  if (can(db, user, "admin.workflow")) return true;
  if (a.createdBy === user.id) return true;
  if (a.steps.some((s) => s.approverId === user.id)) return true;
  if (user.accountType === "CBNV") return !!user.companyCode && user.companyCode === a.companyCode;
  return user.accountType === "NCC" && !!user.vendorCode && user.vendorCode === a.vendorCode;
}

export function currentStep(a: ApprovalRequest) {
  return a.status === "PENDING" ? a.steps.find((s) => s.level === a.currentLevel) : undefined;
}
