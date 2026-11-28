"use client";

import { useEffect, useMemo, useState } from "react";
import { api, errorMessage } from "@/components/api";
import { useSession } from "@/components/session";
import type { OrgGroup, OrgNode } from "@/components/types";
import { Alert } from "@/components/ui";

function matches(n: OrgNode, q: string): boolean {
  return [n.name, n.email, n.title ?? "", ...(n.categories ?? []), ...n.roles].some((s) => s.toLowerCase().includes(q));
}
function subtreeMatches(n: OrgNode, q: string): boolean {
  return matches(n, q) || n.children.some((c) => subtreeMatches(c, q));
}

export default function OrgPage() {
  const { user, companies } = useSession();
  const internal = user.accountType === "CBNV";
  const [company, setCompany] = useState(internal ? user.companyCode ?? "" : "");
  const [groups, setGroups] = useState<OrgGroup[] | null>(null);
  const [q, setQ] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setGroups(null);
    api<{ groups: OrgGroup[] }>(`/api/org${company ? `?company=${company}` : ""}`)
      .then((r) => setGroups(r.groups))
      .catch((e) => setError(errorMessage(e)));
  }, [company]);

  const query = q.trim().toLowerCase();
  const total = useMemo(() => groups?.reduce((s, g) => s + g.headcount, 0) ?? 0, [groups]);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Sơ đồ tổ chức</h1>
          <p>
            {internal
              ? "Cơ cấu chức vụ và quan hệ báo cáo trong tập đoàn và các công ty thành viên."
              : "Các tài khoản của nhà cung cấp. Muốn thêm, khóa tài khoản hoặc đổi quyền, gửi yêu cầu cho IT Support."}
          </p>
        </div>
      </div>

      <div className="filters">
        {internal && (
          <select value={company} onChange={(e) => setCompany(e.target.value)}>
            <option value="">Toàn tập đoàn</option>
            {companies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.shortName}
              </option>
            ))}
          </select>
        )}
        <input placeholder="Tìm tên, email, chức danh, ngành hàng, role…" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 300 }} />
        <span className="spacer" />
        {groups && (
          <span className="muted" style={{ alignSelf: "center" }}>
            {total} người
          </span>
        )}
      </div>

      <div className="org-legend muted">
        <span>
          <span className="org-swatch head" /> Có cấp dưới
        </span>
        <span>
          <span className="badge amber">Chưa có role</span> cần IT Support cấp quyền
        </span>
        <span>↗ báo cáo chuyên môn cho cấp trên ở đơn vị khác</span>
      </div>

      <Alert kind="error">{error}</Alert>
      {groups === null && !error && <p className="muted">Đang tải…</p>}

      {groups?.map((g) => {
        const departments = g.departments
          .map((d) => ({ ...d, roots: query ? d.roots.filter((n) => subtreeMatches(n, query)) : d.roots }))
          .filter((d) => d.roots.length);
        if (query && !departments.length) return null;
        return (
          <section key={g.code} className="card">
            <div className="row" style={{ marginBottom: 12 }}>
              <h2 style={{ margin: 0 }}>{g.name}</h2>
              <span className="muted">{g.subtitle}</span>
              <span className="spacer" />
              <span className="badge">{g.headcount} người</span>
            </div>
            <div className="org-departments">
              {departments.map((d) => (
                <div key={d.name} className="org-department">
                  <h3>
                    {d.name} <span className="muted">({d.headcount})</span>
                  </h3>
                  <ul className="org-tree">
                    {d.roots.map((n) => (
                      <Node key={n.id} node={n} query={query} />
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}

function Node({ node, query }: { node: OrgNode; query: string }) {
  const children = query ? node.children.filter((c) => subtreeMatches(c, query)) : node.children;
  const isMatch = !!query && matches(node, query);
  return (
    <li>
      <div className={`org-node ${node.children.length ? "head" : ""} ${isMatch ? "match" : ""}`}>
        <div className="row" style={{ gap: 6 }}>
          <strong>{node.name}</strong>
          {node.roles.length === 0 && <span className="badge amber">Chưa có role</span>}
          {node.status === "LOCKED" && <span className="badge red">Đã khóa</span>}
        </div>
        <div style={{ fontSize: 13 }}>{node.title}</div>
        <div className="muted" style={{ fontSize: 12 }}>
          {node.email}
        </div>
        {node.categories?.length ? (
          <div style={{ marginTop: 4 }}>
            {node.categories.map((c) => (
              <span key={c} className="tag">
                {c}
              </span>
            ))}
          </div>
        ) : null}
        {node.reportsTo && (
          <div className="org-note">
            ↗ Báo cáo: {node.reportsTo.name} — {node.reportsTo.title}
            {node.reportsTo.company ? ` (${node.reportsTo.company})` : ""}
          </div>
        )}
        {node.remoteReports?.length ? (
          <details className="org-note">
            <summary>Quản lý chuyên môn {node.remoteReports.length} người ở đơn vị khác</summary>
            <ul style={{ margin: "4px 0 0", paddingLeft: 16 }}>
              {node.remoteReports.map((r) => (
                <li key={r.name + r.company}>
                  {r.name} — {r.title}
                  {r.company ? ` (${r.company})` : ""}
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </div>
      {children.length > 0 && (
        <ul>
          {children.map((c) => (
            <Node key={c.id} node={c} query={query} />
          ))}
        </ul>
      )}
    </li>
  );
}
