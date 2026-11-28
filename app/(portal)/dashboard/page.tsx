"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/components/api";
import { useSession } from "@/components/session";
import type { CompanyView } from "@/components/types";
import { Alert, RequestAccess } from "@/components/ui";
import { ACCOUNT_TYPE_LABELS, formatVnd, MODULES, PERMISSION_LABELS } from "@/lib/catalog";

export default function DashboardPage() {
  const { user, permissions, vendorName, companyName, vendorCompanies, storage, can, companyLabel } = useSession();
  const modules = MODULES.filter((m) => can(m.permission));
  const [todo, setTodo] = useState<number | null>(null);
  const [mine, setMine] = useState<number | null>(null);
  const [companies, setCompanies] = useState<CompanyView[]>([]);
  const [openTickets, setOpenTickets] = useState<number | string | null>(null);

  useEffect(() => {
    api<{ approvals: unknown[] }>("/api/approvals?scope=todo").then((r) => setTodo(r.approvals.length)).catch(() => setTodo(0));
    api<{ approvals: unknown[] }>("/api/approvals?scope=mine&status=PENDING").then((r) => setMine(r.approvals.length)).catch(() => setMine(0));
    if (user.accountType === "CBNV") api<{ companies: CompanyView[] }>("/api/companies").then((r) => setCompanies(r.companies));
    if (can("admin.users")) {
      api<{ total: number }>("/api/tickets?status=" + encodeURIComponent("Open,In Progress,On Hold"))
        .then((r) => setOpenTickets(r.total))
        .catch(() => setOpenTickets("—"));
    }
  }, [user.accountType, can]);

  const holding = companies.find((c) => c.isHolding);
  const seeAll = can("admin.users") || user.companyCode === holding?.code;
  const visibleCompanies = companies.filter((c) => !c.isHolding && (seeAll || c.code === user.companyCode));

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Xin chào, {user.name}</h1>
          <p>
            {user.title ?? ACCOUNT_TYPE_LABELS[user.accountType]}
            {user.department ? ` · ${user.department}` : ""}
            {companyName ? ` · ${companyName}` : ""}
            {vendorName ? ` · ${vendorName} (${user.vendorCode})` : ""}
          </p>
        </div>
      </div>

      {storage === "ephemeral" && (
        <Alert kind="warn">
          Dữ liệu đang lưu tạm trong bộ nhớ của server (chưa cấu hình Redis). Thay đổi có thể mất khi Vercel khởi động lại instance.
        </Alert>
      )}
      {user.roles.length === 0 && (
        <div className="card">
          <h2>Tài khoản chưa được phân quyền</h2>
          <p className="muted">Tài khoản chưa được gán role nào nên chưa dùng được chức năng nghiệp vụ. Việc phân quyền do IT Support thực hiện.</p>
          <RequestAccess />
        </div>
      )}

      <div className="grid grid-4" style={{ marginBottom: 16 }}>
        {can("admin.users") && (
          <Link href="/admin/tickets" className="card" style={{ marginBottom: 0 }}>
            <div className="stat">{openTickets ?? "…"}</div>
            <div className="stat-label">Ticket Supply Portal chưa đóng (ServiceDesk Plus)</div>
          </Link>
        )}
        {can("approval.approve") && (
          <Link href="/approvals?tab=todo" className="card" style={{ marginBottom: 0 }}>
            <div className="stat">{todo ?? "…"}</div>
            <div className="stat-label">Yêu cầu chờ tôi duyệt</div>
          </Link>
        )}
        {can("approval.create") && (
          <Link href="/approvals?tab=mine" className="card" style={{ marginBottom: 0 }}>
            <div className="stat">{mine ?? "…"}</div>
            <div className="stat-label">Yêu cầu của tôi đang chờ duyệt</div>
          </Link>
        )}
      </div>

      {visibleCompanies.length > 0 && (
        <div className="card table-wrap" style={{ padding: 0 }}>
          <h2 style={{ padding: "16px 20px 0" }}>{seeAll ? "Công ty thành viên" : "Công ty của tôi"}</h2>
          <table>
            <thead>
              <tr>
                <th>Công ty</th>
                <th>Lĩnh vực</th>
                <th className="num">CBNV</th>
                <th className="num">NCC</th>
                <th className="num">Chờ duyệt</th>
                <th className="num">Giá trị chờ duyệt</th>
                <th className="num">Đã duyệt / Từ chối</th>
              </tr>
            </thead>
            <tbody>
              {visibleCompanies.map((c) => (
                <tr key={c.code}>
                  <td>
                    <Link href={`/approvals?tab=all&company=${c.code}`}>
                      <strong>{c.shortName}</strong>
                    </Link>
                    <div className="muted" style={{ fontSize: 12 }}>
                      Mã SAP {c.sapCode} · {c.address}
                    </div>
                  </td>
                  <td>{c.sector}</td>
                  <td className="num">
                    {c.stats?.staff}
                    {c.stats?.staffWithoutRole ? <div><span className="badge amber">{c.stats.staffWithoutRole} chưa có role</span></div> : null}
                  </td>
                  <td className="num">{c.stats?.vendors}</td>
                  <td className="num">{c.stats?.pending}</td>
                  <td className="num">{formatVnd(c.stats?.pendingAmount ?? 0)}</td>
                  <td className="num">
                    {c.stats?.approved} / {c.stats?.rejected}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="grid grid-2">
        <div className="card">
          <h2>Phân quyền của tôi</h2>
          <dl className="kv">
            <dt>Role</dt>
            <dd>
              {user.roles.length ? (
                user.roles.map((r) => (
                  <span key={r} className="badge blue" style={{ marginRight: 4 }}>
                    {r}
                  </span>
                ))
              ) : (
                <span className="muted">Chưa có</span>
              )}
            </dd>
            {user.categories?.length ? (
              <>
                <dt>Ngành hàng phụ trách</dt>
                <dd>
                  {user.categories.map((c) => (
                    <span key={c} className="tag">
                      {c}
                    </span>
                  ))}
                </dd>
              </>
            ) : null}
            {vendorCompanies.length ? (
              <>
                <dt>Đang cung cấp cho</dt>
                <dd>
                  {vendorCompanies.map((c) => (
                    <span key={c} className="tag">
                      {companyLabel(c)}
                    </span>
                  ))}
                </dd>
              </>
            ) : null}
            <dt>Quyền</dt>
            <dd>
              {permissions.length ? (
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {permissions.map((p) => (
                    <li key={p}>{PERMISSION_LABELS[p] ?? p}</li>
                  ))}
                </ul>
              ) : (
                <span className="muted">Chưa có</span>
              )}
            </dd>
          </dl>
        </div>

        {modules.length > 0 && (
          <div className="card">
            <h2>Nghiệp vụ</h2>
            <table>
              <tbody>
                {modules.map((m) => (
                  <tr key={m.slug}>
                    <td>
                      <Link href={`/modules/${m.slug}`}>{m.name}</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
