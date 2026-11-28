import { clip, deleteBlocker, validateCategories, validateCompany, validateEmail, validateManager } from "@/lib/accounts";
import { mutate } from "@/lib/db";
import { canManageUser, validateRoles } from "@/lib/rules";
import { audit, HttpError, permissionsOf, readJson, requireSession, run, toPublic } from "@/lib/server";
import type { DB, User } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

const findUser = (db: DB, id: string) => db.users.find((u) => u.id === id || u.email === decodeURIComponent(id).toLowerCase());

function detail(db: DB, u: User) {
  const manager = u.managerId ? db.users.find((x) => x.id === u.managerId) : undefined;
  return {
    user: toPublic(u),
    permissions: permissionsOf(db, u),
    company: db.companies.find((c) => c.code === u.companyCode)?.shortName ?? null,
    vendor: db.vendors.find((v) => v.code === u.vendorCode)?.name ?? null,
    manager: manager ? { id: manager.id, name: manager.name, email: manager.email, title: manager.title } : null,
    directReports: db.users.filter((x) => x.managerId === u.id).map((x) => ({ id: x.id, name: x.name, email: x.email, title: x.title })),
  };
}

/** Xem một tài khoản. {id} là id hoặc email. Kèm quyền, công ty / NCC, quản lý trực tiếp, cấp dưới. */
export async function GET(_req: Request, ctx: Ctx) {
  return run(async () => {
    const { id } = await ctx.params;
    const { user: me, db } = await requireSession();
    const target = findUser(db, id);
    if (!target || (target.id !== me.id && !canManageUser(db, me, target))) throw new HttpError(404, "Không tìm thấy tài khoản");
    return detail(db, target);
  });
}

/**
 * Sửa tài khoản (chỉ IT Support). Chỉ gửi các trường cần đổi:
 * { name, title, department, phone, email, roles, status, categories, managerId, companyCode }
 * - status: "ACTIVE" | "LOCKED". Đặt ACTIVE cũng gỡ tạm khóa do đăng nhập sai.
 * - managerId: id hoặc email quản lý trực tiếp; null để bỏ.
 * - companyCode: chỉ với CBNV.
 */
export async function PATCH(req: Request, ctx: Ctx) {
  return run(async () => {
    const { id } = await ctx.params;
    const body = await readJson<Record<string, unknown>>(req);
    const { user: actor } = await requireSession();

    return mutate((db) => {
      const me = db.users.find((u) => u.id === actor.id)!;
      const target = findUser(db, id);
      if (!target || !canManageUser(db, me, target)) throw new HttpError(404, "Không tìm thấy tài khoản hoặc không có quyền quản lý");

      const changes: string[] = [];
      const set = <K extends keyof User>(key: K, value: User[K], label = String(key)) => {
        if (JSON.stringify(target[key]) === JSON.stringify(value)) return;
        changes.push(`${label}: ${JSON.stringify(target[key] ?? null)} → ${JSON.stringify(value ?? null)}`);
        target[key] = value;
      };

      if (body.name !== undefined) {
        const name = clip(body.name, 100);
        if (!name) throw new HttpError(400, "Họ tên không được trống");
        set("name", name);
      }
      if (body.title !== undefined) set("title", clip(body.title, 100));
      if (body.department !== undefined) set("department", clip(body.department, 100));
      if (body.phone !== undefined) set("phone", clip(body.phone, 30));
      if (body.email !== undefined) set("email", validateEmail(db, body.email, target.id));
      if (body.categories !== undefined) set("categories", validateCategories(body.categories));
      if (body.companyCode !== undefined) {
        if (target.accountType !== "CBNV") throw new HttpError(400, "Chỉ đổi công ty được với tài khoản CBNV");
        set("companyCode", validateCompany(db, body.companyCode));
      }
      if (body.managerId !== undefined) set("managerId", validateManager(db, target, body.managerId));
      if (body.roles !== undefined) {
        const roles = validateRoles(db, target.accountType, body.roles);
        if (target.id === me.id && target.roles.includes("IT_SUPPORT") && !roles.includes("IT_SUPPORT")) {
          throw new HttpError(400, "Không thể tự gỡ role IT_SUPPORT của chính mình");
        }
        set("roles", roles);
      }
      if (body.status !== undefined) {
        if (body.status !== "ACTIVE" && body.status !== "LOCKED") throw new HttpError(400, "status phải là ACTIVE hoặc LOCKED");
        if (target.id === me.id) throw new HttpError(400, "Không thể tự khóa / mở tài khoản của mình");
        set("status", body.status);
        if (body.status === "ACTIVE" && (target.lockUntil || target.failedLogins)) {
          target.lockUntil = undefined;
          target.failedLogins = 0;
          changes.push("gỡ tạm khóa đăng nhập");
        }
      }
      if (!changes.length) throw new HttpError(400, "Không có thay đổi nào");
      audit(db, me.id, "user.update", target.email, changes.join("; "));
      return { ...detail(db, target), changes };
    });
  });
}

/**
 * Xóa tài khoản (chỉ IT Support). Bị chặn (409) nếu tài khoản đã có lịch sử phê duyệt, còn người báo cáo cho mình,
 * hoặc là admin NCC còn nhân viên — khi đó nên khóa thay vì xóa.
 */
export async function DELETE(_req: Request, ctx: Ctx) {
  return run(async () => {
    const { id } = await ctx.params;
    const { user: actor } = await requireSession();

    return mutate((db) => {
      const me = db.users.find((u) => u.id === actor.id)!;
      const target = findUser(db, id);
      if (!target || !canManageUser(db, me, target)) throw new HttpError(404, "Không tìm thấy tài khoản hoặc không có quyền quản lý");
      if (target.id === me.id) throw new HttpError(400, "Không thể tự xóa tài khoản của mình");
      const blocker = deleteBlocker(db, target);
      if (blocker) throw new HttpError(409, blocker);

      db.users = db.users.filter((u) => u.id !== target.id);
      db.resetTokens = db.resetTokens.filter((t) => t.userId !== target.id);
      audit(db, me.id, "user.delete", target.email, `${target.accountType} / ${target.companyCode ?? target.vendorCode ?? ""}`);
      return { ok: true, message: `Đã xóa tài khoản ${target.email}` };
    });
  });
}
