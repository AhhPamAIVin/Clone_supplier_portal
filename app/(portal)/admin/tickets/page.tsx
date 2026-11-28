"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, errorMessage } from "@/components/api";
import { useSession } from "@/components/session";
import { Alert, NoAccess, TicketBadge } from "@/components/ui";
import { formatDate } from "@/lib/catalog";
import type { HelpdeskTicket, SdpRef } from "@/lib/types";

type Meta = { source: "sdp" | "mock"; statuses: string[]; priorities: string[]; technicians: SdpRef[]; group: SdpRef };

const OPEN_STATUSES = "Open,In Progress,On Hold";

/** Danh sách ticket helpdesk của group Supply Portal — chỉ hiển thị, không tra cứu / xử lý tự động. */
export default function TicketsPage() {
  const { can } = useSession();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [tickets, setTickets] = useState<HelpdeskTicket[] | null>(null);
  const [status, setStatus] = useState(OPEN_STATUSES);
  const [priority, setPriority] = useState("");
  const [technician, setTechnician] = useState("");
  const [overdue, setOverdue] = useState(false);
  const [q, setQ] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (can("admin.users")) api<Meta>("/api/tickets/meta").then(setMeta).catch((e) => setError(errorMessage(e)));
  }, [can]);

  const load = useCallback(() => {
    setTickets(null);
    setError("");
    const p = new URLSearchParams();
    if (status) p.set("status", status);
    if (priority) p.set("priority", priority);
    if (technician) p.set("technician", technician);
    if (overdue) p.set("overdue", "1");
    if (q) p.set("q", q);
    api<{ tickets: HelpdeskTicket[] }>(`/api/tickets?${p}`)
      .then((r) => setTickets(r.tickets))
      .catch((e) => {
        setError(errorMessage(e));
        setTickets([]);
      });
  }, [status, priority, technician, overdue, q]);

  useEffect(() => {
    if (can("admin.users")) load();
  }, [load, can]);

  if (!can("admin.users")) return <NoAccess permission="admin.users" />;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Yêu cầu hỗ trợ</h1>
          <p>
            Ticket thuộc group <strong>{meta?.group.name ?? "Supply Portal"}</strong> trên ManageEngine ServiceDesk Plus.{" "}
            {meta?.source === "mock" ? "Đang dùng dữ liệu giả lập." : "Dữ liệu đọc trực tiếp từ ServiceDesk Plus."} Chỉnh sửa được lưu ở bản giả lập,
            chưa ghi lên hệ thống helpdesk.
          </p>
        </div>
        <button className="btn secondary" onClick={load}>
          Tải lại
        </button>
      </div>

      <div className="filters">
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value={OPEN_STATUSES}>Chưa đóng</option>
          <option value="">Mọi trạng thái</option>
          {meta?.statuses.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select value={priority} onChange={(e) => setPriority(e.target.value)}>
          <option value="">Mọi mức ưu tiên</option>
          {meta?.priorities.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <select value={technician} onChange={(e) => setTechnician(e.target.value)}>
          <option value="">Mọi kỹ thuật viên</option>
          <option value="none">Chưa phân công</option>
          {meta?.technicians.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <label className="row" style={{ fontWeight: 400, margin: 0 }}>
          <input type="checkbox" checked={overdue} onChange={(e) => setOverdue(e.target.checked)} style={{ width: "auto" }} />
          Quá hạn
        </label>
        <input placeholder="Tìm số ticket, tiêu đề, người yêu cầu…" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 260 }} />
        <span className="spacer" />
        {tickets && (
          <span className="muted" style={{ alignSelf: "center" }}>
            {tickets.length} ticket
          </span>
        )}
      </div>

      <Alert kind="error">{error}</Alert>

      <div className="card table-wrap" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Tiêu đề</th>
              <th>Người yêu cầu</th>
              <th>Trạng thái</th>
              <th>Ưu tiên</th>
              <th>Kỹ thuật viên</th>
              <th>Tạo lúc</th>
              <th>Hạn xử lý</th>
            </tr>
          </thead>
          <tbody>
            {tickets === null && (
              <tr>
                <td colSpan={8} className="muted">
                  Đang tải…
                </td>
              </tr>
            )}
            {tickets?.length === 0 && !error && (
              <tr>
                <td colSpan={8} className="muted">
                  Không có ticket nào.
                </td>
              </tr>
            )}
            {tickets?.map((t) => (
              <tr key={t.id}>
                <td style={{ whiteSpace: "nowrap" }}>
                  <Link href={`/admin/tickets/${encodeURIComponent(t.id)}`}>#{t.displayId}</Link>
                </td>
                <td>
                  <Link href={`/admin/tickets/${encodeURIComponent(t.id)}`} style={{ color: "inherit" }}>
                    {t.subject}
                  </Link>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {[t.category, t.subcategory].filter(Boolean).join(" / ")}
                    {t.source === "mock" && <span className="badge" style={{ marginLeft: 6 }}>tạo từ portal (mock)</span>}
                    {t.edited && <span className="badge amber" style={{ marginLeft: 6 }}>đã sửa (mock)</span>}
                  </div>
                </td>
                <td>
                  {t.requester?.name ?? "—"}
                  {t.requester?.email && (
                    <div className="muted" style={{ fontSize: 12 }}>
                      {t.requester.email}
                    </div>
                  )}
                </td>
                <td>
                  <TicketBadge value={t.status} />
                </td>
                <td>
                  <TicketBadge value={t.priority} kind="priority" />
                </td>
                <td>{t.technician?.name ?? <span className="muted">Chưa phân công</span>}</td>
                <td style={{ whiteSpace: "nowrap" }}>{formatDate(t.createdAt ?? undefined)}</td>
                <td style={{ whiteSpace: "nowrap" }}>
                  {formatDate(t.dueBy ?? undefined)}
                  {t.overdue && (
                    <div>
                      <span className="badge red">Quá hạn</span>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
