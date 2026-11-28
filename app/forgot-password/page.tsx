"use client";

import Link from "next/link";
import { useState } from "react";
import { api, errorMessage } from "@/components/api";
import { Alert } from "@/components/ui";

type Result = { status: string; message: string; maskedEmail?: string };

export default function ForgotPasswordPage() {
  const [mode, setMode] = useState<"vendor" | "email">("vendor");
  const [email, setEmail] = useState("");
  const [mst, setMst] = useState("");
  const [vendorCode, setVendorCode] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setResult(null);
    try {
      setResult(await api<Result>("/api/auth/forgot", { body: mode === "email" ? { email } : { mst, vendorCode } }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const resultKind = result?.status === "SENT" ? "success" : result?.status === "NOT_FOUND" ? "error" : "warn";

  return (
    <div className="auth">
      <div className="auth-box">
        <div className="auth-title">
          <h1>Khôi phục tài khoản</h1>
          <p className="muted">Lấy lại email đăng nhập hoặc đặt lại mật khẩu</p>
        </div>
        <form className="card" onSubmit={submit}>
          <div className="tabs">
            <button type="button" className={mode === "vendor" ? "active" : ""} onClick={() => setMode("vendor")}>
              Theo MST + mã vendor
            </button>
            <button type="button" className={mode === "email" ? "active" : ""} onClick={() => setMode("email")}>
              Theo email
            </button>
          </div>

          <Alert kind="error">{error}</Alert>
          {result && <Alert kind={resultKind}>{result.message}</Alert>}

          {mode === "vendor" ? (
            <>
              <p className="muted">Dành cho nhà cung cấp quên email admin. Mỗi NCC có đúng 1 email admin.</p>
              <div className="field">
                <label htmlFor="mst">Mã số thuế (MST)</label>
                <input id="mst" value={mst} onChange={(e) => setMst(e.target.value)} placeholder="0101234567" required />
              </div>
              <div className="field">
                <label htmlFor="vendor">Mã vendor</label>
                <input id="vendor" value={vendorCode} onChange={(e) => setVendorCode(e.target.value)} placeholder="V100001" required />
                <div className="hint">Mã vendor có trên đơn hàng (PO) hoặc hợp đồng với doanh nghiệp.</div>
              </div>
            </>
          ) : (
            <div className="field">
              <label htmlFor="email">Email đăng nhập</label>
              <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
          )}

          <button className="btn" style={{ width: "100%", justifyContent: "center" }} disabled={busy}>
            {busy ? "Đang xử lý…" : "Gửi yêu cầu"}
          </button>
          <p style={{ marginTop: 14, textAlign: "center" }}>
            <Link href="/login">← Quay lại đăng nhập</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
