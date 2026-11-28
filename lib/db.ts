import { promises as fs } from "fs";
import path from "path";
import seed from "@/data/seed.json";
import { hashPassword, randomToken } from "./password";
import type { DB, User } from "./types";

/**
 * Lưu toàn bộ dữ liệu trong một tài liệu JSON.
 *
 * - Có biến môi trường Upstash / Vercel KV -> lưu trong Redis (bền vững, dùng được trên Vercel).
 * - Chạy local                              -> lưu ở data/db.json.
 * - Trên Vercel nhưng không có Redis        -> lưu ở /tmp: chỉ tồn tại trong một instance và
 *                                             quay về dữ liệu mẫu khi instance khởi động lại.
 */

const KEY = "supplier-portal:db";
const REDIS_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const REDIS_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

export type StorageMode = "redis" | "file" | "ephemeral";

export function storageMode(): StorageMode {
  if (REDIS_URL && REDIS_TOKEN) return "redis";
  return process.env.VERCEL ? "ephemeral" : "file";
}

function filePath(): string {
  return storageMode() === "ephemeral"
    ? "/tmp/supplier-portal-db.json"
    : path.join(process.cwd(), "data", "db.json");
}

async function redis(command: unknown[]): Promise<unknown> {
  const res = await fetch(REDIS_URL!, {
    method: "POST",
    headers: { Authorization: `Bearer ${REDIS_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(command),
    cache: "no-store",
  });
  const body = (await res.json()) as { result?: unknown; error?: string };
  if (!res.ok || body.error) throw new Error(`Redis error: ${body.error ?? res.status}`);
  return body.result;
}

/** credential: "admin" → ADMIN_PASSWORD; "none" → không đăng nhập bằng mật khẩu được (VD: tài khoản API); mặc định → SEED_PASSWORD. */
type SeedUser = Omit<User, "passwordHash"> & { credential?: "admin" | "none" };

/**
 * Mật khẩu không nằm trong seed:
 * - ADMIN_PASSWORD : tài khoản quản trị hệ thống (admin@vingroup.example)
 * - SEED_PASSWORD  : mọi tài khoản mẫu còn lại
 * Thiếu biến nào thì dùng mật khẩu ngẫu nhiên (không ai đăng nhập được) thay vì một mật khẩu mặc định dễ đoán.
 */
function seedPasswords() {
  const admin = process.env.ADMIN_PASSWORD;
  const others = process.env.SEED_PASSWORD;
  if (!admin) console.warn("ADMIN_PASSWORD chưa được đặt — tài khoản quản trị sẽ không đăng nhập được.");
  if (!others) console.warn("SEED_PASSWORD chưa được đặt — các tài khoản mẫu sẽ không đăng nhập được.");
  return { admin: admin || randomToken(), others: others || randomToken() };
}

export function buildSeed(): DB {
  const data = structuredClone(seed) as unknown as Omit<DB, "users"> & { users: SeedUser[] };
  const pw = seedPasswords();
  // Băm mỗi mật khẩu một lần rồi dùng lại: scrypt chậm có chủ đích, băm 100+ lần sẽ mất vài giây.
  const hashes = { admin: hashPassword(pw.admin), others: hashPassword(pw.others) };
  const users: User[] = data.users.map(({ credential, ...u }) => ({
    ...u,
    passwordHash: credential === "admin" ? hashes.admin : credential === "none" ? hashPassword(randomToken()) : hashes.others,
  }));
  // Kho giả lập cho phần GHI lên helpdesk (xem lib/helpdesk.ts).
  const helpdesk = { created: [], overrides: {}, notes: {}, history: {}, seq: 0 };
  return { ...(data as unknown as DB), users, outbox: [], helpdesk };
}

async function load(): Promise<DB | null> {
  if (storageMode() === "redis") {
    const raw = (await redis(["GET", KEY])) as string | null;
    return raw ? (JSON.parse(raw) as DB) : null;
  }
  try {
    return JSON.parse(await fs.readFile(filePath(), "utf8")) as DB;
  } catch {
    return null;
  }
}

async function save(db: DB): Promise<void> {
  const raw = JSON.stringify(db, null, 2);
  if (storageMode() === "redis") {
    await redis(["SET", KEY, raw]);
    return;
  }
  await fs.mkdir(path.dirname(filePath()), { recursive: true });
  await fs.writeFile(filePath(), raw, "utf8");
}

export async function readDb(): Promise<DB> {
  const existing = await load();
  // Dữ liệu mẫu đổi phiên bản (cấu trúc mới) -> nạp lại từ seed.
  if (existing && existing.version === seed.version) return existing;
  const fresh = buildSeed();
  await save(fresh);
  return fresh;
}

// Tuần tự hóa các thao tác ghi trong cùng một process để tránh ghi đè lẫn nhau.
let queue: Promise<unknown> = Promise.resolve();

export function mutate<T>(fn: (db: DB) => T | Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const db = await readDb();
    const result = await fn(db);
    await save(db);
    return result;
  });
  queue = run.catch(() => undefined);
  return run;
}

export async function resetDb(): Promise<void> {
  await save(buildSeed());
}
