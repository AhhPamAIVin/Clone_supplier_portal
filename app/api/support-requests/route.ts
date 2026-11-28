import { getSession } from "@/lib/auth";
import { PERMISSION_LABELS, TICKET_CATEGORY_LABELS } from "@/lib/catalog";
import { mutate } from "@/lib/db";
import { newId } from "@/lib/password";
import { audit, EMAIL_RE, HttpError, readJson, requirePermission, requireSession, run } from "@/lib/server";
import { canViewApproval } from "@/lib/rules";
import { ticketLookup } from "@/lib/tickets";
import type { SupportTicket, TicketCategory } from "@/lib/types";

const MAX_OPEN_PER_CONTACT = 3;
const clip = (s: unknown, n: number) => (typeof s === "string" ? s.trim().slice(0, n) : undefined) || undefined;

/**
 * Gửi yêu cầu hỗ trợ tài khoản cho IT Support. Người dùng KHÔNG tự cấp tài khoản / reset / phân quyền.
 *
 * - Chưa đăng nhập: FORGOT_PASSWORD | NO_ACCOUNT | OTHER — { contactEmail, contactName?, phone?, mst?, vendorCode?, message? }
 * - Đã đăng nhập:   PERMISSION | APPROVAL | OTHER — { permission?, approvalId?, message? } (danh tính lấy từ phiên đăng nhập)
 *
 * Response không tiết lộ bất kỳ thông tin tài khoản nào; IT tra cứu và trả kết quả về email đã đăng ký.
 */
export async function POST(req: Request) {
  return run(async () => {
    const body = await readJson<Record<string, unknown>>(req);
    const session = await getSession();
    const category = body.category as TicketCategory;
    if (!TICKET_CATEGORY_LABELS[category]) throw new HttpError(400, "Loại yêu cầu không hợp lệ");

    let ticket: Omit<SupportTicket, "id" | "code">;
    if (session) {
      if (category !== "PERMISSION" && category !== "APPROVAL" && category !== "OTHER") {
        throw new HttpError(400, "Đã đăng nhập: chỉ gửi được yêu cầu cấp quyền, luồng duyệt hoặc yêu cầu khác");
      }
      const permission = clip(body.permission, 50);
      if (permission && !PERMISSION_LABELS[permission]) throw new HttpError(400, "Quyền không hợp lệ");
      let approvalId: string | undefined;
      if (category === "APPROVAL") {
        const a = session.db.approvals.find((x) => x.id === body.approvalId);
        if (!a || !canViewApproval(session.db, session.user, a)) throw new HttpError(404, "Không tìm thấy yêu cầu phê duyệt");
        if (a.status !== "PENDING") throw new HttpError(400, "Yêu cầu đã kết thúc, không đổi người duyệt được nữa");
        approvalId = a.id;
      }
      ticket = {
        createdAt: new Date().toISOString(),
        category,
        requesterId: session.user.id,
        contactEmail: session.user.email,
        contactName: session.user.name,
        permission,
        approvalId,
        message: clip(body.message, 1000),
        status: "OPEN",
      };
    } else {
      if (category === "PERMISSION" || category === "APPROVAL") throw new HttpError(401, "Đăng nhập để gửi yêu cầu này");
      const contactEmail = clip(body.contactEmail, 120)?.toLowerCase();
      if (!contactEmail || !EMAIL_RE.test(contactEmail)) throw new HttpError(400, "Nhập email liên hệ hợp lệ");
      const mst = clip(body.mst, 20);
      const vendorCode = clip(body.vendorCode, 20)?.toUpperCase();
      if (mst && !/^\d{10}(-\d{3})?$/.test(mst)) throw new HttpError(400, "MST gồm 10 chữ số (chi nhánh: 10 số + '-' + 3 số)");
      if (category === "NO_ACCOUNT" && (!mst || !vendorCode)) throw new HttpError(400, "Nhà cung cấp chưa có tài khoản: nhập MST và mã vendor");
      ticket = {
        createdAt: new Date().toISOString(),
        category,
        contactEmail,
        contactName: clip(body.contactName, 100),
        phone: clip(body.phone, 30),
        mst,
        vendorCode,
        message: clip(body.message, 1000),
        status: "OPEN",
      };
    }

    return mutate((db) => {
      db.tickets ??= [];
      const open = db.tickets.filter((t) => t.status === "OPEN" && t.contactEmail === ticket.contactEmail).length;
      if (open >= MAX_OPEN_PER_CONTACT) {
        throw new HttpError(429, "Bạn đã có yêu cầu đang chờ IT Support xử lý. Vui lòng chờ phản hồi trước khi gửi thêm.");
      }
      db.counters.ticket = (db.counters.ticket ?? 0) + 1;
      const created: SupportTicket = { id: newId("t"), code: `HT-${String(db.counters.ticket).padStart(4, "0")}`, ...ticket };
      db.tickets.unshift(created);
      db.tickets = db.tickets.slice(0, 1000);
      audit(db, created.requesterId ?? null, "support.create", created.code, `${TICKET_CATEGORY_LABELS[category]} — ${created.contactEmail}`);
      return {
        code: created.code,
        message: `Đã gửi yêu cầu ${created.code} tới IT Support. Kết quả sẽ được gửi về email đã đăng ký trên hệ thống.`,
      };
    });
  });
}

/** Hàng đợi yêu cầu (chỉ IT Support). ?status=OPEN|DONE|REJECTED  ?category=… — kèm kết quả tra cứu tự động. */
export async function GET(req: Request) {
  return run(async () => {
    const { user, db } = await requireSession();
    requirePermission(db, user, "admin.users");
    const p = new URL(req.url).searchParams;
    const status = p.get("status");
    const category = p.get("category");
    const name = (id?: string) => (id ? db.users.find((u) => u.id === id)?.name : undefined);
    const tickets = (db.tickets ?? [])
      .filter((t) => !status || t.status === status)
      .filter((t) => !category || t.category === category)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((t) => ({ ...t, resolvedByName: name(t.resolvedBy), lookup: ticketLookup(db, t) }));
    return { tickets, openCount: (db.tickets ?? []).filter((t) => t.status === "OPEN").length };
  });
}
