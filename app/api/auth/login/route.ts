import { NextResponse } from "next/server";
import { createSessionValue, SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth";
import { mutate } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import { audit, HttpError, readJson, run, toPublic } from "@/lib/server";
import type { User } from "@/lib/types";

const MAX_FAILED = 5;
const LOCK_MINUTES = 15;

export async function POST(req: Request) {
  return run(async () => {
    const { email, password } = await readJson<{ email?: string; password?: string }>(req);
    if (!email || !password) throw new HttpError(400, "Nhập email và mật khẩu");

    // mutate() chỉ lưu khi hàm trả về bình thường, nên lỗi được trả ra dưới dạng giá trị để
    // bộ đếm đăng nhập sai vẫn được lưu lại.
    const result = await mutate((db): { user: User } | { status: number; error: string } => {
      const u = db.users.find((x) => x.email === email.trim().toLowerCase());
      const now = Date.now();
      if (u?.lockUntil && Date.parse(u.lockUntil) > now) {
        const minutes = Math.ceil((Date.parse(u.lockUntil) - now) / 60000);
        return { status: 429, error: `Đăng nhập sai quá ${MAX_FAILED} lần. Vui lòng thử lại sau ${minutes} phút hoặc dùng "Quên mật khẩu".` };
      }
      if (!u || !verifyPassword(password, u.passwordHash)) {
        if (u) {
          u.failedLogins = (u.failedLogins ?? 0) + 1;
          if (u.failedLogins >= MAX_FAILED) {
            u.failedLogins = 0;
            u.lockUntil = new Date(now + LOCK_MINUTES * 60000).toISOString();
            audit(db, null, "auth.lockout", u.email, `Sai mật khẩu ${MAX_FAILED} lần, tạm khóa ${LOCK_MINUTES} phút`);
          }
        }
        return { status: 401, error: "Email hoặc mật khẩu không đúng" };
      }
      if (u.status !== "ACTIVE") return { status: 403, error: "Tài khoản đã bị khóa. Liên hệ IT Support hoặc admin NCC." };
      u.failedLogins = 0;
      u.lockUntil = undefined;
      u.lastLoginAt = new Date(now).toISOString();
      audit(db, u.id, "auth.login", u.email);
      return { user: u };
    });

    if (!("user" in result)) throw new HttpError(result.status, result.error);
    const res = NextResponse.json({ user: toPublic(result.user) });
    res.cookies.set(SESSION_COOKIE, createSessionValue(result.user.id), sessionCookieOptions);
    return res;
  });
}
