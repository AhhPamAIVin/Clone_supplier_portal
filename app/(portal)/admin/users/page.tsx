"use client";

import { useSession } from "@/components/session";
import { NoAccess } from "@/components/ui";
import UserManager from "@/components/UserManager";

export default function AdminUsersPage() {
  const { can } = useSession();
  if (!can("admin.users")) return <NoAccess permission="admin.users" />;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Tài khoản & phân quyền</h1>
          <p>Tra cứu tài khoản, gán role để cấp quyền vào chức năng, khóa/mở khóa và gửi link đặt lại mật khẩu.</p>
        </div>
      </div>
      <UserManager mode="admin" />
    </>
  );
}
