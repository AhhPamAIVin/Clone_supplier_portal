import { requireSession, run } from "@/lib/server";

/**
 * Danh sách tập đoàn và công ty thành viên.
 * CBNV nội bộ nhận thêm danh sách NCC theo công ty và số liệu tổng hợp;
 * NCC chỉ nhận thông tin cơ bản (không được thấy NCC khác hay số liệu nội bộ).
 */
export async function GET() {
  return run(async () => {
    const { user, db } = await requireSession();
    const internal = user.accountType === "CBNV";
    return {
      companies: db.companies.map((c) => {
        const base = { code: c.code, sapCode: c.sapCode, shortName: c.shortName, name: c.name, sector: c.sector, isHolding: c.isHolding, address: c.address };
        if (!internal) return base;
        const reqs = db.approvals.filter((a) => a.companyCode === c.code);
        return {
          ...base,
          categories: c.categories,
          vendors: db.vendors
            .filter((v) => v.companies.includes(c.code))
            .map((v) => ({ code: v.code, shortName: v.shortName, category: v.category, status: v.status })),
          stats: {
            staff: db.users.filter((u) => u.companyCode === c.code).length,
            staffWithoutRole: db.users.filter((u) => u.companyCode === c.code && u.roles.length === 0).length,
            vendors: db.vendors.filter((v) => v.companies.includes(c.code)).length,
            pending: reqs.filter((a) => a.status === "PENDING").length,
            approved: reqs.filter((a) => a.status === "APPROVED").length,
            rejected: reqs.filter((a) => a.status === "REJECTED").length,
            pendingAmount: reqs.filter((a) => a.status === "PENDING").reduce((s, a) => s + a.amount, 0),
          },
        };
      }),
    };
  });
}
