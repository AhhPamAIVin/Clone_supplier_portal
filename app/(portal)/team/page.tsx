"use client";

import { useSession } from "@/components/session";
import { NoAccess } from "@/components/ui";
import UserManager from "@/components/UserManager";

export default function TeamPage() {
  const { can, vendorName } = useSession();
  if (!can("team.manage")) return <NoAccess permission="team.manage" />;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Tài khoản nhân viên</h1>
          <p>Admin NCC tự quản lý tài khoản và phân quyền cho nhân viên của {vendorName ?? "NCC"}.</p>
        </div>
      </div>
      <UserManager mode="team" />
    </>
  );
}
