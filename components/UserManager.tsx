"use client";

import { useCallback, useEffect, useState } from "react";
import { ACCOUNT_TYPE_LABELS, formatDate } from "@/lib/catalog";
import type { PublicUser, Role } from "@/lib/types";
import { api, errorMessage } from "./api";
import { useSession } from "./session";
import { Alert, DemoLink, Modal, StatusBadge } from "./ui";

type Row = PublicUser & { manageable: boolean };

/** Quản lý tài khoản. mode="team": admin NCC quản lý nhân viên; mode="admin": IT Support quản lý toàn hệ thống. */
export default function UserManager({ mode }: { mode: "team" | "admin" }) {
  const { user: me, companies, companyLabel } = useSession();
  const [users, setUsers] = useState<Row[] | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [q, setQ] = useState("");
  const [company, setCompany] = useState("");
  const [type, setType] = useState("");
  const [role, setRole] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [demoLink, setDemoLink] = useState<string>();
  const [editing, setEditing] = useState<Row | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(() => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (company) p.set("company", company);
    if (type) p.set("type", type);
    if (role === "__none") p.set("noRole", "1");
    else if (role) p.set("role", role);
    api<{ users: Row[] }>(`/api/users?${p}`)
      .then((r) => setUsers(r.users))
      .catch((e) => setError(errorMessage(e)));
  }, [q, company, type, role]);

  useEffect(load, [load]);
  useEffect(() => {
    api<{ roles: Role[] }>("/api/roles").then((r) => setRoles(r.roles));
  }, []);

  function flash(message: string, link?: string) {
    setError("");
    setNotice(message);
    setDemoLink(link);
  }

  async function toggleLock(u: Row) {
    try {
      await api(`/api/users/${u.id}`, { method: "PATCH", body: { status: u.status === "ACTIVE" ? "LOCKED" : "ACTIVE" } });
      flash(`${u.status === "ACTIVE" ? "Đã khóa" : "Đã mở khóa"} tài khoản ${u.email}.`);
      load();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function sendReset(u: Row) {
    try {
      const r = await api<{ message: string; demoResetLink?: string }>(`/api/users/${u.id}/reset-password`, { method: "POST" });
      flash(r.message, r.demoResetLink);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <>
      <div className="filters">
        <input placeholder="Tìm theo email, tên, mã vendor…" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 260 }} />
        {mode === "admin" && (
          <>
            <select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">Mọi loại tài khoản</option>
              <option value="CBNV">CBNV nội bộ</option>
              <option value="NCC">Admin NCC</option>
              <option value="NV">Nhân viên NCC</option>
            </select>
            <select value={company} onChange={(e) => setCompany(e.target.value)}>
              <option value="">Mọi công ty</option>
              {companies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.shortName}
                </option>
              ))}
            </select>
          </>
        )}
        <select value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">Mọi role</option>
          <option value="__none">⚠ Chưa có role</option>
          {roles
            .filter((r) => mode === "admin" || r.scope === "SUPPLIER")
            .map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
        </select>
        <span className="spacer" />
        {users && (
          <span className="muted" style={{ alignSelf: "center" }}>
            {users.length} tài khoản
          </span>
        )}
        <button className="btn" onClick={() => setCreating(true)}>
          + {mode === "team" ? "Thêm nhân viên" : "Tạo tài khoản"}
        </button>
      </div>

      <Alert kind="error">{error}</Alert>
      <Alert kind="success">{notice}</Alert>
      <DemoLink link={demoLink} />

      <div className="card table-wrap" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr>
              <th>Người dùng</th>
              <th>Loại</th>
              {mode === "admin" && <th>Công ty / NCC</th>}
              <th>Role</th>
              <th>Trạng thái</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {users === null && (
              <tr>
                <td colSpan={6} className="muted">
                  Đang tải…
                </td>
              </tr>
            )}
            {users?.map((u) => (
              <tr key={u.id}>
                <td>
                  <strong>{u.name}</strong>
                  {u.id === me.id && <span className="badge blue" style={{ marginLeft: 6 }}>Bạn</span>}
                  <div className="muted">{u.email}</div>
                  {(u.title || u.department) && <div style={{ fontSize: 13 }}>{[u.title, u.department].filter(Boolean).join(" · ")}</div>}
                  <div className="muted" style={{ fontSize: 12 }}>
                    Tạo: {formatDate(u.createdAt)} · Đăng nhập gần nhất: {u.lastLoginAt ? formatDate(u.lastLoginAt) : "chưa"}
                  </div>
                </td>
                <td>{ACCOUNT_TYPE_LABELS[u.accountType]}</td>
                {mode === "admin" && (
                  <td>
                    {u.companyCode ? companyLabel(u.companyCode) : u.vendorCode ?? "—"}
                    {u.categories?.length ? (
                      <div style={{ marginTop: 4 }}>
                        {u.categories.map((c) => (
                          <span key={c} className="tag">
                            {c}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </td>
                )}
                <td>
                  {u.roles.length ? (
                    u.roles.map((r) => (
                      <span key={r} className="badge blue" style={{ margin: "0 4px 4px 0" }}>
                        {r}
                      </span>
                    ))
                  ) : (
                    <span className="badge amber">Chưa có role</span>
                  )}
                </td>
                <td>
                  <StatusBadge status={u.status} />
                </td>
                <td className="num">
                  {u.manageable && (
                    <div className="row" style={{ justifyContent: "flex-end" }}>
                      <button className="btn secondary small" onClick={() => setEditing(u)}>
                        Phân quyền
                      </button>
                      <button className="btn secondary small" onClick={() => sendReset(u)}>
                        Reset mật khẩu
                      </button>
                      {u.id !== me.id && (
                        <button className="btn secondary small" onClick={() => toggleLock(u)}>
                          {u.status === "ACTIVE" ? "Khóa" : "Mở khóa"}
                        </button>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <RoleEditor
          user={editing}
          roles={roles}
          mode={mode}
          onClose={() => setEditing(null)}
          onSaved={(msg) => {
            setEditing(null);
            flash(msg);
            load();
          }}
        />
      )}
      {creating && (
        <CreateUser
          mode={mode}
          roles={roles}
          onClose={() => setCreating(false)}
          onCreated={(msg, link) => {
            setCreating(false);
            flash(msg, link);
            load();
          }}
        />
      )}
    </>
  );
}

function assignableRoles(roles: Role[], accountType: string, mode: "team" | "admin") {
  const scope = accountType === "CBNV" ? "INTERNAL" : "SUPPLIER";
  return roles.filter((r) => r.scope === scope && (r.id !== "SUPPLIER_ADMIN" || (mode === "admin" && accountType === "NCC")));
}

function RoleChecks({ options, value, onChange }: { options: Role[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="checks">
      {options.map((r) => (
        <label key={r.id}>
          <input
            type="checkbox"
            checked={value.includes(r.id)}
            onChange={(e) => onChange(e.target.checked ? [...value, r.id] : value.filter((x) => x !== r.id))}
          />
          <span>
            <strong>{r.name}</strong> <code>{r.id}</code>
            <div className="hint">{r.description}</div>
          </span>
        </label>
      ))}
    </div>
  );
}

function RoleEditor({
  user,
  roles,
  mode,
  onClose,
  onSaved,
}: {
  user: Row;
  roles: Role[];
  mode: "team" | "admin";
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [value, setValue] = useState<string[]>(user.roles);
  const [error, setError] = useState("");

  async function save() {
    try {
      await api(`/api/users/${user.id}`, { method: "PATCH", body: { roles: value } });
      onSaved(`Đã cập nhật role cho ${user.email}. Người dùng cần tải lại trang để thấy quyền mới.`);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <Modal title={`Phân quyền: ${user.name}`} onClose={onClose}>
      <p className="muted">
        {user.email} · {ACCOUNT_TYPE_LABELS[user.accountType]}
      </p>
      <Alert kind="error">{error}</Alert>
      <RoleChecks options={assignableRoles(roles, user.accountType, mode)} value={value} onChange={setValue} />
      <div className="row" style={{ marginTop: 16 }}>
        <span className="spacer" />
        <button className="btn secondary" onClick={onClose}>
          Hủy
        </button>
        <button className="btn" onClick={save}>
          Lưu
        </button>
      </div>
    </Modal>
  );
}

function CreateUser({
  mode,
  roles,
  onClose,
  onCreated,
}: {
  mode: "team" | "admin";
  roles: Role[];
  onClose: () => void;
  onCreated: (msg: string, link?: string) => void;
}) {
  const [accountType, setAccountType] = useState(mode === "team" ? "NV" : "CBNV");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [vendorCode, setVendorCode] = useState("");
  const { companies } = useSession();
  const [companyCode, setCompanyCode] = useState(companies.find((c) => !c.isHolding)?.code ?? "");
  const [title, setTitle] = useState("");
  const [department, setDepartment] = useState("");
  const [value, setValue] = useState<string[]>([]);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const r = await api<{ message: string; demoResetLink?: string }>("/api/users", {
        body: {
          email,
          name,
          accountType,
          vendorCode: accountType === "NV" ? vendorCode : undefined,
          companyCode: accountType === "CBNV" ? companyCode : undefined,
          title,
          department,
          roles: value,
        },
      });
      onCreated(r.message, r.demoResetLink);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Modal title={mode === "team" ? "Thêm tài khoản nhân viên" : "Tạo tài khoản"} onClose={onClose}>
      <form onSubmit={submit}>
        <Alert kind="error">{error}</Alert>
        {mode === "admin" && (
          <div className="field">
            <label>Loại tài khoản</label>
            <select
              value={accountType}
              onChange={(e) => {
                setAccountType(e.target.value);
                setValue([]);
              }}
            >
              <option value="CBNV">CBNV nội bộ</option>
              <option value="NV">Nhân viên NCC</option>
            </select>
            <div className="hint">Tài khoản admin NCC được tạo từ dữ liệu SAP tại mục Vendor SAP.</div>
          </div>
        )}
        {mode === "admin" && accountType === "NV" && (
          <div className="field">
            <label>Mã vendor</label>
            <input value={vendorCode} onChange={(e) => setVendorCode(e.target.value)} placeholder="V100001" required />
          </div>
        )}
        {mode === "admin" && accountType === "CBNV" && (
          <div className="field">
            <label>Công ty</label>
            <select value={companyCode} onChange={(e) => setCompanyCode(e.target.value)}>
              {companies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.shortName} — {c.sector}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="field">
          <label>Họ tên</label>
          <input value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div className="grid grid-2" style={{ gap: 12 }}>
          <div className="field">
            <label>Chức danh</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="VD: Chuyên viên mua hàng" />
          </div>
          {accountType === "CBNV" && (
            <div className="field">
              <label>Phòng ban</label>
              <input value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="VD: Phòng Mua hàng" />
            </div>
          )}
        </div>
        <div className="field">
          <label>Email</label>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <div className="hint">Link đặt mật khẩu sẽ được gửi tới email này.</div>
        </div>
        <div className="field">
          <label>Role</label>
          <RoleChecks options={assignableRoles(roles, accountType, mode)} value={value} onChange={setValue} />
        </div>
        <div className="row">
          <span className="spacer" />
          <button type="button" className="btn secondary" onClick={onClose}>
            Hủy
          </button>
          <button className="btn">Tạo</button>
        </div>
      </form>
    </Modal>
  );
}
