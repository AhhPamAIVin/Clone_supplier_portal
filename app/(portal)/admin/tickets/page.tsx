"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, errorMessage } from "@/components/api";
import { useSession } from "@/components/session";
import { Alert, DemoLink, NoAccess, StatusBadge } from "@/components/ui";
import { ACCOUNT_TYPE_LABELS, formatDate, PERMISSION_LABELS, TICKET_CATEGORY_LABELS } from "@/lib/catalog";
import type { ApproverIssue } from "@/components/types";
import type { SupportTicket } from "@/lib/types";

type Account = {
  id: string;
  email: string;
  name: string;
  title?: string;
  accountType: string;
  companyCode?: string;
  vendorCode?: string;
  roles: string[];
  status: string;
  lockUntil?: string;
};

type Ticket = SupportTicket & {
  resolvedByName?: string;
  lookup: {
    vendor: { code: string; name: string; mst: string; status: string; contactEmail: string } | null;
    mstMismatch: boolean;
    vendorAdmin: Account | null;
    account: Account | null;
    target: Account | null;
    manager: { name: string; title?: string; email: string } | null;
    suggestedRoles: { id: string; name: string }[];
    approval: {
      id: string;
      code: string;
      title: string;
      status: string;
      company: string;
      type: string;
      vendorCategory?: string;
      creator: string;
      steps: { level: number; label: string; approver: string; status: string }[];
    } | null;
    approverIssues: ApproverIssue[];
    hints: string[];
  };
};

const STATUSES = [
  { id: "OPEN", label: "Chờ xử lý" },
  { id: "DONE", label: "Đã xử lý" },
  { id: "REJECTED", label: "Từ chối" },
];

