"use client";

import Link from "next/link";
import { useState } from "react";
import { api, errorMessage } from "@/components/api";
import { Alert } from "@/components/ui";

export default function ResetForm({ token }: { token: string }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState(token ? "" : "Link không hợp lệ: thiếu token.");
  const [doneEmail, setDoneEmail] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) return setError("Mật khẩu nhập lại không khớp");
    setBusy(true);
    setError("");
    try {
      const res = await api<{ email: string }>("/api/auth/reset", { body: { token, password } });
      setDoneEmail(res.email);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <div className="auth-box">
        <div className="auth-title">
          <h1>Đặt mật khẩu mới</h1>
        </div>
        <div className="card">
          {doneEmail ? (
            <>
              <Alert kind="success">
                Đã đặt mật khẩu mới cho <strong>{doneEmail}</strong>.
              </Alert>
              <Link className="btn" href="/login">
                Đăng nhập
              </Link>
            </>
          ) : (
            <form onSubmit={submit}>
              <Alert kind="error">{error}</Alert>
              <div className="field">
                <label htmlFor="pw">Mật khẩu mới</label>
                <input id="pw" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
                <div className="hint">Tối thiểu 8 ký tự.</div>
              </div>
              <div className="field">
                <label htmlFor="pw2">Nhập lại mật khẩu</label>
                <input id="pw2" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
              </div>
              <button className="btn" style={{ width: "100%", justifyContent: "center" }} disabled={busy || !token}>
                {busy ? "Đang lưu…" : "Lưu mật khẩu"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
