import { mutate } from "@/lib/db";
import { hashPassword, newId, randomToken } from "@/lib/password";
import { canManageUser, companyOf, validateRoles } from "@/lib/rules";
import {
  audit,
  can,
  HttpError,
  isDemoMode,
  issueResetLink,
  normalizeEmail,
  readJson,
  requireSession,
  run,
  toPublic,
} from "@/lib/server";
import type { User } from "@/lib/types";

/**
 * Danh sách tài khoản: IT Support thấy tất cả, admin NCC thấy tài khoản của NCC mình.
 * Lọc: ?q= (email, tên, mã vendor)  ?company=VHM  ?vendor=V100001  ?type=CBNV|NCC|NV  ?role=BUYER  ?noRole=1
 */
export async function GET(req: Request) {
  return run(async () => {
    const { user, db } = await requireSession();
    const isIt = can(db, user, "admin.users");
    if (!isIt && !can(db, user, "team.manage")) throw new HttpError(403, "Không có quyền xem danh sách tài khoản");

    const p = new URL(req.url).searchParams;
    const q = p.get("q")?.trim().toLowerCase();
    const company = p.get("company");
    const vendor = p.get("vendor")?.toUpperCase();
    const type = p.get("type");
    const role = p.get("role");
    const noRole = p.get("noRole") === "1";
    const users = db.users
      .filter((u) => isIt || (u.vendorCode && u.vendorCode === user.vendorCode))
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
 * Tạo tài khoản.
 * - Admin NCC: tạo nhân viên (NV) cho NCC của mình.
 * - IT Support: tạo CBNV nội bộ, hoặc NV cho một NCC bất kỳ (truyền vendorCode).
 *   Tài khoản admin NCC được tạo qua POST /api/vendors/{code}/provision.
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
      roles?: string[];
    }>(req);
    const { user: actor } = await requireSession();

    return mutate((db) => {
      const me = db.users.find((u) => u.id === actor.id)!;
      const isIt = can(db, me, "admin.users");
      const email = normalizeEmail(body.email);
      const name = body.name?.trim();
      if (!name) throw new HttpError(400, "Nhập họ tên");
      if (db.users.some((u) => u.email === email)) throw new HttpError(409, "Email đã được sử dụng");

      let accountType: User["accountType"];
      let vendorCode: string | undefined;
      let companyCode: string | undefined;
      if (isIt) {
        if (body.accountType !== "CBNV" && body.accountType !== "NV") {
          throw new HttpError(400, "accountType phải là CBNV hoặc NV (admin NCC tạo qua cấp tài khoản từ SAP)");
        }
        accountType = body.accountType;
        if (accountType === "CBNV") companyCode = companyOf(db, body.companyCode).code;
        if (accountType === "NV") {
          vendorCode = body.vendorCode?.trim().toUpperCase();
          if (!db.users.some((u) => u.accountType === "NCC" && u.vendorCode === vendorCode)) {
            throw new HttpError(400, "NCC chưa có tài khoản admin; cần cấp tài khoản admin NCC trước");
          }
        }
      } else if (can(db, me, "team.manage") && me.vendorCode) {
        accountType = "NV";
        vendorCode = me.vendorCode;
      } else {
        throw new HttpError(403, "Không có quyền tạo tài khoản");
      }

      const roles = validateRoles(db, me, accountType, body.roles ?? []);
      const created: User = {
        id: newId("u"),
        email,
        name,
        accountType,
        vendorCode,
        companyCode,
        title: body.title?.trim() || undefined,
        department: body.department?.trim() || undefined,
        roles,
        status: "ACTIVE",
        passwordHash: hashPassword(randomToken()), // người dùng tự đặt mật khẩu qua link
        createdAt: new Date().toISOString(),
      };
      db.users.push(created);
      const link = issueResetLink(db, created.id, req, "welcome");
      audit(db, me.id, "user.create", email, `${accountType} / ${vendorCode ?? companyCode ?? ""}; roles: ${roles.join(", ") || "(trống)"}`);
      return {
        user: toPublic(created),
        message: `Đã tạo tài khoản. Link đặt mật khẩu đã được gửi tới ${email}.`,
        ...(isDemoMode() ? { demoResetLink: link } : {}),
      };
    });
  });
}
