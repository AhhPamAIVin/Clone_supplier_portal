import { mutate } from "@/lib/db";
import { getTicket, updateTicket, type TicketPatch } from "@/lib/helpdesk";
import { audit, readJson, requirePermission, requireSession, run } from "@/lib/server";

type Ctx = { params: Promise<{ id: string }> };

/** Chi tiết một ticket (kèm mô tả, ghi chú, lịch sử sửa). Ticket ngoài group Supply Portal → 404. */
export async function GET(_req: Request, ctx: Ctx) {
  return run(async () => {
    const { id } = await ctx.params;
    const { user, db } = await requireSession();
    requirePermission(db, user, "admin.users");
    return { writeMode: "mock", ticket: await getTicket(db, id) };
  });
}

/**
 * Sửa ticket — GIẢ LẬP: lưu trong portal, KHÔNG gửi lên ServiceDesk Plus.
 * Body (chỉ gửi trường cần đổi): { subject?, status?, priority?, technicianId? (null = bỏ phân công), note? }
 * Danh mục hợp lệ: GET /api/tickets/meta
 */
export async function PATCH(req: Request, ctx: Ctx) {
  return run(async () => {
    const { id } = await ctx.params;
    const body = await readJson<TicketPatch>(req);
    const { user: actor } = await requireSession();
    return mutate(async (db) => {
      const me = db.users.find((u) => u.id === actor.id)!;
      requirePermission(db, me, "admin.users");
      const ticket = await updateTicket(db, id, body, me.name);
      audit(db, me.id, "ticket.update (mock)", `#${ticket.displayId}`, ticket.history?.at(-1)?.changes.join("; "));
      return { writeMode: "mock", message: "Đã lưu thay đổi vào bản giả lập (chưa ghi lên ServiceDesk Plus).", ticket };
    });
  });
}
