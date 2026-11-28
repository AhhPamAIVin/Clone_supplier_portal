"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, errorMessage } from "@/components/api";
import { useSession } from "@/components/session";
import { approverLabel, type ApprovalView, type WorkflowView } from "@/components/types";
import { Alert, Modal, StatusBadge } from "@/components/ui";
import { formatDate, formatVnd } from "@/lib/catalog";

export default function ApprovalDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useSession();
  const [a, setA] = useState<ApprovalView | null>(null);
  const [canChange, setCanChange] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [changingLevel, setChangingLevel] = useState<number | null>(null);

  const load = useCallback(() => {
    api<{ approval: ApprovalView; canChangeApprover: boolean }>(`/api/approvals/${id}`)
      .then((r) => {
        setA(r.approval);
        setCanChange(r.canChangeApprover);
      })
      .catch((e) => setError(errorMessage(e)));
  }, [id]);
  useEffect(load, [load]);

  async function decide(decision: "APPROVE" | "REJECT") {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const r = await api<{ approval: ApprovalView }>(`/api/approvals/${id}/decision`, { body: { decision, comment } });
      setA(r.approval);
      setComment("");
      setNotice(decision === "APPROVE" ? "Đã duyệt." : "Đã từ chối.");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (!a) {
    return error ? <Alert kind="error">{error}</Alert> : <p className="muted">Đang tải…</p>;
  }

  const isMyTurn = a.nextApprover?.id === user.id;

  return (
    <>
      <div className="page-head">
        <div>
          <p>
            <Link href="/approvals">← Phê duyệt</Link>
          </p>
          <h1>
            {a.code} · {a.title}
          </h1>
          <p>
            {a.companyName} · {a.typeName} · tạo bởi {a.creator.name} lúc {formatDate(a.createdAt)}
          </p>
        </div>
        <StatusBadge status={a.status} />
      </div>

      <Alert kind="error">{error}</Alert>
      <Alert kind="success">{notice}</Alert>

      <div className="grid grid-2">
        <div>
          <div className="card">
            <h2>Thông tin</h2>
            <dl className="kv">
              <dt>Công ty</dt>
              <dd>{a.companyName}</dd>
              <dt>Loại</dt>
              <dd>{a.typeName}</dd>
              <dt>Số tham chiếu</dt>
              <dd>{a.reference || "—"}</dd>
              <dt>Giá trị</dt>
              <dd>{a.amount ? formatVnd(a.amount) : "—"}</dd>
              <dt>Nhà cung cấp</dt>
              <dd>
                {a.vendorName ? `${a.vendorName} (${a.vendorCode})` : "—"}
                {a.vendorCategory && <div className="muted">Ngành hàng: {a.vendorCategory}</div>}
              </dd>
              <dt>Người tạo</dt>
              <dd>
                {a.creator.name} <span className="muted">({a.creator.email})</span>
                {a.creator.title && <div className="muted">{a.creator.title}</div>}
              </dd>
              <dt>Ghi chú</dt>
              <dd>{a.note || "—"}</dd>
            </dl>
          </div>

          {a.items?.length ? (
            <div className="card table-wrap" style={{ padding: 0 }}>
              <h2 style={{ padding: "16px 20px 0" }}>Chi tiết hàng hóa / dịch vụ</h2>
              <table>
                <thead>
                  <tr>
                    <th>Tên hàng</th>
                    <th className="num">SL</th>
                    <th>ĐVT</th>
                    <th className="num">Đơn giá</th>
                    <th className="num">Thành tiền</th>
                  </tr>
                </thead>
                <tbody>
                  {a.items.map((it, i) => (
                    <tr key={i}>
                      <td>{it.name}</td>
                      <td className="num">{new Intl.NumberFormat("vi-VN").format(it.quantity)}</td>
                      <td>{it.unit}</td>
                      <td className="num">{formatVnd(it.unitPrice)}</td>
                      <td className="num">{formatVnd(it.quantity * it.unitPrice)}</td>
                    </tr>
                  ))}
                  <tr>
                    <td colSpan={4}>
                      <strong>Tổng cộng</strong>
                    </td>
                    <td className="num">
                      <strong>{formatVnd(a.amount)}</strong>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          ) : null}

          {isMyTurn && (
            <div className="card">
              <h2>Quyết định của bạn (cấp {a.nextApprover!.level})</h2>
              <div className="field">
                <label>Ý kiến</label>
                <textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Bắt buộc khi từ chối" />
              </div>
              <div className="row">
                <button className="btn success" disabled={busy} onClick={() => decide("APPROVE")}>
                  Duyệt
                </button>
                <button className="btn danger" disabled={busy} onClick={() => decide("REJECT")}>
                  Từ chối
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="card">
          <h2>Luồng duyệt</h2>
          {a.nextApprover && (
            <div className="next-approver" style={{ marginBottom: 12 }}>
              <div className="muted">Người duyệt tiếp theo</div>
              <strong>{a.nextApprover.name}</strong> <span className="muted">({a.nextApprover.email})</span>
              <div className="muted">
                Cấp {a.nextApprover.level}: {a.nextApprover.label}
                {a.nextApprover.title ? ` · ${a.nextApprover.title}` : ""}
              </div>
              {a.nextApprover.categories?.length && a.vendorCategory && !a.nextApprover.categories.includes(a.vendorCategory) ? (
                <div className="alert warn" style={{ marginTop: 8, marginBottom: 0 }}>
                  Người duyệt này không phụ trách ngành hàng <strong>{a.vendorCategory}</strong> (phụ trách: {a.nextApprover.categories.join(", ")}). Có thể user
                  đã chọn nhầm approver.
                </div>
              ) : null}
            </div>
          )}
          <ol className="steps">
            {a.steps.map((s) => (
              <li key={s.level}>
                <div className={`step-dot ${s.status}`}>{s.level}</div>
                <div style={{ flex: 1 }}>
                  <div className="row">
                    <strong>{s.label}</strong>
                    <StatusBadge status={s.status} />
                  </div>
                  <div>
                    {s.approver.name} <span className="muted">({s.approver.email})</span>
                  </div>
                  {(s.approver.title || s.approver.categories?.length) && (
                    <div className="muted" style={{ fontSize: 12 }}>
                      {s.approver.title}
                      {s.approver.categories?.length ? ` · phụ trách: ${s.approver.categories.join(", ")}` : ""}
                    </div>
                  )}
                  {s.decidedAt && <div className="muted">{formatDate(s.decidedAt)}</div>}
                  {s.comment && <div>“{s.comment}”</div>}
                  {canChange && a.status === "PENDING" && (s.status === "PENDING" || s.status === "WAITING") && (
                    <button className="btn link" onClick={() => setChangingLevel(s.level)}>
                      Đổi approver
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>

      {changingLevel !== null && (
        <ChangeApprover
          approval={a}
          level={changingLevel}
          onClose={() => setChangingLevel(null)}
          onDone={(updated, message) => {
            setA(updated);
            setNotice(message);
            setChangingLevel(null);
          }}
        />
      )}
    </>
  );
}

function ChangeApprover({
  approval,
  level,
  onClose,
  onDone,
}: {
  approval: ApprovalView;
  level: number;
  onClose: () => void;
  onDone: (a: ApprovalView, message: string) => void;
}) {
  const [options, setOptions] = useState<WorkflowView["levels"][number]["approvers"]>([]);
  const [approverId, setApproverId] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const step = approval.steps.find((s) => s.level === level)!;

  useEffect(() => {
    api<{ workflows: WorkflowView[] }>(`/api/workflows?company=${approval.companyCode}`).then((r) => {
      const lv = r.workflows.find((w) => w.type === approval.type)?.levels.find((l) => l.level === level);
      setOptions((lv?.approvers ?? []).filter((p) => p.id !== step.approverId && p.id !== approval.createdBy));
    });
  }, [approval.type, approval.companyCode, approval.createdBy, level, step.approverId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const r = await api<{ approval: ApprovalView; message: string }>(`/api/approvals/${approval.id}/approver`, {
        method: "PATCH",
        body: { level, approverId, reason },
      });
      onDone(r.approval, r.message);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Modal title={`Đổi approver cấp ${level}`} onClose={onClose}>
      <form onSubmit={submit}>
        <Alert kind="error">{error}</Alert>
        <p>
          Hiện tại: <strong>{step.approver.name}</strong> ({step.approver.email})
        </p>
        <div className="field">
          <label>Approver mới</label>
          <select value={approverId} onChange={(e) => setApproverId(e.target.value)} required>
            <option value="">— Chọn —</option>
            {options.map((p) => (
              <option key={p.id} value={p.id}>
                {approverLabel(p)}
                {approval.vendorCategory && p.categories?.includes(approval.vendorCategory) ? " ✓ đúng ngành hàng" : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Lý do</label>
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="VD: User chọn nhầm buyer phụ trách" />
        </div>
        <div className="row">
          <span className="spacer" />
          <button type="button" className="btn secondary" onClick={onClose}>
            Hủy
          </button>
          <button className="btn">Lưu</button>
        </div>
      </form>
    </Modal>
  );
}
