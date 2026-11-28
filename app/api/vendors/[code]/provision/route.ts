import { mutate } from "@/lib/db";
import { hashPassword, newId, randomToken } from "@/lib/password";
import { audit, HttpError, isDemoMode, issueResetLink, normalizeEmail, readJson, requirePermission, requireSession, run, toPublic } from "@/lib/server";
import type { User } from "@/lib/types";

/**
 * Tạo tài khoản admin NCC từ dữ liệu vendor trên SAP.
 * Mặc định dùng email liên hệ trong SAP; có thể truyền { email } để dùng email khác.
 */
export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  return run(async () => {
    const { code } = await ctx.params;
    const body = await readJson<{ email?: string; name?: string }>(req).catch(() => ({}) as { email?: string; name?: string });
    const { user: actor } = await requireSession();

    return mutate((db) => {
      const me = db.users.find((u) => u.id === actor.id)!;
      requirePermission(db, me, "admin.vendors");

      const vendor = db.vendors.find((v) => v.code === code.toUpperCase());
      if (!vendor) throw new HttpError(404, "Không tìm thấy vendor trên SAP");
      if (vendor.status === "BLOCKED") throw new HttpError(400, "Vendor đang bị chặn trên SAP, không thể cấp tài khoản");
      const existing = db.users.find((u) => u.accountType === "NCC" && u.vendorCode === vendor.code);
      if (existing) throw new HttpError(409, `NCC đã có tài khoản admin (${existing.email}). Mỗi NCC chỉ có 1 email admin.`);

      const email = normalizeEmail(body.email || vendor.contactEmail);
      if (db.users.some((u) => u.email === email)) throw new HttpError(409, "Email đã được sử dụng bởi tài khoản khác");

      const created: User = {
        id: newId("u"),
        email,
        name: body.name?.trim() || `Admin ${vendor.name}`,
        accountType: "NCC",
        vendorCode: vendor.code,
        roles: ["SUPPLIER_ADMIN"],
        status: "ACTIVE",
        passwordHash: hashPassword(randomToken()),
        createdAt: new Date().toISOString(),
      };
      db.users.push(created);
      const link = issueResetLink(db, created.id, req, "welcome");
      audit(db, me.id, "vendor.provision", vendor.code, `Tạo admin NCC ${email}`);
      return {
        user: toPublic(created),
        message: `Đã tạo tài khoản admin NCC ${email} và gửi link đặt mật khẩu.`,
        ...(isDemoMode() ? { demoResetLink: link } : {}),
      };
    });
  });
}
