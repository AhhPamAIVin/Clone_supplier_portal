import { mutate } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { audit, HttpError, readJson, run } from "@/lib/server";

export async function POST(req: Request) {
  return run(async () => {
    const { token, password } = await readJson<{ token?: string; password?: string }>(req);
    if (!token) throw new HttpError(400, "Thiếu token");
    if (!password || password.length < 8) throw new HttpError(400, "Mật khẩu phải có ít nhất 8 ký tự");

    return mutate((db) => {
      const t = db.resetTokens.find((x) => x.token === token);
      if (!t || Date.parse(t.expiresAt) < Date.now()) {
        throw new HttpError(400, "Link đã hết hạn hoặc không hợp lệ. Vui lòng yêu cầu link mới.");
      }
      const user = db.users.find((u) => u.id === t.userId);
      if (!user) throw new HttpError(400, "Tài khoản không tồn tại");
      user.passwordHash = hashPassword(password);
      db.resetTokens = db.resetTokens.filter((x) => x.userId !== user.id);
      audit(db, user.id, "auth.reset", user.email);
      return { ok: true, email: user.email };
    });
  });
}
