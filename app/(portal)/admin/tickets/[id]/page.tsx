"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, errorMessage } from "@/components/api";
import { useSession } from "@/components/session";
import { Alert, NoAccess, TicketBadge } from "@/components/ui";
import { formatDate } from "@/lib/catalog";
import type { HelpdeskMeta } from "@/lib/helpdesk";
import type { HelpdeskTicket } from "@/lib/types";

type Form = {
  subject: string;
  description: string;
  status: string;
  priority: string;
  urgency: string;
  impact: string;
  level: string;
  category: string;
  subcategory: string;
  mode: string;
  department: string;
  site: string;
  dueBy: string;
  technicianId: string;
  requesterName: string;
  requesterEmail: string;
};

/** ISO → giá trị cho <input type="datetime-local"> theo giờ máy người dùng. */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formOf(t: HelpdeskTicket): Form {
  return {
    subject: t.subject,
    description: t.description,
    status: t.status,
    priority: t.priority ?? "",
    urgency: t.urgency ?? "",
    impact: t.impact ?? "",
    level: t.level ?? "",
    category: t.category ?? "",
    subcategory: t.subcategory ?? "",
    mode: t.mode ?? "",
    department: t.department ?? "",
    site: t.site ?? "",
    dueBy: toLocalInput(t.dueBy),
    technicianId: t.technician?.id ?? "",
    requesterName: t.requester?.name ?? "",
    requesterEmail: t.requester?.email ?? "",
  };
}

