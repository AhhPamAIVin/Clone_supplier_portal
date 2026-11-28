import { requireSession, run } from "@/lib/server";
import type { OrgGroup, OrgNode } from "@/components/types";
import type { DB, User } from "@/lib/types";

const DEPARTMENT_ORDER = ["Khối Mua hàng Tập đoàn", "Ban Công nghệ thông tin", "Phòng Mua hàng", "Phòng Kế toán", "Kho vận"];

function buildGroup(db: DB, members: User[], meta: Omit<OrgGroup, "departments" | "headcount">): OrgGroup {
  const companyName = (u: User) => db.companies.find((c) => c.code === u.companyCode)?.shortName ?? db.vendors.find((v) => v.code === u.vendorCode)?.shortName;
  const brief = (u: User) => ({ name: u.name, title: u.title, company: companyName(u) });
  const deptOf = (u: User) => u.department ?? (u.accountType === "CBNV" ? "Khác" : "Nhà cung cấp");

  const byDept = new Map<string, User[]>();
  for (const u of members) byDept.set(deptOf(u), [...(byDept.get(deptOf(u)) ?? []), u]);

  const departments = [...byDept.entries()]
    .sort(([a], [b]) => {
      const ia = DEPARTMENT_ORDER.indexOf(a), ib = DEPARTMENT_ORDER.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
    })
    .map(([name, users]) => {
      const ids = new Set(users.map((u) => u.id));
      const nodes = new Map<string, OrgNode>(
        users.map((u) => [
          u.id,
          {
            id: u.id,
            name: u.name,
            email: u.email,
            title: u.title,
            roles: u.roles,
            categories: u.categories,
            status: u.status,
            children: [],
          },
        ]),
      );
      const roots: OrgNode[] = [];
      for (const u of users) {
        const node = nodes.get(u.id)!;
        const remote = db.users.filter((x) => x.managerId === u.id && !ids.has(x.id) && !x.system);
        if (remote.length) node.remoteReports = remote.map(brief);
        if (u.managerId && ids.has(u.managerId)) {
          nodes.get(u.managerId)!.children.push(node);
        } else {
          const manager = u.managerId ? db.users.find((x) => x.id === u.managerId) : undefined;
          if (manager) node.reportsTo = brief(manager);
          roots.push(node);
        }
      }
      // Người có cấp dưới lên trước.
      const sort = (list: OrgNode[]) => {
        list.sort((a, b) => b.children.length - a.children.length || a.name.localeCompare(b.name, "vi"));
        list.forEach((n) => sort(n.children));
      };
      sort(roots);
      return { name, headcount: users.length, roots };
    });

  return { ...meta, headcount: members.length, departments };
}

/**
 * Sơ đồ tổ chức.
 * - CBNV nội bộ: toàn bộ tập đoàn và các công ty thành viên (?company=VHM để lọc).
 * - Tài khoản NCC: chỉ cây tài khoản của NCC mình.
 */
export async function GET(req: Request) {
  return run(async () => {
    const { user, db } = await requireSession();

    if (user.accountType !== "CBNV") {
      const vendor = db.vendors.find((v) => v.code === user.vendorCode);
      if (!vendor) return { groups: [] };
      const members = db.users.filter((u) => u.vendorCode === vendor.code);
      return {
        groups: [buildGroup(db, members, { code: vendor.code, name: vendor.name, subtitle: `${vendor.code} · ${vendor.category}`, kind: "VENDOR" })],
      };
    }

    const company = new URL(req.url).searchParams.get("company");
    const groups = db.companies
      .filter((c) => !company || c.code === company)
      .map((c) =>
        buildGroup(
          db,
          db.users.filter((u) => u.companyCode === c.code && !u.system),
          { code: c.code, name: c.isHolding ? c.name : c.shortName, subtitle: `${c.sector} · Mã SAP ${c.sapCode}`, kind: "COMPANY" },
        ),
      );
    return { groups };
  });
}
