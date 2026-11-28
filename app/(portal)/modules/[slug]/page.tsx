"use client";

import Link from "next/link";
import { notFound, useParams } from "next/navigation";
import { useSession } from "@/components/session";
import { NoAccess } from "@/components/ui";
import { MODULES } from "@/lib/catalog";

export default function ModulePage() {
  const { slug } = useParams<{ slug: string }>();
  const { can } = useSession();
  const mod = MODULES.find((m) => m.slug === slug);
  if (!mod) notFound();

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{mod.name}</h1>
          <p>Module nghiệp vụ</p>
        </div>
      </div>
      {!can(mod.permission) ? (
        <NoAccess permission={mod.permission} />
      ) : (
        <div className="card">
          <h2>Module đang được xây dựng</h2>
          <p className="muted">
            Bản demo chưa có dữ liệu chi tiết cho {mod.name.toLowerCase()} (dữ liệu này đồng bộ từ SAP). Các yêu cầu cần phê duyệt của nghiệp vụ này
            được tạo ở mục <Link href="/approvals">Phê duyệt</Link>.
          </p>
        </div>
      )}
    </>
  );
}
