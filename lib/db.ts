import { promises as fs } from "fs";
import path from "path";
import { createClient } from "redis";
import seed from "@/data/seed.json";
import { DEFAULT_PASSWORD, hashPassword, randomToken } from "./password";
import type { DB, User } from "./types";

/**
 * Lưu toàn bộ dữ liệu trong một tài liệu JSON.
 *
 * - Có KV_REST_API_URL + KV_REST_API_TOKEN (Upstash)  -> Redis qua REST.
 * - Có REDIS_URL (Redis Cloud / Redis Inc. trên Vercel) -> Redis qua kết nối TCP (redis:// hoặc rediss://).
 * - Chạy local, không có Redis                          -> lưu ở data/db.json.
 * - Trên Vercel nhưng không có Redis                    -> lưu ở /tmp: chỉ tồn tại trong một instance và
 *                                                         quay về dữ liệu mẫu khi instance khởi động lại.
 */

const KEY = "supplier-portal:db";
const REST_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const REST_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const TCP_URL = process.env.REDIS_URL || process.env.KV_URL;

export type StorageMode = "redis" | "file" | "ephemeral";

export function storageMode(): StorageMode {
  if ((REST_URL && REST_TOKEN) || TCP_URL) return "redis";
  return process.env.VERCEL ? "ephemeral" : "file";
}

/** Cách kết nối Redis đang dùng (để kiểm tra cấu hình qua /api/health). */
export function redisDriver(): "rest" | "tcp" | null {
  if (REST_URL && REST_TOKEN) return "rest";
  return TCP_URL ? "tcp" : null;
}

function filePath(): string {
  return storageMode() === "ephemeral"
    ? "/tmp/supplier-portal-db.json"
    : path.join(process.cwd(), "data", "db.json");
}

async function restCommand(command: unknown[]): Promise<unknown> {
  const res = await fetch(REST_URL!, {
    method: "POST",
    headers: { Authorization: `Bearer ${REST_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(command),
    cache: "no-store",
  });
  const body = (await res.json()) as { result?: unknown; error?: string };
  if (!res.ok || body.error) throw new Error(`Redis error: ${body.error ?? res.status}`);
  return body.result;
}

// Kết nối TCP được giữ lại giữa các request trong cùng một instance serverless.
const newTcpClient = () => createClient({ url: TCP_URL, socket: { connectTimeout: 5000 } });
type TcpClient = ReturnType<typeof newTcpClient>;
let tcpClient: Promise<TcpClient> | null = null;

function tcp(): Promise<TcpClient> {
  if (!tcpClient) {
    const client = newTcpClient();
    client.on("error", (e) => console.error("Redis connection error:", e));
    tcpClient = client
      .connect()
      .then(() => client)
      .catch((e) => {
        tcpClient = null; // lần sau thử kết nối lại
        throw e;
      });
  }
  return tcpClient;
}

async function redisGet(): Promise<string | null> {
  if (redisDriver() === "rest") return (await restCommand(["GET", KEY])) as string | null;
  return (await (await tcp()).get(KEY)) as string | null;
}

async function redisSet(value: string): Promise<void> {
  if (redisDriver() === "rest") await restCommand(["SET", KEY, value]);
  else await (await tcp()).set(KEY, value);
}

/** PING tới Redis, trả về thời gian phản hồi (ms). Dùng cho /api/health. */
export async function pingStorage(): Promise<number | null> {
  if (storageMode() !== "redis") return null;
  const start = Date.now();
  if (redisDriver() === "rest") await restCommand(["PING"]);
  else await (await tcp()).ping();
  return Date.now() - start;
}

/** credential: "admin" → ADMIN_PASSWORD; "none" → không đăng nhập bằng mật khẩu được (VD: tài khoản API); mặc định → SEED_PASSWORD. */
type SeedUser = Omit<User, "passwordHash"> & { credential?: "admin" | "none" };

/**
 * Mật khẩu không nằm trong seed:
 * - ADMIN_PASSWORD : tài khoản quản trị hệ thống (admin@vingroup.example)
 * - SEED_PASSWORD  : mọi tài khoản mẫu còn lại
 * Thiếu biến nào thì dùng mật khẩu mặc định DEFAULT_PASSWORD ("test123").
 */
function seedPasswords() {
  const admin = process.env.ADMIN_PASSWORD;
  const others = process.env.SEED_PASSWORD;
  if (!admin) console.warn(`ADMIN_PASSWORD chưa được đặt — tài khoản quản trị dùng mật khẩu mặc định "${DEFAULT_PASSWORD}".`);
  if (!others) console.warn(`SEED_PASSWORD chưa được đặt — các tài khoản mẫu dùng mật khẩu mặc định "${DEFAULT_PASSWORD}".`);
  return { admin: admin || DEFAULT_PASSWORD, others: others || DEFAULT_PASSWORD };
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
    const raw = await redisGet();
    return raw ? (JSON.parse(raw) as DB) : null;
  }
  try {
    return JSON.parse(await fs.readFile(filePath(), "utf8")) as DB;
  } catch {
    return null;
  }
}

async function save(db: DB): Promise<void> {
  if (storageMode() === "redis") {
    await redisSet(JSON.stringify(db));
    return;
  }
  const raw = JSON.stringify(db, null, 2);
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
