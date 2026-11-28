import { mutate } from "@/lib/db";
import { canManageUser } from "@/lib/rules";
import { audit, HttpError, isDemoMode, issueResetLink, requireSession, run } from "@/lib/server";

/** IT Support / admin NCC gửi lại link đặt mật khẩu cho một tài khoản. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return run(async () => {
    const { id } = await ctx.params;
    const { user: actor } = await requireSession();
    return mutate((db) => {
      const me = db.users.find((u) => u.id === actor.id)!;
      const target = db.users.find((u) => u.id === id);
      if (!target || !canManageUser(db, me, target)) throw new HttpError(404, "Không tìm thấy tài khoản hoặc không có quyền quản lý");
      const link = issueResetLink(db, target.id, req);
      audit(db, me.id, "user.reset_password", target.email);
      return {
        message: `Đã gửi link đặt lại mật khẩu tới ${target.email}.`,
        ...(isDemoMode() ? { demoResetLink: link } : {}),
      };
    });
  });
}
