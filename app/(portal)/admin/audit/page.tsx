"use client";

import { useEffect, useState } from "react";
import { api, errorMessage } from "@/components/api";
import { useSession } from "@/components/session";
import { Alert, NoAccess } from "@/components/ui";
import { formatDate } from "@/lib/catalog";
import type { AuditEntry } from "@/lib/types";

export default function AuditPage() {
  const { can, storage } = useSession();
  const [entries, setEntries] = useState<(AuditEntry & { actor: string })[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!can("admin.audit")) return;
    api<{ entries: (AuditEntry & { actor: string })[] }>("/api/audit")
      .then((r) => setEntries(r.entries))
      .catch((e) => setError(errorMessage(e)));
  }, [can]);

  if (!can("admin.audit")) return <NoAccess permission="admin.audit" />;

  async function reset() {
    if (!confirm("Khôi phục toàn bộ dữ liệu về dữ liệu mẫu? Mọi thay đổi sẽ bị xóa và bạn sẽ bị đăng xuất.")) return;
    try {
      await api("/api/admin/reset", { method: "POST" });
      window.location.href = "/login";
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Nhật ký hệ thống</h1>
          <p>
            100 thao tác gần nhất. Lưu trữ: <code>{storage}</code>
          </p>
        </div>
        {can("admin.users") && (
          <button className="btn danger" onClick={reset}>
            Khôi phục dữ liệu mẫu
          </button>
        )}
      </div>
      <Alert kind="error">{error}</Alert>
      <div className="card table-wrap" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr>
              <th>Thời điểm</th>
              <th>Người thực hiện</th>
              <th>Hành động</th>
              <th>Đối tượng</th>
              <th>Chi tiết</th>
            </tr>
          </thead>
          <tbody>
            {entries?.length === 0 && (
              <tr>
                <td colSpan={5} className="muted">
                  Chưa có thao tác nào.
                </td>
              </tr>
            )}
            {entries?.map((e) => (
              <tr key={e.id}>
                <td style={{ whiteSpace: "nowrap" }}>{formatDate(e.at)}</td>
                <td>{e.actor}</td>
                <td>
                  <code>{e.action}</code>
                </td>
                <td>{e.target}</td>
                <td>{e.detail ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
