"use client";

import { useState, type ReactNode } from "react";
import { PERMISSION_LABELS, STATUS_LABELS } from "@/lib/catalog";
import { api, errorMessage } from "./api";

const STATUS_COLORS: Record<string, string> = {
  PENDING: "amber",
  OPEN: "amber",
  DONE: "green",
  APPROVED: "green",
  REJECTED: "red",
  ACTIVE: "green",
  LOCKED: "red",
  BLOCKED: "red",
  WAITING: "",
};

export function StatusBadge({ status }: { status: string }) {
  return <span className={`badge ${STATUS_COLORS[status] ?? ""}`}>{STATUS_LABELS[status] ?? status}</span>;
}

const SDP_STATUS_COLORS: Record<string, string> = {
  Open: "amber",
  "In Progress": "blue",
  "On Hold": "",
  Resolved: "green",
  Closed: "green",
  Canceled: "red",
};
const SDP_PRIORITY_COLORS: Record<string, string> = { Critical: "red", High: "red", Medium: "amber", Normal: "", Low: "" };

/** Trạng thái / ưu tiên của ticket ServiceDesk Plus (giữ nguyên tên gốc của hệ thống helpdesk). */
export function TicketBadge({ value, kind = "status" }: { value?: string | null; kind?: "status" | "priority" }) {
  if (!value) return <span className="muted">—</span>;
  const color = (kind === "status" ? SDP_STATUS_COLORS : SDP_PRIORITY_COLORS)[value] ?? "";
  return <span className={`badge ${color}`}>{value}</span>;
}

export function Alert({ kind, children }: { kind: "error" | "success" | "info" | "warn"; children: ReactNode }) {
  if (!children) return null;
  return <div className={`alert ${kind}`}>{children}</div>;
}

/** Hiển thị link đặt mật khẩu trong chế độ demo (hệ thống không gửi email thật). */
export function DemoLink({ link }: { link?: string }) {
  if (!link) return null;
  return (
    <div className="alert warn demo-link">
      <strong>Chế độ demo</strong> — hệ thống không gửi email thật. Link trong email sẽ là:
      <br />
      <a href={link}>{link}</a>
    </div>
  );
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" style={wide ? { maxWidth: 780 } : undefined} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="row" style={{ marginBottom: 14 }}>
          <h2 style={{ margin: 0 }}>{title}</h2>
          <span className="spacer" />
          <button className="btn secondary small" onClick={onClose}>
            Đóng
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function NoAccess({ permission }: { permission: string }) {
  return (
    <div className="card">
      <h2>Bạn chưa được cấp quyền vào chức năng này</h2>
      <p className="muted">
        Tài khoản cần quyền <strong>{PERMISSION_LABELS[permission] ?? permission}</strong>. Việc phân quyền do IT Support thực hiện.
      </p>
      <RequestAccess permission={permission} />
    </div>
  );
}

/** Gửi yêu cầu cấp quyền vào hàng đợi của IT Support (danh tính lấy từ phiên đăng nhập). */
export function RequestAccess({ permission }: { permission?: string }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true);
    setError("");
    try {
      const r = await api<{ message: string }>("/api/support-requests", { body: { category: "PERMISSION", permission, message } });
      setResult(r.message);
      setOpen(false);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (result) return <Alert kind="success">{result}</Alert>;
  return (
    <>
      <Alert kind="error">{error}</Alert>
      {open ? (
        <div style={{ maxWidth: 520 }}>
          <div className="field">
            <label>Mô tả công việc cần làm</label>
            <textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="VD: Em mới vào phòng mua hàng, phụ trách ngành Pin & điện, cần xem và duyệt báo giá." />
            <div className="hint">IT Support sẽ xác nhận với quản lý trực tiếp của bạn trước khi cấp quyền.</div>
          </div>
          <div className="row">
            <button className="btn" disabled={busy} onClick={send}>
              {busy ? "Đang gửi…" : "Gửi yêu cầu"}
            </button>
            <button className="btn secondary" onClick={() => setOpen(false)}>
              Hủy
            </button>
          </div>
        </div>
      ) : (
        <button className="btn" onClick={() => setOpen(true)}>
          Gửi yêu cầu cấp quyền cho IT Support
        </button>
      )}
    </>
  );
}
