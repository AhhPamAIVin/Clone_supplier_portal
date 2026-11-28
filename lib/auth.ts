import crypto from "crypto";
import { cookies } from "next/headers";
import { readDb } from "./db";
import type { DB, User } from "./types";

export const SESSION_COOKIE = "sp_session";
const MAX_AGE_SECONDS = 60 * 60 * 8; // 8 giờ

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (s) return s;
  if (process.env.VERCEL) console.warn("SESSION_SECRET chưa được đặt — đang dùng khóa mặc định, KHÔNG an toàn.");
  return "dev-only-secret-change-me";
}

function sign(value: string): string {
  return crypto.createHmac("sha256", secret()).update(value).digest("base64url");
}

export function createSessionValue(userId: string): string {
  const payload = `${userId}.${Date.now() + MAX_AGE_SECONDS * 1000}`;
  return `${payload}.${sign(payload)}`;
}

function parseSessionValue(value: string | undefined): string | null {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  const [userId, exp, sig] = parts;
  const expected = sign(`${userId}.${exp}`);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  if (Number(exp) < Date.now()) return null;
  return userId;
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: MAX_AGE_SECONDS,
};

/** Người dùng của phiên hiện tại (null nếu chưa đăng nhập, phiên hết hạn hoặc tài khoản bị khóa). */
export async function getSession(): Promise<{ user: User; db: DB } | null> {
  const store = await cookies();
  const userId = parseSessionValue(store.get(SESSION_COOKIE)?.value);
  if (!userId) return null;
  const db = await readDb();
  const user = db.users.find((u) => u.id === userId);
  if (!user || user.status !== "ACTIVE") return null;
  return { user, db };
}
