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

      {a.status === "PENDING" && (
        <ApproverIssuesPanel
          approval={a}
          canChange={canChange}
          onChanged={(updated, message) => {
            setA(updated);
            setNotice(message);
          }}
          onError={setError}
        />
      )}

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

/**
 * Vấn đề về người duyệt (phát hiện tự động ở server) và cách xử lý:
 * - IT Support: đổi sang người đề xuất bằng một cú bấm.
 * - Người khác (người tạo, người duyệt, admin NCC): báo IT Support qua hàng đợi hỗ trợ.
 */
function ApproverIssuesPanel({
  approval,
  canChange,
  onChanged,
  onError,
}: {
  approval: ApprovalView;
  canChange: boolean;
  onChanged: (a: ApprovalView, message: string) => void;
  onError: (msg: string) => void;
}) {
  const [reporting, setReporting] = useState(false);
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState("");
  const [busy, setBusy] = useState(false);

  async function change(level: number, approverId: string, reason: string) {
    setBusy(true);
    try {
      const r = await api<{ approval: ApprovalView; message: string }>(`/api/approvals/${approval.id}/approver`, {
        method: "PATCH",
        body: { level, approverId, reason },
      });
      onChanged(r.approval, r.message);
    } catch (e) {
      onError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function report() {
    setBusy(true);
    try {
      const r = await api<{ message: string }>("/api/support-requests", { body: { category: "APPROVAL", approvalId: approval.id, message } });
      setSent(r.message);
      setReporting(false);
    } catch (e) {
      onError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const issues = approval.issues;
  if (!issues.length && canChange) return null;

  return (
    <div className={`card ${issues.length ? "issue-card" : ""}`}>
      {issues.length > 0 && (
        <>
          <h2>⚠ Người duyệt có vấn đề</h2>
          {issues.map((i) => (
            <div key={i.level} style={{ marginBottom: 10 }}>
              <div>
                <strong>
                  Cấp {i.level} — {i.label}:
                </strong>{" "}
                {i.message}
              </div>
              {i.suggestions.length > 0 ? (
                <div className="row" style={{ marginTop: 6 }}>
                  <span className="muted">Đề xuất:</span>
                  {i.suggestions.map((s) =>
                    canChange ? (
                      <button
                        key={s.id}
                        className="btn small"
                        disabled={busy}
                        onClick={() => change(i.level, s.id, i.kind === "WRONG_CATEGORY" ? "Chọn nhầm buyer không phụ trách ngành hàng" : "Người duyệt bị khóa")}
                      >
                        Đổi sang {s.name}
                      </button>
                    ) : (
                      <span key={s.id} className="tag">
                        {approverLabel(s)}
                      </span>
                    ),
                  )}
                </div>
              ) : (
                <div className="muted">Không có người thay thế hợp lệ — IT Support cần cấp role cho người phù hợp trước.</div>
              )}
            </div>
          ))}
        </>
      )}

      {!canChange &&
        (sent ? (
          <Alert kind="success">{sent}</Alert>
        ) : reporting ? (
          <div style={{ maxWidth: 560 }}>
            <div className="field">
              <label>Nội dung báo IT Support</label>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="VD: Tôi chọn nhầm người duyệt cấp 1, nhờ đổi sang buyer phụ trách ngành thép."
              />
              <div className="hint">Chỉ IT Support đổi được người duyệt. Bạn sẽ nhận thông báo khi IT xử lý xong.</div>
            </div>
            <div className="row">
              <button className="btn" disabled={busy} onClick={report}>
                Gửi IT Support
              </button>
              <button className="btn secondary" onClick={() => setReporting(false)}>
                Hủy
              </button>
            </div>
          </div>
        ) : (
          <div className="row">
            {!issues.length && <span className="muted">Chọn nhầm người duyệt hoặc người duyệt vắng mặt?</span>}
            <button className="btn secondary" onClick={() => setReporting(true)}>
              Báo IT Support đổi người duyệt
            </button>
          </div>
        ))}
    </div>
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
