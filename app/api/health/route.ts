import { NextResponse } from "next/server";
import { pingStorage, redisDriver, storageMode } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Kiểm tra app và kho lưu trữ. Khi dùng Redis, thực hiện PING thật để xác nhận kết nối.
 * Không trả về địa chỉ / thông tin đăng nhập Redis.
 */
export async function GET() {
  const storage = storageMode();
  try {
    const pingMs = await pingStorage();
    return NextResponse.json({ ok: true, storage, redis: redisDriver(), pingMs });
  } catch (e) {
    console.error("Health check: storage unreachable", e);
    return NextResponse.json({ ok: false, storage, redis: redisDriver(), error: "Không kết nối được Redis" }, { status: 503 });
  }
}
