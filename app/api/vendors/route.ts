import { requirePermission, requireSession, run } from "@/lib/server";

/**
 * Tra cứu vendor master (dữ liệu SAP) kèm tài khoản admin NCC trên portal.
 * Query: ?q= (tên/mã/MST/ngành hàng), ?mst=&code= (khớp chính xác), ?company=VHM, ?category=.
 */
export async function GET(req: Request) {
  return run(async () => {
    const { user, db } = await requireSession();
    requirePermission(db, user, "admin.vendors");

    const params = new URL(req.url).searchParams;
    const q = params.get("q")?.trim().toLowerCase();
    const mst = params.get("mst")?.trim();
    const code = params.get("code")?.trim().toUpperCase();
    const company = params.get("company");
    const category = params.get("category");

    const vendors = db.vendors
      .filter((v) => !mst || v.mst === mst)
      .filter((v) => !code || v.code === code)
      .filter((v) => !company || v.companies.includes(company))
      .filter((v) => !category || v.category === category)
      .filter((v) => !q || [v.code, v.mst, v.name, v.shortName, v.category].some((s) => s.toLowerCase().includes(q)))
      .map((v) => {
        const admin = db.users.find((u) => u.accountType === "NCC" && u.vendorCode === v.code);
        return {
          ...v,
          adminAccount: admin ? { id: admin.id, email: admin.email, status: admin.status } : null,
          staffCount: db.users.filter((u) => u.accountType === "NV" && u.vendorCode === v.code).length,
        };
      });
    return { vendors };
  });
}
