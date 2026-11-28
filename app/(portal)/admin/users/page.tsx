"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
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
          <p>
            IT Support là đầu mối duy nhất cấp tài khoản, reset mật khẩu và phân quyền cho mọi tài khoản: CBNV nội bộ, admin NCC và nhân viên NCC.
          </p>
        </div>
      </div>
      <Suspense>
        <WithQuery />
      </Suspense>
    </>
  );
}

function WithQuery() {
  const q = useSearchParams().get("q") ?? "";
  return <UserManager key={q} initialQuery={q} />;
}
