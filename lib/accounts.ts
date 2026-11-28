import { companyOf } from "./rules";
import { EMAIL_RE, HttpError } from "./server";
import type { DB, User } from "./types";

/** Kiểm tra quản lý trực tiếp: tồn tại, không phải chính mình, không tạo vòng lặp, đúng phạm vi (cùng NCC với nhân viên NCC). */
export function validateManager(db: DB, target: Pick<User, "id" | "accountType" | "vendorCode">, managerId: unknown): string | undefined {
  if (managerId === null || managerId === "") return undefined;
  if (typeof managerId !== "string") throw new HttpError(400, "managerId phải là chuỗi (hoặc null để bỏ)");
  const manager = db.users.find((u) => u.id === managerId || u.email === managerId.toLowerCase());
  if (!manager) throw new HttpError(400, "Quản lý trực tiếp không tồn tại");
  if (manager.id === target.id) throw new HttpError(400, "Không thể tự làm quản lý của chính mình");
  if (manager.system) throw new HttpError(400, "Không chọn tài khoản kỹ thuật làm quản lý");
  if (target.accountType === "CBNV" && manager.accountType !== "CBNV") throw new HttpError(400, "Quản lý của CBNV phải là CBNV");
  if (target.accountType !== "CBNV" && manager.vendorCode !== target.vendorCode) throw new HttpError(400, "Quản lý của nhân viên NCC phải thuộc cùng NCC");
  // Đi ngược chuỗi quản lý để chặn vòng lặp A → B → A.
  for (let cur: User | undefined = manager, guard = 0; cur && guard < 100; guard++) {
    if (cur.managerId === target.id) throw new HttpError(400, "Quan hệ quản lý tạo thành vòng lặp");
    cur = db.users.find((u) => u.id === cur!.managerId);
  }
  return manager.id;
}

export function validateCategories(raw: unknown): string[] | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw) || raw.some((c) => typeof c !== "string" || !c.trim())) throw new HttpError(400, "categories phải là mảng tên ngành hàng");
  const list = [...new Set((raw as string[]).map((c) => c.trim()))];
  return list.length ? list : undefined;
}

export function validateEmail(db: DB, raw: unknown, exceptId?: string): string {
  if (typeof raw !== "string" || !EMAIL_RE.test(raw.trim())) throw new HttpError(400, "Email không hợp lệ");
  const email = raw.trim().toLowerCase();
  if (db.users.some((u) => u.email === email && u.id !== exceptId)) throw new HttpError(409, "Email đã được sử dụng");
  return email;
}

export function validateCompany(db: DB, raw: unknown): string {
  return companyOf(db, typeof raw === "string" ? raw.toUpperCase() : undefined).code;
}

const clip = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : undefined) || undefined;
export { clip };

/**
 * Lý do không xóa được tài khoản (null = xóa được). Tài khoản đã có lịch sử nghiệp vụ thì nên KHÓA thay vì xóa,
 * để giữ nguyên người tạo / người duyệt trên các yêu cầu cũ.
 */
export function deleteBlocker(db: DB, target: User): string | null {
  const approvals = db.approvals.filter((a) => a.createdBy === target.id || a.steps.some((s) => s.approverId === target.id));
  if (approvals.length) {
    const codes = approvals.slice(0, 5).map((a) => a.code).join(", ");
    return `Tài khoản đã tham gia ${approvals.length} yêu cầu phê duyệt (${codes}${approvals.length > 5 ? ", …" : ""}). Hãy khóa tài khoản (status: LOCKED) thay vì xóa để giữ lịch sử.`;
  }
  const reports = db.users.filter((u) => u.managerId === target.id);
  if (reports.length) {
    return `Có ${reports.length} người đang báo cáo cho tài khoản này (${reports.slice(0, 3).map((u) => u.email).join(", ")}${reports.length > 3 ? ", …" : ""}). Đổi quản lý của họ trước.`;
  }
  if (target.accountType === "NCC" && db.users.some((u) => u.accountType === "NV" && u.vendorCode === target.vendorCode)) {
    return "NCC vẫn còn tài khoản nhân viên. Xóa hoặc chuyển các tài khoản nhân viên trước khi xóa tài khoản admin NCC.";
  }
  return null;
}
