import { mutate } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { canManageUser } from "@/lib/rules";
import { audit, HttpError, isDemoMode, issueResetLink, readJson, requireSession, run } from "@/lib/server";

/**
 * Reset mật khẩu (chỉ IT Support). {id} là id hoặc email.
 * - Mặc định: gửi link đặt lại mật khẩu (30 phút, dùng 1 lần) tới email đã đăng ký của tài khoản.
 * - Body { temporaryPassword }: đặt luôn mật khẩu tạm (≥ 8 ký tự) — tiện cho demo / test; hãy báo user đổi lại.
 * Cả hai cách đều gỡ tạm khóa do đăng nhập sai và vô hiệu các link đặt lại mật khẩu cũ.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return run(async () => {
    const { id } = await ctx.params;
    const body = await readJson<{ temporaryPassword?: string }>(req).catch(() => ({}) as { temporaryPassword?: string });
    const { user: actor } = await requireSession();

    return mutate((db) => {
      const me = db.users.find((u) => u.id === actor.id)!;
      const target = db.users.find((u) => u.id === id || u.email === decodeURIComponent(id).toLowerCase());
      if (!target || !canManageUser(db, me, target)) throw new HttpError(404, "Không tìm thấy tài khoản hoặc không có quyền quản lý");
      target.lockUntil = undefined;
      target.failedLogins = 0;

      if (body.temporaryPassword !== undefined) {
        if (typeof body.temporaryPassword !== "string" || body.temporaryPassword.length < 8) {
          throw new HttpError(400, "Mật khẩu tạm phải có ít nhất 8 ký tự");
        }
        target.passwordHash = hashPassword(body.temporaryPassword);
        db.resetTokens = db.resetTokens.filter((t) => t.userId !== target.id);
        audit(db, me.id, "user.set_temporary_password", target.email);
        return { message: `Đã đặt mật khẩu tạm cho ${target.email}. Hãy báo user đăng nhập và đổi mật khẩu.` };
      }

      const link = issueResetLink(db, target.id, req);
      audit(db, me.id, "user.reset_password", target.email);
      return {
        message: `Đã gửi link đặt lại mật khẩu tới ${target.email}.`,
        ...(isDemoMode() ? { demoResetLink: link } : {}),
      };
    });
  });
}
