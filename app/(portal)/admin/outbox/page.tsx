"use client";

import { useEffect, useState } from "react";
import { api, errorMessage } from "@/components/api";
import { useSession } from "@/components/session";
import { Alert, NoAccess } from "@/components/ui";
import { formatDate } from "@/lib/catalog";
import type { OutboxEmail } from "@/lib/types";

export default function OutboxPage() {
  const { can } = useSession();
  const [emails, setEmails] = useState<OutboxEmail[] | null>(null);
  const [to, setTo] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!can("admin.users")) return;
    api<{ emails: OutboxEmail[] }>(`/api/outbox${to ? `?to=${encodeURIComponent(to)}` : ""}`)
      .then((r) => setEmails(r.emails))
      .catch((e) => setError(errorMessage(e)));
  }, [can, to]);

  if (!can("admin.users")) return <NoAccess permission="admin.users" />;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Hộp thư đi (demo)</h1>
          <p>
            Bản demo không gửi email thật. Các email hệ thống (đặt lại mật khẩu, tài khoản mới) được lưu ở đây thay vì trả về cho người yêu cầu, để link
            không bị lộ ra ngoài. Chỉ IT Support xem được trang này.
          </p>
        </div>
      </div>
      <div className="filters">
        <input placeholder="Lọc theo email người nhận…" value={to} onChange={(e) => setTo(e.target.value)} style={{ minWidth: 300 }} />
      </div>
      <Alert kind="error">{error}</Alert>
      <div className="card table-wrap" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr>
              <th>Thời điểm</th>
              <th>Người nhận</th>
              <th>Nội dung</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {emails?.length === 0 && (
              <tr>
                <td colSpan={4} className="muted">
                  Chưa có email nào.
                </td>
              </tr>
            )}
            {emails?.map((m) => (
              <tr key={m.id}>
                <td style={{ whiteSpace: "nowrap" }}>{formatDate(m.at)}</td>
                <td>{m.to}</td>
                <td>
                  <strong>{m.subject}</strong>
                  <div className="muted">{m.body}</div>
                </td>
                <td className="num">
                  {m.link && (
                    <a className="btn secondary small" href={m.link} target="_blank" rel="noreferrer">
                      Mở link
                    </a>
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
