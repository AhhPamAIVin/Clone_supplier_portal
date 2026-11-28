import { helpdeskConfig, listTickets } from "@/lib/helpdesk";
import { requirePermission, requireSession, run } from "@/lib/server";

const list = (v: string | null) =>
  v
    ?.split(",")
    .map((s) => s.trim())
    .filter(Boolean);

/**
 * Danh sách ticket helpdesk thuộc group Supply Portal (chỉ IT Support / API key).
 * Đọc từ ManageEngine ServiceDesk Plus (HELPDESK_SOURCE=sdp) hoặc dữ liệu giả lập (mock).
 * Lọc: ?status=Open,In Progress  ?priority=High  ?technician=<id>|none  ?q=  ?overdue=1  ?source=sdp|mock
 */
export async function GET(req: Request) {
  return run(async () => {
    const { user, db } = await requireSession();
    requirePermission(db, user, "admin.users");
    const p = new URL(req.url).searchParams;
    const source = p.get("source");
    const tickets = await listTickets(db, {
      status: list(p.get("status")),
      priority: list(p.get("priority")),
      technician: p.get("technician") || undefined,
      q: p.get("q")?.trim() || undefined,
      overdue: p.get("overdue") === "1",
      source: source === "sdp" || source === "mock" ? source : undefined,
    });
    const { source: readFrom, group } = helpdeskConfig();
    return { readFrom, writeMode: "mock", group, total: tickets.length, tickets };
  });
}
