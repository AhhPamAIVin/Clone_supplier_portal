"use client";

import Link from "next/link";
import { useState } from "react";
import { api, errorMessage } from "@/components/api";
import { Alert } from "@/components/ui";

type Kind = "FORGOT_PASSWORD" | "NO_ACCOUNT" | "OTHER";

const KINDS: { id: Kind; label: string; hint: string }[] = [
  { id: "FORGOT_PASSWORD", label: "Quên mật khẩu / email", hint: "IT Support sẽ gửi link đặt lại mật khẩu về email đã đăng ký trên hệ thống." },
  { id: "NO_ACCOUNT", label: "NCC chưa có tài khoản", hint: "IT Support kiểm tra dữ liệu NCC trên SAP và cấp tài khoản admin cho email liên hệ đã đăng ký." },
  { id: "OTHER", label: "Vấn đề khác", hint: "Mô tả vấn đề, IT Support sẽ liên hệ lại." },
];

/**
 * Yêu cầu hỗ trợ tài khoản (không cần đăng nhập). Cấp tài khoản, reset mật khẩu, phân quyền đều do
 * IT Support thực hiện; trang này chỉ gửi yêu cầu vào hàng đợi của IT.
 */
export default function SupportRequestPage() {
  const [kind, setKind] = useState<Kind>("FORGOT_PASSWORD");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [isSupplier, setIsSupplier] = useState(true);
  const [mst, setMst] = useState("");
  const [vendorCode, setVendorCode] = useState("");
  const [message, setMessage] = useState("");
  const [done, setDone] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const supplierFields = kind === "NO_ACCOUNT" || isSupplier;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api<{ message: string }>("/api/support-requests", {
        body: {
          category: kind,
          contactName,
          contactEmail,
          phone,
          message,
          ...(supplierFields ? { mst, vendorCode } : {}),
        },
      });
      setDone(r.message);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <div className="auth-box" style={{ maxWidth: 480 }}>
        <div className="auth-title">
          <h1>Hỗ trợ tài khoản</h1>
          <p className="muted">Cấp tài khoản, đặt lại mật khẩu và phân quyền do IT Support thực hiện.</p>
        </div>
        <div className="card">
          {done ? (
            <>
              <Alert kind="success">{done}</Alert>
              <p className="muted">Vì lý do bảo mật, IT Support chỉ gửi thông tin đăng nhập về email đã đăng ký trên hệ thống.</p>
              <Link className="btn" href="/login">
                Quay lại đăng nhập
              </Link>
            </>
          ) : (
            <form onSubmit={submit}>
              <div className="tabs">
                {KINDS.map((k) => (
                  <button type="button" key={k.id} className={kind === k.id ? "active" : ""} onClick={() => setKind(k.id)}>
                    {k.label}
                  </button>
                ))}
              </div>
              <p className="muted">{KINDS.find((k) => k.id === kind)!.hint}</p>
              <Alert kind="error">{error}</Alert>

              <div className="field">
                <label htmlFor="name">Họ tên người liên hệ</label>
                <input id="name" value={contactName} onChange={(e) => setContactName(e.target.value)} required />
              </div>
              <div className="field">
                <label htmlFor="email">Email liên hệ</label>
                <input id="email" type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} required />
              </div>
              <div className="field">
                <label htmlFor="phone">Số điện thoại</label>
                <input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>

              {kind !== "NO_ACCOUNT" && (
                <div className="field">
                  <label className="row" style={{ fontWeight: 400 }}>
                    <input type="checkbox" checked={isSupplier} onChange={(e) => setIsSupplier(e.target.checked)} style={{ width: "auto" }} />
                    Tôi là nhà cung cấp
                  </label>
                </div>
              )}
              {supplierFields && (
                <div className="grid grid-2" style={{ gap: 12 }}>
                  <div className="field">
                    <label htmlFor="mst">Mã số thuế (MST)</label>
                    <input id="mst" value={mst} onChange={(e) => setMst(e.target.value.trim())} placeholder="0101234567" required={kind === "NO_ACCOUNT"} />
                  </div>
                  <div className="field">
                    <label htmlFor="vendor">Mã vendor</label>
                    <input id="vendor" value={vendorCode} onChange={(e) => setVendorCode(e.target.value.trim())} placeholder="V100001" required={kind === "NO_ACCOUNT"} />
                    <div className="hint">Có trên đơn hàng (PO) hoặc hợp đồng.</div>
                  </div>
                </div>
              )}
              <div className="field">
                <label htmlFor="msg">Mô tả</label>
                <textarea id="msg" value={message} onChange={(e) => setMessage(e.target.value)} />
              </div>

              <button className="btn" style={{ width: "100%", justifyContent: "center" }} disabled={busy}>
                {busy ? "Đang gửi…" : "Gửi yêu cầu cho IT Support"}
              </button>
              <p style={{ marginTop: 14, textAlign: "center" }}>
                <Link href="/login">← Quay lại đăng nhập</Link>
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
