"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { api, errorMessage } from "@/components/api";
import { useSession } from "@/components/session";
import { approverLabel, type ApprovalView, type CompanyView, type WorkflowView } from "@/components/types";
import { Alert, Modal, StatusBadge } from "@/components/ui";
import { formatDate, formatVnd } from "@/lib/catalog";
import type { LineItem } from "@/lib/types";

export default function ApprovalsPage() {
  return (
    <Suspense>
      <Approvals />
    </Suspense>
  );
}

function Approvals() {
  const { can, companies, user, vendorCompanies } = useSession();
  const router = useRouter();
  const params = useSearchParams();
  const tabs = [
    ...(can("approval.approve") ? [{ id: "todo", label: "Chờ tôi duyệt" }] : []),
    { id: "mine", label: "Tôi tạo" },
    { id: "all", label: can("admin.workflow") ? "Tất cả (IT Support)" : user.accountType === "CBNV" ? "Của công ty tôi" : "Của NCC tôi" },
  ];
  const tab = tabs.some((t) => t.id === params.get("tab")) ? params.get("tab")! : tabs[0].id;
  const company = params.get("company") ?? "";
  const type = params.get("type") ?? "";
  const status = params.get("status") ?? "";
  const issues = params.get("issues") ?? "";

  const [items, setItems] = useState<ApprovalView[] | null>(null);
  const [workflows, setWorkflows] = useState<WorkflowView[]>([]);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState("");

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "tab") next.set("tab", tab);
    router.replace(`/approvals?${next}`);
  }

  const load = useCallback(() => {
    setItems(null);
    const p = new URLSearchParams({ scope: tab });
    if (company) p.set("company", company);
    if (type) p.set("type", type);
    if (status) p.set("status", status);
    if (issues) p.set("issues", "1");
    if (q) p.set("q", q);
    api<{ approvals: ApprovalView[] }>(`/api/approvals?${p}`)
      .then((r) => setItems(r.approvals))
      .catch((e) => setError(errorMessage(e)));
  }, [tab, company, type, status, issues, q]);

  useEffect(load, [load]);
  useEffect(() => {
    api<{ workflows: WorkflowView[] }>("/api/workflows").then((r) => setWorkflows(r.workflows));
  }, []);

  const companyOptions = user.accountType === "CBNV" ? companies.filter((c) => !c.isHolding) : companies.filter((c) => vendorCompanies.includes(c.code));
  const total = items?.reduce((s, a) => s + a.amount, 0) ?? 0;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Phê duyệt</h1>
          <p>Yêu cầu đi qua luồng duyệt nhiều cấp theo từng công ty thành viên. Mỗi yêu cầu hiển thị rõ ai là người duyệt tiếp theo.</p>
        </div>
        {can("approval.create") && (
          <button className="btn" onClick={() => setCreating(true)}>
            + Tạo yêu cầu
          </button>
        )}
      </div>

      <div className="tabs">
        {tabs.map((t) => (
          <button key={t.id} className={tab === t.id ? "active" : ""} onClick={() => setParam("tab", t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      <div className="filters">
        <select value={company} onChange={(e) => setParam("company", e.target.value)}>
          <option value="">Tất cả công ty</option>
          {companyOptions.map((c) => (
            <option key={c.code} value={c.code}>
              {c.shortName}
            </option>
          ))}
        </select>
        <select value={type} onChange={(e) => setParam("type", e.target.value)}>
          <option value="">Tất cả loại yêu cầu</option>
          {workflows.map((w) => (
            <option key={w.type} value={w.type}>
              {w.name}
            </option>
          ))}
        </select>
        <select value={status} onChange={(e) => setParam("status", e.target.value)}>
          <option value="">Mọi trạng thái</option>
          <option value="PENDING">Đang chờ duyệt</option>
          <option value="APPROVED">Đã duyệt</option>
          <option value="REJECTED">Từ chối</option>
        </select>
        {can("admin.workflow") && (
          <label className="row" style={{ fontWeight: 400, margin: 0 }}>
            <input type="checkbox" checked={!!issues} onChange={(e) => setParam("issues", e.target.checked ? "1" : "")} style={{ width: "auto" }} />
            ⚠ Nghi chọn nhầm người duyệt
          </label>
        )}
        <input placeholder="Tìm mã YC, tiêu đề, số PO/RFQ/HĐ…" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 260 }} />
        <span className="spacer" />
        {items && (
          <span className="muted" style={{ alignSelf: "center" }}>
            {items.length} yêu cầu · {formatVnd(total)}
          </span>
        )}
      </div>

      <Alert kind="error">{error}</Alert>
      <div className="card table-wrap" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr>
              <th>Mã</th>
              <th>Công ty</th>
              <th>Loại</th>
              <th>Tiêu đề</th>
              <th>NCC / người tạo</th>
              <th className="num">Giá trị</th>
              <th>Trạng thái</th>
              <th>Người duyệt tiếp theo</th>
            </tr>
          </thead>
          <tbody>
            {items === null && (
              <tr>
                <td colSpan={8} className="muted">
                  Đang tải…
                </td>
              </tr>
            )}
            {items?.length === 0 && (
              <tr>
                <td colSpan={8} className="muted">
                  Không có yêu cầu nào.
                </td>
              </tr>
            )}
            {items?.map((a) => (
              <tr key={a.id}>
                <td>
                  <Link href={`/approvals/${a.id}`}>{a.code}</Link>
                  {a.issues.length > 0 && (
                    <span title={a.issues.map((i) => i.message).join(" · ")} style={{ marginLeft: 4 }}>
                      ⚠
                    </span>
                  )}
                </td>
                <td>{a.companyName}</td>
                <td>{a.typeName}</td>
                <td>
                  {a.title}
                  <div className="muted" style={{ fontSize: 12 }}>
                    {a.reference ? `${a.reference} · ` : ""}
                    {formatDate(a.createdAt)}
                  </div>
                </td>
                <td>
                  {a.vendorName ?? "—"}
                  <div className="muted" style={{ fontSize: 12 }}>
                    {a.creator.name}
                  </div>
                </td>
                <td className="num">{a.amount ? formatVnd(a.amount) : "—"}</td>
                <td>
                  <StatusBadge status={a.status} />
                </td>
                <td>
                  {a.nextApprover ? (
                    <>
                      {a.nextApprover.name}
                      <div className="muted" style={{ fontSize: 12 }}>
                        Cấp {a.nextApprover.level}: {a.nextApprover.label}
                      </div>
                    </>
                  ) : (
                    <span className="muted">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {creating && (
        <CreateApproval
          companyOptions={companyOptions}
          onClose={() => setCreating(false)}
          onCreated={(a) => {
            setCreating(false);
            router.push(`/approvals/${a.id}`);
          }}
        />
      )}
    </>
  );
}

const emptyItem = (): LineItem => ({ name: "", quantity: 1, unit: "", unitPrice: 0 });

function CreateApproval({
  companyOptions,
  onClose,
  onCreated,
}: {
  companyOptions: { code: string; shortName: string }[];
  onClose: () => void;
  onCreated: (a: ApprovalView) => void;
}) {
  const { user, vendorCategory } = useSession();
  const side = user.accountType === "CBNV" ? "INTERNAL" : "SUPPLIER";
  const fixedCompany = side === "INTERNAL" ? user.companyCode ?? "" : "";
  const [companyCode, setCompanyCode] = useState(fixedCompany || companyOptions[0]?.code || "");
  const [workflows, setWorkflows] = useState<WorkflowView[]>([]);
  const [companyVendors, setCompanyVendors] = useState<NonNullable<CompanyView["vendors"]>>([]);
  const [type, setType] = useState("");
  const [title, setTitle] = useState("");
  const [reference, setReference] = useState("");
  const [vendorCode, setVendorCode] = useState("");
  const [useItems, setUseItems] = useState(true);
  const [items, setItems] = useState<LineItem[]>([emptyItem()]);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [approvers, setApprovers] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!companyCode) return;
    api<{ workflows: WorkflowView[] }>(`/api/workflows?company=${companyCode}`).then((r) => {
      const allowed = r.workflows.filter((w) => w.creators.includes(side));
      setWorkflows(allowed);
      setType((t) => (allowed.some((w) => w.type === t) ? t : allowed[0]?.type ?? ""));
    });
    if (side === "INTERNAL") {
      api<{ companies: CompanyView[] }>("/api/companies").then((r) => setCompanyVendors(r.companies.find((c) => c.code === companyCode)?.vendors ?? []));
    }
  }, [companyCode, side]);

  const wf = workflows.find((w) => w.type === type);
  useEffect(() => setApprovers(wf ? wf.levels.map(() => "") : []), [wf]);

  const itemsTotal = useMemo(() => items.reduce((s, i) => s + (Number(i.quantity) || 0) * (Number(i.unitPrice) || 0), 0), [items]);
  const updateItem = (idx: number, patch: Partial<LineItem>) => setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api<{ approval: ApprovalView }>("/api/approvals", {
        body: {
          companyCode,
          type,
          title,
          reference,
          note,
          approvers,
          vendorCode: side === "INTERNAL" ? vendorCode || undefined : undefined,
          ...(useItems ? { items: items.map((i) => ({ ...i, quantity: Number(i.quantity), unitPrice: Number(i.unitPrice) })) } : { amount: Number(amount || 0) }),
        },
      });
      onCreated(r.approval);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Modal title="Tạo yêu cầu phê duyệt" onClose={onClose} wide>
      <form onSubmit={submit}>
        <Alert kind="error">{error}</Alert>
        <div className="field">
          <label>Công ty thành viên</label>
          <select value={companyCode} onChange={(e) => setCompanyCode(e.target.value)} disabled={!!fixedCompany}>
            {companyOptions.map((c) => (
              <option key={c.code} value={c.code}>
                {c.shortName}
              </option>
            ))}
          </select>
          {side === "SUPPLIER" && <div className="hint">Chỉ hiện các công ty mà NCC của bạn đang cung cấp.</div>}
        </div>
        <div className="field">
          <label>Loại yêu cầu</label>
          <select value={type} onChange={(e) => setType(e.target.value)}>
            {workflows.map((w) => (
              <option key={w.type} value={w.type}>
                {w.name} ({w.levels.length} cấp duyệt)
              </option>
            ))}
          </select>
          {wf && <div className="hint">{wf.description}</div>}
        </div>
        <div className="field">
          <label>Tiêu đề</label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} required />
        </div>
        <div className="field">
          <label>Số tham chiếu</label>
          <input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="VD: RFQ-VHM-2026-0412, PO 4500123456, HĐ 0001287" />
        </div>
        {side === "INTERNAL" && (
          <div className="field">
            <label>Nhà cung cấp liên quan</label>
            <select value={vendorCode} onChange={(e) => setVendorCode(e.target.value)}>
              <option value="">— Không chọn —</option>
              {companyVendors.map((v) => (
                <option key={v.code} value={v.code}>
                  {v.shortName} ({v.code}) — {v.category}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="field">
          <label className="row" style={{ fontWeight: 600 }}>
            <input type="checkbox" checked={useItems} onChange={(e) => setUseItems(e.target.checked)} style={{ width: "auto" }} />
            Nhập chi tiết hàng hóa / dịch vụ
          </label>
          {useItems ? (
            <div className="table-wrap items-table">
              <table>
                <thead>
                  <tr>
                    <th>Tên hàng</th>
                    <th style={{ width: 80 }}>SL</th>
                    <th style={{ width: 70 }}>ĐVT</th>
                    <th style={{ width: 120 }}>Đơn giá</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((it, i) => (
                    <tr key={i}>
                      <td>
                        <input value={it.name} onChange={(e) => updateItem(i, { name: e.target.value })} required />
                      </td>
                      <td>
                        <input type="number" min={0} step="any" value={it.quantity} onChange={(e) => updateItem(i, { quantity: e.target.value as unknown as number })} required />
                      </td>
                      <td>
                        <input value={it.unit} onChange={(e) => updateItem(i, { unit: e.target.value })} required />
                      </td>
                      <td>
                        <input type="number" min={0} value={it.unitPrice} onChange={(e) => updateItem(i, { unitPrice: e.target.value as unknown as number })} required />
                      </td>
                      <td>
                        {items.length > 1 && (
                          <button type="button" className="btn link" onClick={() => setItems((prev) => prev.filter((_, j) => j !== i))}>
                            Xóa
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="row" style={{ marginTop: 6 }}>
                <button type="button" className="btn secondary small" onClick={() => setItems((prev) => [...prev, emptyItem()])}>
                  + Thêm dòng
                </button>
                <span className="spacer" />
                <strong>Tổng: {formatVnd(itemsTotal)}</strong>
              </div>
            </div>
          ) : (
            <input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Giá trị (VND), để trống nếu không có" />
          )}
        </div>

        <div className="field">
          <label>Ghi chú</label>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        {wf?.levels.map((lv, i) => (
          <div className="field" key={lv.level}>
            <label>
              Approver cấp {lv.level}: {lv.label}
              {lv.scope === "GROUP" ? " (cấp Tập đoàn)" : ""}
            </label>
            <select value={approvers[i] ?? ""} onChange={(e) => setApprovers((prev) => prev.map((v, j) => (j === i ? e.target.value : v)))} required>
              <option value="">— Chọn người duyệt —</option>
              {lv.approvers
                .filter((p) => p.id !== user.id)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {approverLabel(p)}
                    {side === "SUPPLIER" && lv.roles.includes("BUYER") && vendorCategory && p.categories?.includes(vendorCategory) ? " ✓ phụ trách ngành hàng của bạn" : ""}
                  </option>
                ))}
            </select>
            {lv.roles.includes("BUYER") && <div className="hint">Chọn buyer phụ trách đúng ngành hàng của NCC. Nếu chọn sai, liên hệ IT Support để được chỉnh lại.</div>}
          </div>
        ))}
        <div className="row">
          <span className="spacer" />
          <button type="button" className="btn secondary" onClick={onClose}>
            Hủy
          </button>
          <button className="btn" disabled={busy || !type}>
            {busy ? "Đang gửi…" : "Gửi duyệt"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
