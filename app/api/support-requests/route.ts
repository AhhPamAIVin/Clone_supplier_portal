import { getSession } from "@/lib/auth";
import { PERMISSION_LABELS, TICKET_CATEGORY_LABELS } from "@/lib/catalog";
import { mutate } from "@/lib/db";
import { createTicket } from "@/lib/helpdesk";
import { canViewApproval } from "@/lib/rules";
import { audit, EMAIL_RE, HttpError, readJson, run } from "@/lib/server";
import type { TicketCategory } from "@/lib/types";

const MAX_OPEN_PER_CONTACT = 3;
const clip = (s: unknown, n: number) => (typeof s === "string" ? s.trim().slice(0, n) : undefined) || undefined;

const SUBCATEGORY: Record<TicketCategory, string> = {
  FORGOT_PASSWORD: "Tài khoản",
  NO_ACCOUNT: "Tài khoản",
  PERMISSION: "Phân quyền",
  APPROVAL: "Luồng duyệt",
  OTHER: "Khác",
};

/**
 * Gửi yêu cầu hỗ trợ từ các form trong portal → tạo ticket trên helpdesk, group Supply Portal.
 * GIẢ LẬP: ticket được tạo trong bản mock của portal, không gửi POST lên ServiceDesk Plus.
 *
 * - Chưa đăng nhập: FORGOT_PASSWORD | NO_ACCOUNT | OTHER — { contactEmail, contactName?, phone?, mst?, vendorCode?, message? }
 * - Đã đăng nhập:   PERMISSION | APPROVAL | OTHER — { permission?, approvalId?, message? } (danh tính lấy từ phiên đăng nhập)
 *
 * Response chỉ có mã ticket, không tiết lộ thông tin tài khoản.
 */
export async function POST(req: Request) {
  return run(async () => {
    const body = await readJson<Record<string, unknown>>(req);
    const session = await getSession();
    const category = body.category as TicketCategory;
    if (!TICKET_CATEGORY_LABELS[category]) throw new HttpError(400, "Loại yêu cầu không hợp lệ");

    const lines: string[] = [];
    let requester: { name: string; email: string };
    let subject: string;

    if (session) {
      if (category !== "PERMISSION" && category !== "APPROVAL" && category !== "OTHER") {
        throw new HttpError(400, "Đã đăng nhập: chỉ gửi được yêu cầu cấp quyền, luồng duyệt hoặc yêu cầu khác");
      }
      const u = session.user;
      requester = { name: u.name, email: u.email };
      lines.push(`Người gửi (đã đăng nhập portal): ${u.name} <${u.email}>`);
      if (u.companyCode) lines.push(`Công ty: ${u.companyCode}`);
      if (u.vendorCode) lines.push(`Mã vendor: ${u.vendorCode}`);
      lines.push(`Role hiện có: ${u.roles.join(", ") || "(chưa có)"}`);

      if (category === "PERMISSION") {
        const permission = clip(body.permission, 50);
        if (permission && !PERMISSION_LABELS[permission]) throw new HttpError(400, "Quyền không hợp lệ");
        subject = `Xin cấp quyền${permission ? ` "${PERMISSION_LABELS[permission]}"` : ""} — ${u.email}`;
        if (permission) lines.push(`Quyền cần cấp: ${PERMISSION_LABELS[permission]} (${permission})`);
      } else if (category === "APPROVAL") {
        const a = session.db.approvals.find((x) => x.id === body.approvalId);
        if (!a || !canViewApproval(session.db, u, a)) throw new HttpError(404, "Không tìm thấy yêu cầu phê duyệt");
        if (a.status !== "PENDING") throw new HttpError(400, "Yêu cầu đã kết thúc, không đổi người duyệt được nữa");
        subject = `Đổi người duyệt cho ${a.code}`;
        lines.push(`Yêu cầu phê duyệt: ${a.code} — ${a.title}`);
      } else {
        subject = `Yêu cầu hỗ trợ — ${u.email}`;
      }
    } else {
      if (category === "PERMISSION" || category === "APPROVAL") throw new HttpError(401, "Đăng nhập để gửi yêu cầu này");
      const email = clip(body.contactEmail, 120)?.toLowerCase();
      if (!email || !EMAIL_RE.test(email)) throw new HttpError(400, "Nhập email liên hệ hợp lệ");
      const mst = clip(body.mst, 20);
      const vendorCode = clip(body.vendorCode, 20)?.toUpperCase();
      if (mst && !/^\d{10}(-\d{3})?$/.test(mst)) throw new HttpError(400, "MST gồm 10 chữ số (chi nhánh: 10 số + '-' + 3 số)");
      if (category === "NO_ACCOUNT" && (!mst || !vendorCode)) throw new HttpError(400, "Nhà cung cấp chưa có tài khoản: nhập MST và mã vendor");
      const name = clip(body.contactName, 100) ?? email;
      requester = { name, email };
      subject = `${TICKET_CATEGORY_LABELS[category]} — ${name}`;
      lines.push(`Người gửi (TỰ KHAI, chưa xác minh): ${name} <${email}>`);
      const phone = clip(body.phone, 30);
      if (phone) lines.push(`Điện thoại: ${phone}`);
      if (mst || vendorCode) lines.push(`MST: ${mst ?? "—"} / Mã vendor: ${vendorCode ?? "—"}`);
    }

    const message = clip(body.message, 2000);
    if (message) lines.push("", message);

    return mutate((db) => {
      const open = (db.helpdesk?.created ?? []).filter(
        (t) => t.requester?.email_id === requester.email && (db.helpdesk.overrides[t.id]?.status ?? t.status?.name) === "Open",
      ).length;
      if (open >= MAX_OPEN_PER_CONTACT) {
        throw new HttpError(429, "Bạn đã có yêu cầu đang chờ IT Support xử lý. Vui lòng chờ phản hồi trước khi gửi thêm.");
      }
      const ticket = createTicket(db, {
        subject,
        description: lines.join("\n"),
        requester,
        subcategory: SUBCATEGORY[category],
        priority: category === "FORGOT_PASSWORD" || category === "APPROVAL" ? "High" : "Medium",
      });
      audit(db, session?.user.id ?? null, "ticket.create (mock)", `#${ticket.display_id}`, `${TICKET_CATEGORY_LABELS[category]} — ${requester.email}`);
      return {
        code: ticket.display_id,
        message: `Đã gửi yêu cầu #${ticket.display_id} tới IT Support. Kết quả sẽ được gửi về email đã đăng ký trên hệ thống.`,
      };
    });
  });
}
