"use client";

import Link from "next/link";
import { useState } from "react";
import { api, errorMessage } from "@/components/api";
import { Alert } from "@/components/ui";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/auth/login", { body: { email, password } });
      window.location.href = "/dashboard";
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <div className="auth-box">
        <div className="auth-title">
          <h1>Supplier Portal</h1>
          <p className="muted">Cổng làm việc với nhà cung cấp — bản demo</p>
        </div>
        <form className="card" onSubmit={submit}>
          <Alert kind="error">{error}</Alert>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="password">Mật khẩu</label>
            <input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          <button className="btn" style={{ width: "100%", justifyContent: "center" }} disabled={busy}>
            {busy ? "Đang đăng nhập…" : "Đăng nhập"}
          </button>
          <p style={{ marginTop: 14, textAlign: "center" }}>
            <Link href="/forgot-password">Quên mật khẩu, chưa có tài khoản? Gửi yêu cầu cho IT Support</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
