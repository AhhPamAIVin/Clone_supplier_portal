"use client";

import { STATUS_LABELS } from "@/lib/catalog";
import type { ReactNode } from "react";

const STATUS_COLORS: Record<string, string> = {
  PENDING: "amber",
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
        Tài khoản cần quyền <code>{permission}</code>. Vui lòng liên hệ IT Support (hoặc admin NCC nếu bạn là nhân viên NCC) để được gán
        role phù hợp.
      </p>
    </div>
  );
}