/** Chi tiết một ticket: đọc dữ liệu, sửa thông tin (lưu vào bản giả lập), thêm ghi chú. */
export default function TicketDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useSession();
  const [ticket, setTicket] = useState<HelpdeskTicket | null>(null);
  const [meta, setMeta] = useState<HelpdeskMeta | null>(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!can("admin.users")) return;
    api<{ ticket: HelpdeskTicket }>(`/api/tickets/${encodeURIComponent(id)}`)
      .then((r) => setTicket(r.ticket))
      .catch((e) => setError(errorMessage(e)));
    api<HelpdeskMeta>("/api/tickets/meta").then(setMeta).catch(() => undefined);
  }, [id, can]);

  if (!can("admin.users")) return <NoAccess permission="admin.users" />;
  if (!ticket) return error ? <Alert kind="error">{error}</Alert> : <p className="muted">Đang tải…</p>;

  async function save(body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const r = await api<{ ticket: HelpdeskTicket; message: string }>(`/api/tickets/${encodeURIComponent(id)}`, { method: "PATCH", body });
      setTicket(r.ticket);
      setNotice(r.message);
      return true;
    } catch (e) {
      setError(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  function startEdit() {
    setForm(formOf(ticket!));
    setEditing(true);
    setNotice("");
    setError("");
  }

  async function saveForm(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    const before = formOf(ticket!);
    // Chỉ gửi trường đã đổi; chuỗi rỗng = xóa giá trị.
    const body: Record<string, unknown> = {};
    for (const key of Object.keys(form) as (keyof Form)[]) {
      if (form[key] === before[key]) continue;
      if (key === "dueBy") body.dueBy = form.dueBy ? new Date(form.dueBy).toISOString() : null;
      else if (key === "technicianId") body.technicianId = form.technicianId || null;
      else if (key === "description" || key === "subject" || key === "requesterName" || key === "requesterEmail") body[key] = form[key];
      else body[key] = form[key] || null;
    }
    if (!Object.keys(body).length) return setError("Không có thay đổi nào");
    if (await save(body)) setEditing(false);
  }

  async function addNote(e: React.FormEvent) {
    e.preventDefault();
    if (await save({ note })) setNote("");
  }

  const fields: [string, React.ReactNode][] = [
    ["Group", ticket.group?.name],
    ["Danh mục", [ticket.category, ticket.subcategory].filter(Boolean).join(" / ") || "—"],
    ["Người yêu cầu", ticket.requester ? `${ticket.requester.name}${ticket.requester.email ? ` <${ticket.requester.email}>` : ""}` : "—"],
    ["Kỹ thuật viên", ticket.technician?.name ?? "Chưa phân công"],
    ["Urgency", ticket.urgency],
    ["Impact", ticket.impact],
    ["Level", ticket.level],
    ["SLA", ticket.sla],
    ["Phòng ban", ticket.department],
    ["Site", ticket.site],
    ["Kênh tạo", ticket.mode],
    ["Tạo lúc", formatDate(ticket.createdAt ?? undefined)],
    ["Cập nhật", formatDate(ticket.updatedAt ?? undefined)],
    ["Hạn xử lý", formatDate(ticket.dueBy ?? undefined)],
    ["Giải quyết lúc", formatDate(ticket.resolvedAt ?? undefined)],
    ["Nguồn", ticket.source === "sdp" ? "ServiceDesk Plus" : "Giả lập (mock)"],
  ];

  const set = (key: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => (f ? { ...f, [key]: e.target.value } : f));

  /** Ô chọn theo danh mục; danh mục rỗng thì cho nhập tay. Luôn giữ được giá trị hiện tại kể cả khi không có trong danh mục. */
  const choice = (key: keyof Form, label: string, options: string[] = [], required = false) => {
    const value = form![key];
    const list = value && !options.includes(value) ? [value, ...options] : options;
    return (
      <div className="field">
        <label>{label}</label>
        {list.length ? (
          <select value={value} onChange={set(key)}>
            {!required && <option value="">—</option>}
            {list.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        ) : (
          <input value={value} onChange={set(key)} />
        )}
      </div>
    );
  };

  return (
    <>
      <div className="page-head">
        <div>
          <p>
            <Link href="/admin/tickets">← Yêu cầu hỗ trợ</Link>
          </p>
          <h1>
            #{ticket.displayId} · {ticket.subject}
          </h1>
          <div className="row">
            <TicketBadge value={ticket.status} />
            <TicketBadge value={ticket.priority} kind="priority" />
            {ticket.overdue && <span className="badge red">Quá hạn</span>}
            {ticket.edited && <span className="badge amber">Có thay đổi trong bản giả lập</span>}
          </div>
        </div>
        {!editing && (
          <button className="btn" onClick={startEdit}>
            Sửa thông tin
          </button>
        )}
      </div>

      <Alert kind="info">
        Mọi chỉnh sửa trên trang này được lưu ở bản giả lập (mock) của portal, chưa ghi lên ServiceDesk Plus.
        {meta?.lookupsFrom === "default" && " Danh mục trong form đang dùng giá trị mặc định (không đọc được danh mục từ ServiceDesk Plus)."}
      </Alert>
      <Alert kind="error">{error}</Alert>
      <Alert kind="success">{notice}</Alert>

      {editing && form && (
        <form className="card" onSubmit={saveForm}>
          <div className="row" style={{ marginBottom: 12 }}>
            <h2 style={{ margin: 0 }}>Sửa thông tin ticket</h2>
            <span className="spacer" />
            <button type="button" className="btn secondary" onClick={() => setEditing(false)}>
              Hủy
            </button>
            <button className="btn" disabled={busy}>
              {busy ? "Đang lưu…" : "Lưu (giả lập)"}
            </button>
          </div>

          <h3>Nội dung</h3>
          <div className="field">
            <label>Tiêu đề</label>
            <input value={form.subject} onChange={set("subject")} required maxLength={250} />
          </div>
          <div className="field">
            <label>Mô tả</label>
            <textarea value={form.description} onChange={set("description")} style={{ minHeight: 140 }} />
          </div>

          <h3>Phân loại</h3>
          <div className="grid grid-4" style={{ gap: 12 }}>
            {choice("status", "Trạng thái", meta?.statuses, true)}
            {choice("priority", "Ưu tiên", meta?.priorities)}
            {choice("urgency", "Urgency", meta?.urgencies)}
            {choice("impact", "Impact", meta?.impacts)}
            {choice("level", "Level", meta?.levels)}
            {choice("category", "Danh mục", meta?.categories)}
            <div className="field">
              <label>Danh mục con</label>
              <input value={form.subcategory} onChange={set("subcategory")} list="subcategories" />
              <datalist id="subcategories">
                {meta?.subcategories.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>
            {choice("mode", "Kênh tạo", meta?.modes)}
          </div>

          <h3>Phân công</h3>
          <div className="grid grid-4" style={{ gap: 12 }}>
            <div className="field">
              <label>Kỹ thuật viên</label>
              <select value={form.technicianId} onChange={set("technicianId")}>
                <option value="">— Chưa phân công —</option>
                {ticket.technician?.id && !meta?.technicians.some((t) => t.id === ticket.technician!.id) && (
                  <option value={ticket.technician.id}>{ticket.technician.name}</option>
                )}
                {meta?.technicians.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            {choice("department", "Phòng ban", meta?.departments)}
            {choice("site", "Site", meta?.sites)}
            <div className="field">
              <label>Hạn xử lý</label>
              <input type="datetime-local" value={form.dueBy} onChange={set("dueBy")} />
            </div>
          </div>

          <h3>Người yêu cầu</h3>
          <div className="grid grid-2" style={{ gap: 12 }}>
            <div className="field">
              <label>Họ tên</label>
              <input value={form.requesterName} onChange={set("requesterName")} required />
            </div>
            <div className="field">
              <label>Email</label>
              <input type="email" value={form.requesterEmail} onChange={set("requesterEmail")} />
            </div>
          </div>
          <p className="muted" style={{ marginBottom: 0 }}>
            Group không sửa được: ticket phải ở lại group Supply Portal.
          </p>
        </form>
      )}

      <div className="grid grid-2">
        <div>
          <div className="card">
            <h2>Mô tả</h2>
            <div style={{ whiteSpace: "pre-wrap" }}>{ticket.description || <span className="muted">(trống)</span>}</div>
          </div>

          <div className="card">
            <h2>Ghi chú ({ticket.notes?.length ?? 0})</h2>
            {ticket.notes?.length ? (
              <ul className="steps">
                {ticket.notes.map((n) => (
                  <li key={n.id} style={{ display: "block" }}>
                    <div className="row">
                      <strong>{n.author}</strong>
                      <span className="muted">{formatDate(n.at)}</span>
                      {n.source === "mock" && <span className="badge">mock</span>}
                    </div>
                    <div style={{ whiteSpace: "pre-wrap" }}>{n.text}</div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">Chưa có ghi chú.</p>
            )}
            <form onSubmit={addNote} style={{ marginTop: 10 }}>
              <div className="field">
                <label>Thêm ghi chú</label>
                <textarea value={note} onChange={(e) => setNote(e.target.value)} required />
              </div>
              <button className="btn secondary" disabled={busy}>
                Thêm ghi chú
              </button>
            </form>
          </div>
        </div>

        <div>
          <div className="card">
            <h2>Thông tin</h2>
            <dl className="kv">
              {fields.map(([k, v]) => (
                <div key={k} style={{ display: "contents" }}>
                  <dt>{k}</dt>
                  <dd>{v || "—"}</dd>
                </div>
              ))}
            </dl>
          </div>

          {ticket.history?.length ? (
            <div className="card">
              <h2>Lịch sử sửa (giả lập)</h2>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {[...ticket.history].reverse().map((h, i) => (
                  <li key={i} style={{ marginBottom: 6 }}>
                    <span className="muted">
                      {formatDate(h.at)} · {h.by}
                    </span>
                    <div>{h.changes.join("; ")}</div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
