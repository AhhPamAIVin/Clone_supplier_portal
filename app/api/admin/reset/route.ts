import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth";
import { resetDb } from "@/lib/db";
import { requirePermission, requireSession, run } from "@/lib/server";

/** Khôi phục dữ liệu mẫu (chỉ IT Support). Người gọi sẽ bị đăng xuất. */
export async function POST() {
  return run(async () => {
    const { user, db } = await requireSession();
    requirePermission(db, user, "admin.users");
    await resetDb();
    const res = NextResponse.json({ ok: true, message: "Đã khôi phục dữ liệu mẫu" });
    res.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
    return res;
  });
}
