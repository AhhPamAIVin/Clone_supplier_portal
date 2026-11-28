"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ACCOUNT_TYPE_LABELS, MODULES } from "@/lib/catalog";
import { api } from "./api";
import { useSession } from "./session";

export default function Sidebar() {
  const { user, vendorName, companyName, can } = useSession();
  const path = usePathname();
  const link = (href: string, label: string, extra?: React.ReactNode, locked = false) => (
    <Link key={href} href={href} className={`${path === href || path.startsWith(href + "/") ? "active" : ""} ${locked ? "locked" : ""}`}>
      <span>{label}</span>
      {extra}
    </Link>
  );

  async function logout() {
    await api("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  }

  const hasAdmin = can("admin.users") || can("admin.vendors") || can("admin.audit");

  return (
    <aside className="sidebar">
      <div className="brand">
        Supplier Portal
        <small>Tập đoàn Vingroup · bản demo</small>
      </div>
      <nav className="nav">
        {link("/dashboard", "Tổng quan")}
        {link("/approvals", "Phê duyệt")}
        {link("/org", "Sơ đồ tổ chức")}

        <div className="nav-section">Nghiệp vụ</div>
        {MODULES.map((m) => link(`/modules/${m.slug}`, m.name, can(m.permission) ? null : <span title="Chưa được cấp quyền">🔒</span>, !can(m.permission)))}

        {can("team.manage") && (
          <>
            <div className="nav-section">Nhà cung cấp</div>
            {link("/team", "Tài khoản nhân viên")}
          </>
        )}

        {hasAdmin && (
          <>
            <div className="nav-section">Quản trị (IT Support)</div>
            {can("admin.users") && link("/admin/users", "Tài khoản & phân quyền")}
            {can("admin.vendors") && link("/admin/vendors", "Vendor SAP")}
            {can("admin.users") && link("/admin/outbox", "Hộp thư đi (demo)")}
            {can("admin.audit") && link("/admin/audit", "Nhật ký hệ thống")}
          </>
        )}
      </nav>
      <div className="sidebar-footer">
        <div className="who">{user.name}</div>
        <div className="email">{user.email}</div>
        <div className="email">
          {user.title ?? ACCOUNT_TYPE_LABELS[user.accountType]}
          {vendorName ? ` · ${vendorName}` : ""}
          {companyName ? ` · ${companyName}` : ""}
        </div>
        <button className="btn secondary small" style={{ marginTop: 10 }} onClick={logout}>
          Đăng xuất
        </button>
      </div>
    </aside>
  );
}
