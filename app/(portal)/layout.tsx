import { redirect } from "next/navigation";
import { SessionProvider } from "@/components/session";
import Sidebar from "@/components/Sidebar";
import { getSession } from "@/lib/auth";
import { storageMode } from "@/lib/db";
import { can, permissionsOf, toPublic } from "@/lib/server";

export const dynamic = "force-dynamic";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const { user, db } = session;
  const vendor = db.vendors.find((v) => v.code === user.vendorCode);

  return (
    <SessionProvider
      value={{
        user: toPublic(user),
        permissions: permissionsOf(db, user),
        vendorName: vendor?.name,
        vendorCompanies: vendor?.companies ?? [],
        vendorCategory: vendor?.category,
        companyName: db.companies.find((c) => c.code === user.companyCode)?.shortName,
        companies: db.companies.map((c) => ({ code: c.code, shortName: c.shortName, sector: c.sector, isHolding: c.isHolding })),
        storage: storageMode(),
        openTickets: can(db, user, "admin.users") ? (db.tickets ?? []).filter((t) => t.status === "OPEN").length : 0,
      }}
    >
      <div className="shell">
        <Sidebar />
        <main className="main">{children}</main>
      </div>
    </SessionProvider>
  );
}
