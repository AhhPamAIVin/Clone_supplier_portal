import { NextResponse } from "next/server";
import { getSession } from "./auth";
import { newId } from "./password";
import type { DB, PublicUser, User } from "./types";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Bọc route handler: chuyển HttpError thành JSON { error } với status tương ứng. */
export async function run(fn: () => Promise<unknown>): Promise<NextResponse> {
  try {
    const result = await fn();
    return result instanceof NextResponse ? result : NextResponse.json(result ?? { ok: true });
  } catch (e) {
    if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error(e);
    return NextResponse.json({ error: "Lỗi máy chủ" }, { status: 500 });
  }
}

export async function readJson<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, "Body phải là JSON hợp lệ");
  }
}

export async function requireSession() {
  const session = await getSession();
  if (!session) throw new HttpError(401, "Chưa đăng nhập hoặc phiên đã hết hạn");
  return session;
}

export function permissionsOf(db: DB, user: User): string[] {
  const set = new Set<string>();
  for (const roleId of user.roles) {
    db.roles.find((r) => r.id === roleId)?.permissions.forEach((p) => set.add(p));
  }
  return [...set].sort();
}

export function can(db: DB, user: User, permission: string): boolean {
  return permissionsOf(db, user).includes(permission);
}

export function requirePermission(db: DB, user: User, permission: string): void {
  if (!can(db, user, permission)) {
    throw new HttpError(403, `Tài khoản chưa được cấp quyền "${permission}". Liên hệ IT Support để được gán role phù hợp.`);
  }
}

export function toPublic(user: User): PublicUser {
  const { passwordHash: _omit, ...rest } = user;
  return rest;
}

export function audit(db: DB, actorId: string | null, action: string, target: string, detail?: string): void {
  db.audit.unshift({ id: newId("log"), at: new Date().toISOString(), actorId, action, target, detail });
  db.audit = db.audit.slice(0, 500);
}

export function maskEmail(email: string): string {
  const [name, domain] = email.split("@");
  const visible = name.slice(0, Math.min(2, name.length));
  return `${visible}${"*".repeat(Math.max(3, name.length - visible.length))}@${domain}`;
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(email: unknown): string {
  if (typeof email !== "string" || !EMAIL_RE.test(email.trim())) throw new HttpError(400, "Email không hợp lệ");
  return email.trim().toLowerCase();
}
