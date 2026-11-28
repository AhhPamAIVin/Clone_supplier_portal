import { requirePermission, requireSession, run } from "@/lib/server";

/** Hộp thư đi (demo): các email hệ thống lẽ ra đã gửi. Chỉ IT Support xem được. ?to= để lọc theo người nhận. */
export async function GET(req: Request) {
  return run(async () => {
    const { user, db } = await requireSession();
    requirePermission(db, user, "admin.users");
    const to = new URL(req.url).searchParams.get("to")?.trim().toLowerCase();
    return { emails: (db.outbox ?? []).filter((m) => !to || m.to.includes(to)) };
  });
}
