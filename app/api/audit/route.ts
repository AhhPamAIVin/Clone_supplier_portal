import { requirePermission, requireSession, run } from "@/lib/server";

export async function GET(req: Request) {
  return run(async () => {
    const { user, db } = await requireSession();
    requirePermission(db, user, "admin.audit");
    const limit = Math.min(Number(new URL(req.url).searchParams.get("limit") ?? 100) || 100, 500);
    const email = (id: string | null) => (id ? (db.users.find((u) => u.id === id)?.email ?? id) : "(ẩn danh)");
    return { entries: db.audit.slice(0, limit).map((e) => ({ ...e, actor: email(e.actorId) })) };
  });
}
