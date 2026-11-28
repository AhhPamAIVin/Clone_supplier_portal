import { helpdeskConfig, helpdeskMeta } from "@/lib/helpdesk";
import { requirePermission, requireSession, run } from "@/lib/server";

/** Danh mục cho việc sửa ticket: trạng thái, mức ưu tiên, kỹ thuật viên (đọc từ ServiceDesk Plus khi ở chế độ sdp). */
export async function GET() {
  return run(async () => {
    const { user, db } = await requireSession();
    requirePermission(db, user, "admin.users");
    const meta = await helpdeskMeta();
    return { ...meta, group: helpdeskConfig().group, writeMode: "mock" };
  });
}