export default function TicketsPage() {
  const { can, companyLabel } = useSession();
  const [status, setStatus] = useState("OPEN");
  const [category, setCategory] = useState("");
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [demoLink, setDemoLink] = useState<string>();
  const [busy, setBusy] = useState("");

  const load = useCallback(() => {
    const p = new URLSearchParams({ status });
    if (category) p.set("category", category);
    api<{ tickets: Ticket[] }>(`/api/support-requests?${p}`)
      .then((r) => setTickets(r.tickets))
      .catch((e) => setError(errorMessage(e)));
  }, [status, category]);

  useEffect(() => {
    if (can("admin.users")) load();
  }, [load, can]);

  if (!can("admin.users")) return <NoAccess permission="admin.users" />;

  /** Thực hiện một thao tác rồi (tuỳ chọn) đóng yêu cầu với kết quả xử lý. */
  async function act(t: Ticket, key: string, action: () => Promise<{ message?: string; demoResetLink?: string } | void>, resolution?: string) {
    setBusy(t.id + key);
    setError("");
    setNotice("");
    setDemoLink(undefined);
    try {
      const r = await action();
      if (resolution) await api(`/api/support-requests/${t.id}`, { method: "PATCH", body: { status: "DONE", resolution } });
      setNotice(`${t.code}: ${r?.message ?? resolution ?? "Đã cập nhật"}`);
      setDemoLink(r?.demoResetLink);
      load();
    } catch (e) {
      setError(`${t.code}: ${errorMessage(e)}`);
    } finally {
      setBusy("");
    }
  }

  function close(t: Ticket, next: "DONE" | "REJECTED") {
    const resolution = prompt(next === "DONE" ? "Kết quả xử lý:" : "Lý do từ chối:");
    if (!resolution) return;
    act(t, next, () => api(`/api/support-requests/${t.id}`, { method: "PATCH", body: { status: next, resolution } }).then(() => ({ message: resolution })));
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Yêu cầu hỗ trợ tài khoản</h1>
          <p>
            Hàng đợi duy nhất cho cấp tài khoản, reset mật khẩu và phân quyền. Hệ thống tự tra cứu vendor SAP, tài khoản, role phù hợp và người cần xác
            nhận; IT Support kiểm tra gợi ý rồi xử lý.
          </p>
        </div>
      </div>

      <div className="tabs">
        {STATUSES.map((s) => (
          <button key={s.id} className={status === s.id ? "active" : ""} onClick={() => setStatus(s.id)}>
            {s.label}
          </button>
        ))}
      </div>
      <div className="filters">
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">Mọi loại yêu cầu</option>
          {Object.entries(TICKET_CATEGORY_LABELS).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        {tickets && (
          <span className="muted" style={{ alignSelf: "center" }}>
            {tickets.length} yêu cầu
          </span>
        )}
      </div>

      <Alert kind="error">{error}</Alert>
      <Alert kind="success">{notice}</Alert>
      <DemoLink link={demoLink} />

      {tickets === null && <p className="muted">Đang tải…</p>}
      {tickets?.length === 0 && <p className="muted">Không có yêu cầu nào.</p>}

      {tickets?.map((t) => {
        const { lookup: l } = t;
        const target = l.target;
        const canReset = t.category === "FORGOT_PASSWORD" && target && target.status === "ACTIVE" && !l.mstMismatch && l.vendor?.status !== "BLOCKED";
        const canProvision = t.category === "NO_ACCOUNT" && l.vendor && l.vendor.status === "ACTIVE" && !l.vendorAdmin && !l.mstMismatch;
        const isBusy = busy.startsWith(t.id);
        return (
          <div key={t.id} className="card">
            <div className="row" style={{ marginBottom: 10 }}>
              <strong>{t.code}</strong>
              <span className="badge blue">{TICKET_CATEGORY_LABELS[t.category]}</span>
              <StatusBadge status={t.status} />
              <span className="muted">{formatDate(t.createdAt)}</span>
            </div>

            <div className="grid grid-2">
              <div>
                <h3>Người gửi</h3>
                <dl className="kv">
                  <dt>Họ tên</dt>
                  <dd>{t.contactName ?? "—"}</dd>
                  <dt>Email</dt>
                  <dd>{t.contactEmail}</dd>
                  {t.phone && (
                    <>
                      <dt>Điện thoại</dt>
                      <dd>{t.phone}</dd>
                    </>
                  )}
                  {(t.mst || t.vendorCode) && (
                    <>
                      <dt>MST / mã vendor</dt>
                      <dd>
                        {t.mst ?? "—"} / {t.vendorCode ?? "—"}
                      </dd>
                    </>
                  )}
                  {t.permission && (
                    <>
                      <dt>Quyền cần cấp</dt>
                      <dd>{PERMISSION_LABELS[t.permission] ?? t.permission}</dd>
                    </>
                  )}
                  <dt>Nội dung</dt>
                  <dd>{t.message || "—"}</dd>
                  <dt>Danh tính</dt>
                  <dd>
                    {t.requesterId ? (
                      <span className="badge green">Đã đăng nhập — tin cậy</span>
                    ) : (
                      <span className="badge amber">Tự khai — chưa xác minh</span>
                    )}
                  </dd>
                </dl>
              </div>

              <div>
                <h3>Tra cứu tự động</h3>
                <dl className="kv">
                  {l.approval && (
                    <>
                      <dt>Yêu cầu duyệt</dt>
                      <dd>
                        <Link href={`/approvals/${l.approval.id}`}>{l.approval.code}</Link> · {l.approval.title} <StatusBadge status={l.approval.status} />
                        <div className="muted" style={{ fontSize: 12 }}>
                          {l.approval.company} · {l.approval.type} · ngành hàng NCC: {l.approval.vendorCategory ?? "—"}
                        </div>
                        <ol style={{ margin: "4px 0 0", paddingLeft: 18, fontSize: 13 }}>
                          {l.approval.steps.map((s) => (
                            <li key={s.level}>
                              {s.label}: {s.approver} <StatusBadge status={s.status} />
                            </li>
                          ))}
                        </ol>
                      </dd>
                    </>
                  )}
                  {l.vendor && (
                    <>
                      <dt>Vendor SAP</dt>
                      <dd>
                        {l.vendor.name} ({l.vendor.code}) <StatusBadge status={l.vendor.status} />
                        <div className="muted" style={{ fontSize: 12 }}>
                          MST {l.vendor.mst} · email SAP {l.vendor.contactEmail}
                        </div>
                      </dd>
                    </>
                  )}
                  <dt>Tài khoản</dt>
                  <dd>
                    {target ? (
                      <>
                        {target.name} — {target.email} <StatusBadge status={target.status} />
                        <div className="muted" style={{ fontSize: 12 }}>
                          {ACCOUNT_TYPE_LABELS[target.accountType]} · {target.companyCode ? companyLabel(target.companyCode) : target.vendorCode} · role:{" "}
                          {target.roles.join(", ") || "chưa có"}
                        </div>
                      </>
                    ) : (
                      <span className="muted">Không tìm thấy</span>
                    )}
                  </dd>
                  {l.manager && (
                    <>
                      <dt>Người xác nhận</dt>
                      <dd>
                        {l.manager.name} — {l.manager.title}
                      </dd>
                    </>
                  )}
                </dl>
                {l.hints.length > 0 && (
                  <div className="alert info" style={{ marginTop: 10, marginBottom: 0 }}>
                    <ul style={{ margin: 0, paddingLeft: 18 }}>
                      {l.hints.map((h) => (
                        <li key={h}>{h}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>

            {t.status === "OPEN" ? (
              <div className="row" style={{ marginTop: 14 }}>
                {canReset && (
                  <button
                    className="btn"
                    disabled={isBusy}
                    onClick={() =>
                      act(t, "reset", () => api(`/api/users/${target!.id}/reset-password`, { method: "POST" }), `Đã gửi link đặt lại mật khẩu tới ${target!.email}`)
                    }
                  >
                    Gửi link đặt lại mật khẩu tới {target!.email}
                  </button>
                )}
                {target && target.status === "LOCKED" && (
                  <button
                    className="btn secondary"
                    disabled={isBusy}
                    onClick={() => act(t, "unlock", () => api(`/api/users/${target.id}`, { method: "PATCH", body: { status: "ACTIVE" } }).then(() => ({ message: `Đã mở khóa ${target.email}` })))}
                  >
                    Mở khóa tài khoản
                  </button>
                )}
                {canProvision && (
                  <button
                    className="btn"
                    disabled={isBusy}
                    onClick={() =>
                      act(t, "provision", () => api(`/api/vendors/${l.vendor!.code}/provision`, { method: "POST", body: {} }), `Đã cấp tài khoản admin NCC (email theo SAP: ${l.vendor!.contactEmail})`)
                    }
                  >
                    Cấp tài khoản admin từ SAP
                  </button>
                )}
                {t.category === "APPROVAL" &&
                  l.approval &&
                  l.approverIssues.flatMap((i) =>
                    i.suggestions.map((sug) => (
                      <button
                        key={i.level + sug.id}
                        className="btn"
                        disabled={isBusy}
                        onClick={() =>
                          act(
                            t,
                            "appr" + i.level + sug.id,
                            () =>
                              api(`/api/approvals/${l.approval!.id}/approver`, {
                                method: "PATCH",
                                body: { level: i.level, approverId: sug.id, reason: `Theo yêu cầu hỗ trợ ${t.code}` },
                              }).then(() => ({ message: `Đã đổi người duyệt cấp ${i.level} của ${l.approval!.code} sang ${sug.name}` })),
                            `Đã đổi người duyệt cấp ${i.level} của ${l.approval!.code} sang ${sug.name}`,
                          )
                        }
                      >
                        Đổi cấp {i.level} sang {sug.name}
                      </button>
                    )),
                  )}
                {t.category === "PERMISSION" &&
                  l.account &&
                  l.suggestedRoles.map((r) => (
                    <button
                      key={r.id}
                      className="btn"
                      disabled={isBusy}
                      onClick={() =>
                        act(
                          t,
                          r.id,
                          () => api(`/api/users/${l.account!.id}`, { method: "PATCH", body: { roles: [...l.account!.roles, r.id] } }).then(() => ({ message: `Đã gán role ${r.name}` })),
                          `Đã gán role ${r.name} (${r.id}) cho ${l.account!.email}`,
                        )
                      }
                    >
                      Gán role {r.name}
                    </button>
                  ))}
                {target && (
                  <Link className="btn secondary" href={`/admin/users?q=${encodeURIComponent(target.email)}`}>
                    Mở tài khoản
                  </Link>
                )}
                <span className="spacer" />
                <button className="btn secondary" disabled={isBusy} onClick={() => close(t, "DONE")}>
                  Đánh dấu đã xử lý
                </button>
                <button className="btn secondary" disabled={isBusy} onClick={() => close(t, "REJECTED")}>
                  Từ chối
                </button>
              </div>
            ) : (
              <p className="muted" style={{ marginTop: 12, marginBottom: 0 }}>
                {t.status === "DONE" ? "Đã xử lý" : "Từ chối"} bởi {t.resolvedByName ?? "—"} lúc {formatDate(t.resolvedAt)}: {t.resolution}
              </p>
            )}
          </div>
        );
      })}
    </>
  );
}
