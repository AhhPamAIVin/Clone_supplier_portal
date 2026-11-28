import { mutate } from "@/lib/db";
import { hashPassword, newId, randomToken } from "@/lib/password";
import { clip, validateCategories, validateManager } from "@/lib/accounts";
import { canManageUser, companyOf, validateRoles } from "@/lib/rules";
import {
  audit,
  HttpError,
  isDemoMode,
  issueResetLink,
  normalizeEmail,
  readJson,
  requirePermission,
  requireSession,
  run,
  toPublic,
} from "@/lib/server";
import type { User } from "@/lib/types";

/**
 * Danh sách tài khoản (chỉ IT Support).
 * Lọc: ?q= (email, tên, mã vendor)  ?company=VHM  ?vendor=V100001  ?type=CBNV|NCC|NV  ?role=BUYER  ?noRole=1
 */
export async function GET(req: Request) {
  return run(async () => {
    const { user, db } = await requireSession();
    requirePermission(db, user, "admin.users");

    const p = new URL(req.url).searchParams;
    const q = p.get("q")?.trim().toLowerCase();
    const company = p.get("company");
    const vendor = p.get("vendor")?.toUpperCase();
    const type = p.get("type");
    const role = p.get("role");
    const noRole = p.get("noRole") === "1";
    const users = db.users
      .filter((u) => !q || [u.email, u.name, u.vendorCode ?? ""].some((s) => s.toLowerCase().includes(q)))
      .filter((u) => !company || u.companyCode === company)
      .filter((u) => !vendor || u.vendorCode === vendor)
      .filter((u) => !type || u.accountType === type)
      .filter((u) => !role || u.roles.includes(role))
      .filter((u) => !noRole || u.roles.length === 0)
      .map((u) => ({ ...toPublic(u), manageable: canManageUser(db, user, u) }));
    return { users };
  });
}

/**
 * Tạo tài khoản (chỉ IT Support): CBNV nội bộ (companyCode) hoặc nhân viên NCC (vendorCode).
 * Tài khoản admin NCC được tạo qua POST /api/vendors/{code}/provision.
 * Body: { email, name, accountType: "CBNV" | "NV", companyCode? (CBNV), vendorCode? (NV), title?, department?, phone?,
 *         roles?, categories? (ngành hàng buyer phụ trách), managerId? (id hoặc email; NV mặc định là admin NCC),
 *         temporaryPassword? (đặt luôn mật khẩu, ≥ 8 ký tự — tiện test; bỏ trống thì gửi link đặt mật khẩu) }
 */
export async function POST(req: Request) {
  return run(async () => {
    const body = await readJson<{
      email?: string;
      name?: string;
      accountType?: string;
      vendorCode?: string;
      companyCode?: string;
      title?: string;
      department?: string;
      phone?: string;
      roles?: string[];
      categories?: string[];
      managerId?: string | null;
      temporaryPassword?: string;
    }>(req);
    const { user: actor } = await requireSession();

    return mutate((db) => {
      const me = db.users.find((u) => u.id === actor.id)!;
      requirePermission(db, me, "admin.users");
      const email = normalizeEmail(body.email);
      const name = body.name?.trim();
      if (!name) throw new HttpError(400, "Nhập họ tên");
      if (db.users.some((u) => u.email === email)) throw new HttpError(409, "Email đã được sử dụng");

      if (body.accountType !== "CBNV" && body.accountType !== "NV") {
        throw new HttpError(400, "accountType phải là CBNV hoặc NV (admin NCC tạo qua cấp tài khoản từ SAP)");
      }
      const accountType: User["accountType"] = body.accountType;
      let vendorCode: string | undefined;
      let companyCode: string | undefined;
      let managerId: string | undefined;
      if (accountType === "CBNV") companyCode = companyOf(db, body.companyCode).code;
      if (accountType === "NV") {
        vendorCode = body.vendorCode?.trim().toUpperCase();
        const vendorAdmin = db.users.find((u) => u.accountType === "NCC" && u.vendorCode === vendorCode);
        if (!vendorAdmin) throw new HttpError(400, "NCC chưa có tài khoản admin; cần cấp tài khoản admin NCC trước");
        managerId = vendorAdmin.id;
      }

      const roles = validateRoles(db, accountType, body.roles ?? []);
      const temp = body.temporaryPassword;
      if (temp !== undefined && (typeof temp !== "string" || temp.length < 8)) throw new HttpError(400, "Mật khẩu tạm phải có ít nhất 8 ký tự");
      const id = newId("u");
      if (body.managerId !== undefined) managerId = validateManager(db, { id, accountType, vendorCode }, body.managerId);
      const created: User = {
        id,
        email,
        name,
        accountType,
        vendorCode,
        companyCode,
        managerId,
        title: clip(body.title, 100),
        department: clip(body.department, 100),
        phone: clip(body.phone, 30),
        categories: validateCategories(body.categories),
        roles,
        status: "ACTIVE",
        // Không có mật khẩu tạm thì người dùng tự đặt mật khẩu qua link.
        passwordHash: hashPassword(temp ?? randomToken()),
        createdAt: new Date().toISOString(),
      };
      db.users.push(created);
      audit(db, me.id, "user.create", email, `${accountType} / ${vendorCode ?? companyCode ?? ""}; roles: ${roles.join(", ") || "(trống)"}`);
      if (temp) {
        return { user: toPublic(created), message: `Đã tạo tài khoản ${email} với mật khẩu tạm.` };
      }
      const link = issueResetLink(db, created.id, req, "welcome");
      return {
        user: toPublic(created),
        message: `Đã tạo tài khoản. Link đặt mật khẩu đã được gửi tới ${email}.`,
        ...(isDemoMode() ? { demoResetLink: link } : {}),
      };
    });
  });
}
