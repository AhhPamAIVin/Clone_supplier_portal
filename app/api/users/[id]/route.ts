import { mutate } from "@/lib/db";
import { canManageUser, validateRoles } from "@/lib/rules";
import { audit, HttpError, permissionsOf, readJson, requireSession, run, toPublic } from "@/lib/server";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  return run(async () => {
    const { id } = await ctx.params;
    const { user: me, db } = await requireSession();
    const target = db.users.find((u) => u.id === id || u.email === id.toLowerCase());
    if (!target || (target.id !== me.id && !canManageUser(db, me, target))) throw new HttpError(404, "Không tìm thấy tài khoản");
    return { user: toPublic(target), permissions: permissionsOf(db, target) };
  });
}

/** Cập nhật role (phân quyền), trạng thái khóa/mở, hoặc họ tên. */
export async function PATCH(req: Request, ctx: Ctx) {
  return run(async () => {
    const { id } = await ctx.params;
    const body = await readJson<{ roles?: string[]; status?: string; name?: string }>(req);
    const { user: actor } = await requireSession();

    return mutate((db) => {
      const me = db.users.find((u) => u.id === actor.id)!;
      const target = db.users.find((u) => u.id === id);
      if (!target || !canManageUser(db, me, target)) throw new HttpError(404, "Không tìm thấy tài khoản hoặc không có quyền quản lý");

      const changes: string[] = [];
      if (body.roles !== undefined) {
        const roles = validateRoles(db, me, target.accountType, body.roles);
        if (target.id === me.id && target.roles.includes("IT_SUPPORT") && !roles.includes("IT_SUPPORT")) {
          throw new HttpError(400, "Không thể tự gỡ role IT_SUPPORT của chính mình");
        }
        changes.push(`roles: [${target.roles.join(", ")}] → [${roles.join(", ")}]`);
        target.roles = roles;
      }
      if (body.status !== undefined) {
        if (body.status !== "ACTIVE" && body.status !== "LOCKED") throw new HttpError(400, "status phải là ACTIVE hoặc LOCKED");
        if (target.id === me.id) throw new HttpError(400, "Không thể tự khóa tài khoản của mình");
        changes.push(`status: ${target.status} → ${body.status}`);
        target.status = body.status;
      }
      if (body.name !== undefined) {
        if (!body.name.trim()) throw new HttpError(400, "Họ tên không được trống");
        changes.push(`name → ${body.name.trim()}`);
        target.name = body.name.trim();
      }
      if (!changes.length) throw new HttpError(400, "Không có thay đổi nào");
      audit(db, me.id, "user.update", target.email, changes.join("; "));
      return { user: toPublic(target), permissions: permissionsOf(db, target) };
    });
  });
}
