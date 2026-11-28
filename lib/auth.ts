import crypto from "crypto";
import { cookies, headers } from "next/headers";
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

/** Tài khoản kỹ thuật mà mọi request dùng API key được thực hiện dưới danh nghĩa (để nhật ký ghi rõ "do API làm"). */
export const API_USER_ID = "u-api";

function apiKeyFrom(h: Headers): string | null {
  const key = h.get("x-api-key");
  if (key) return key.trim();
  const auth = h.get("authorization");
  return auth?.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : null;
}

/** API_KEY chưa đặt (hoặc quá ngắn) thì tắt hẳn xác thực bằng API key. */
function isValidApiKey(key: string): boolean {
  const expected = process.env.API_KEY;
  if (!expected || expected.length < 16) return false;
  const a = Buffer.from(key);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Người dùng của request hiện tại (null nếu chưa đăng nhập, phiên hết hạn hoặc tài khoản bị khóa).
 * Thứ tự: header API key (x-api-key / Authorization: Bearer) → cookie phiên đăng nhập.
 * Có gửi API key mà sai thì coi như chưa đăng nhập (không rơi xuống cookie).
 */
export async function getSession(): Promise<{ user: User; db: DB; via: "api-key" | "cookie" } | null> {
  const key = apiKeyFrom(await headers());
  if (key) {
    if (!isValidApiKey(key)) return null;
    const db = await readDb();
    const user = db.users.find((u) => u.id === API_USER_ID);
    return user && user.status === "ACTIVE" ? { user, db, via: "api-key" } : null;
  }

  const store = await cookies();
  const userId = parseSessionValue(store.get(SESSION_COOKIE)?.value);
  if (!userId) return null;
  const db = await readDb();
  const user = db.users.find((u) => u.id === userId);
  if (!user || user.status !== "ACTIVE") return null;
  return { user, db, via: "cookie" };
}
