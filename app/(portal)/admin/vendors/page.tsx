"use client";

import { useCallback, useEffect, useState } from "react";
import { api, errorMessage } from "@/components/api";
import { useSession } from "@/components/session";
import { Alert, DemoLink, NoAccess, StatusBadge } from "@/components/ui";
import type { Vendor } from "@/lib/types";

type VendorRow = Vendor & { adminAccount: { id: string; email: string; status: string } | null; staffCount: number };

export default function VendorsPage() {
  const { can, companies, companyLabel } = useSession();
  const [vendors, setVendors] = useState<VendorRow[] | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [mst, setMst] = useState("");
  const [code, setCode] = useState("");
  const [q, setQ] = useState("");
  const [company, setCompany] = useState("");
  const [category, setCategory] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [demoLink, setDemoLink] = useState<string>();

  const load = useCallback(() => {
    const p = new URLSearchParams();
    if (mst) p.set("mst", mst);
    if (code) p.set("code", code);
    if (q) p.set("q", q);
    if (company) p.set("company", company);
    if (category) p.set("category", category);
    api<{ vendors: VendorRow[] }>(`/api/vendors?${p}`)
      .then((r) => setVendors(r.vendors))
      .catch((e) => setError(errorMessage(e)));
  }, [mst, code, q, company, category]);

  useEffect(() => {
    if (can("admin.vendors")) load();
  }, [load, can]);
  useEffect(() => {
    if (!can("admin.vendors")) return;
    api<{ vendors: VendorRow[] }>("/api/vendors").then((r) => setCategories([...new Set(r.vendors.map((v) => v.category))].sort()));
  }, [can]);

  if (!can("admin.vendors")) return <NoAccess permission="admin.vendors" />;

  async function provision(v: VendorRow) {
    if (!confirm(`Tạo tài khoản admin NCC cho ${v.name} với email ${v.contactEmail} (theo dữ liệu SAP)?`)) return;
    try {
      const r = await api<{ message: string; demoResetLink?: string }>(`/api/vendors/${v.code}/provision`, { method: "POST", body: {} });
      setError("");
      setNotice(r.message);
      setDemoLink(r.demoResetLink);
      load();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  const noAccount = vendors?.filter((v) => !v.adminAccount).length ?? 0;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Vendor SAP</h1>
          <p>Tra cứu email admin NCC theo MST và mã vendor; cấp tài khoản admin cho NCC chưa có tài khoản.</p>
        </div>
      </div>

      <div className="card">
        <div className="grid grid-4">
          <div>
            <label>MST</label>
            <input value={mst} onChange={(e) => setMst(e.target.value.trim())} placeholder="0101234567" />
          </div>
          <div>
            <label>Mã vendor</label>
            <input value={code} onChange={(e) => setCode(e.target.value.trim())} placeholder="V100001" />
          </div>
          <div>
            <label>Cung cấp cho công ty</label>
            <select value={company} onChange={(e) => setCompany(e.target.value)}>
              <option value="">Tất cả</option>
              {companies
                .filter((c) => !c.isHolding)
                .map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.shortName}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label>Ngành hàng</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">Tất cả</option>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label>Tìm tự do</label>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tên công ty…" />
          </div>
        </div>
      </div>

      <Alert kind="error">{error}</Alert>
      <Alert kind="success">{notice}</Alert>
      <DemoLink link={demoLink} />

      {vendors && (
        <p className="muted">
          {vendors.length} nhà cung cấp{noAccount ? ` · ${noAccount} chưa có tài khoản trên portal` : ""}
        </p>
      )}

      <div className="card table-wrap" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr>
              <th style={{ minWidth: 240 }}>Vendor</th>
              <th>Ngành hàng / cung cấp cho</th>
              <th>Liên hệ & thanh toán (SAP)</th>
              <th>Trạng thái SAP</th>
              <th>Tài khoản admin trên portal</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {vendors?.length === 0 && (
              <tr>
                <td colSpan={6} className="muted">
                  Không tìm thấy vendor khớp điều kiện. Hãy hỏi thêm thông tin từ user (tên công ty, người liên hệ…) hoặc kiểm tra vendor đã được tạo trên SAP chưa.
                </td>
              </tr>
            )}
            {vendors?.map((v) => (
              <tr key={v.code}>
                <td>
                  <strong>{v.name}</strong>
                  <div>
                    <code>{v.code}</code> · MST {v.mst}
                  </div>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {v.address} · hợp tác từ {new Date(v.since).toLocaleDateString("vi-VN")}
                  </div>
                </td>
                <td>
                  <span className="badge blue">{v.category}</span>
                  <div style={{ marginTop: 4 }}>
                    {v.companies.map((c) => (
                      <span key={c} className="tag">
                        {companyLabel(c)}
                      </span>
                    ))}
                  </div>
                </td>
                <td style={{ fontSize: 13 }}>
                  {v.contactName} · {v.phone}
                  <div className="muted">{v.contactEmail}</div>
                  <div className="muted">
                    {v.bankName} {v.bankAccount} · {v.paymentTerm}
                  </div>
                </td>
                <td>
                  <StatusBadge status={v.status} />
                </td>
                <td>
                  {v.adminAccount ? (
                    <>
                      {v.adminAccount.email} <StatusBadge status={v.adminAccount.status} />
                      <div className="muted" style={{ fontSize: 12 }}>
                        {v.staffCount} tài khoản nhân viên
                      </div>
                    </>
                  ) : (
                    <span className="badge amber">Chưa có tài khoản</span>
                  )}
                </td>
                <td className="num">
                  {!v.adminAccount && v.status === "ACTIVE" && (
                    <button className="btn small" onClick={() => provision(v)}>
                      Cấp tài khoản từ SAP
                    </button>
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
