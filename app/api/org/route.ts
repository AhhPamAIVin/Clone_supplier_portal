import { HttpError, requireSession, run } from "@/lib/server";
import type { OrgGroup, OrgNode, OrgPerson } from "@/components/types";
import type { DB, User } from "@/lib/types";

const DEPARTMENT_ORDER = ["Khối Mua hàng Tập đoàn", "Ban Công nghệ thông tin", "Phòng Mua hàng", "Phòng Kế toán", "Kho vận"];

const list = (v: string | null) =>
  v
    ?.split(",")
    .map((s) => s.trim())
    .filter(Boolean) ?? [];

interface Filters {
  q?: string;
  departments: string[];
  roles: string[];
  types: string[];
  categories: string[];
  status?: string;
  noRole: boolean;
}

function hasFilters(f: Filters) {
  return !!(f.q || f.departments.length || f.roles.length || f.types.length || f.categories.length || f.status || f.noRole);
}

function matches(u: User, f: Filters): boolean {
  if (f.q && ![u.name, u.email, u.title ?? "", u.department ?? "", ...(u.categories ?? []), ...u.roles].some((s) => s.toLowerCase().includes(f.q!))) return false;
  if (f.departments.length && !f.departments.includes(u.department ?? "")) return false;
  if (f.roles.length && !u.roles.some((r) => f.roles.includes(r))) return false;
  if (f.types.length && !f.types.includes(u.accountType)) return false;
  if (f.categories.length && !(u.categories ?? []).some((c) => f.categories.includes(c))) return false;
  if (f.status && u.status !== f.status) return false;
  if (f.noRole && u.roles.length) return false;
  return true;
}

function groupLabel(db: DB, u: User) {
  return db.companies.find((c) => c.code === u.companyCode)?.shortName ?? db.vendors.find((v) => v.code === u.vendorCode)?.shortName;
}

function buildTree(db: DB, members: User[], matched: Set<string>, meta: Omit<OrgGroup, "departments" | "headcount" | "matched">): OrgGroup {
  const brief = (u: User) => ({ name: u.name, title: u.title, company: groupLabel(db, u) });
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
            department: u.department,
            accountType: u.accountType,
            managerId: u.managerId,
            roles: u.roles,
            categories: u.categories,
            status: u.status,
            matched: matched.has(u.id),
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
      const sort = (l: OrgNode[]) => {
        l.sort((a, b) => b.children.length - a.children.length || a.name.localeCompare(b.name, "vi"));
        l.forEach((n) => sort(n.children));
      };
      sort(roots);
      return { name, headcount: users.length, roots };
    });

  return { ...meta, headcount: members.length, matched: members.filter((u) => matched.has(u.id)).length, departments };
}

function toPerson(db: DB, u: User): OrgPerson {
  const manager = u.managerId ? db.users.find((x) => x.id === u.managerId) : undefined;
  // Chuỗi quản lý từ cấp cao nhất xuống người này.
  const chain: string[] = [];
  for (let cur = manager, guard = 0; cur && guard < 20; guard++) {
    chain.unshift(cur.name);
    cur = cur.managerId ? db.users.find((x) => x.id === cur!.managerId) : undefined;
  }
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    title: u.title,
    department: u.department,
    accountType: u.accountType,
    companyCode: u.companyCode,
    vendorCode: u.vendorCode,
    group: groupLabel(db, u),
    roles: u.roles,
    categories: u.categories,
    status: u.status,
    managerId: u.managerId,
    managerName: manager?.name,
    managerEmail: manager?.email,
    directReports: db.users.filter((x) => x.managerId === u.id).length,
    level: chain.length,
    path: [...chain, u.name],
  };
}

/**
 * Sơ đồ tổ chức (đăng nhập hoặc API key).
 *
 * Phạm vi:
 *   scope=internal (mặc định) | vendors | all     — tập đoàn & công ty thành viên / các NCC / cả hai
 *   company=VHM,VFS                                — lọc công ty (nội bộ)
 *   vendor=V100001,V100002                         — lọc NCC (ngầm bật nhóm NCC)
 *   includeSystem=1                                — kèm tài khoản kỹ thuật (admin hệ thống, API)
 * Lọc người (kết hợp AND, mỗi tham số nhận nhiều giá trị cách nhau dấu phẩy):
 *   q, department, role, type=CBNV|NCC|NV, category (ngành hàng buyer phụ trách), status=ACTIVE|LOCKED, noRole=1
 * Định dạng:
 *   format=tree (mặc định): công ty → phòng ban → cây báo cáo. Khi có lọc, giữ thêm cấp trên của người khớp
 *     để cây không bị đứt (node có matched=false); ancestors=0 để bỏ.
 *   format=flat: danh sách phẳng, mỗi người kèm quản lý trực tiếp, số cấp dưới, chuỗi báo cáo (path).
 *
 * Tài khoản NCC chỉ xem được cây của NCC mình (các tham số phạm vi bị bỏ qua).
 */
export async function GET(req: Request) {
  return run(async () => {
    const { user, db } = await requireSession();
    const p = new URL(req.url).searchParams;
    const format = p.get("format") ?? "tree";
    if (format !== "tree" && format !== "flat") throw new HttpError(400, "format phải là tree hoặc flat");

    const filters: Filters = {
      q: p.get("q")?.trim().toLowerCase() || undefined,
      departments: list(p.get("department")),
      roles: list(p.get("role")),
      types: list(p.get("type")).map((t) => t.toUpperCase()),
      categories: list(p.get("category")),
      status: p.get("status")?.toUpperCase() || undefined,
      noRole: p.get("noRole") === "1",
    };
    const keepAncestors = p.get("ancestors") !== "0";
    const includeSystem = p.get("includeSystem") === "1";

    // Xác định các nhóm (công ty / NCC) được xem.
    type Group = { members: User[]; meta: Omit<OrgGroup, "departments" | "headcount" | "matched"> };
    const groups: Group[] = [];
    const vendorGroup = (code: string): Group | null => {
      const v = db.vendors.find((x) => x.code === code);
      const members = db.users.filter((u) => u.vendorCode === code);
      return v && members.length ? { members, meta: { code: v.code, name: v.name, subtitle: `${v.code} · ${v.category}`, kind: "VENDOR" } } : null;
    };

    if (user.accountType !== "CBNV") {
      const g = user.vendorCode ? vendorGroup(user.vendorCode) : null;
      if (g) groups.push(g);
    } else {
      const companies = list(p.get("company")).map((c) => c.toUpperCase());
      const vendors = list(p.get("vendor")).map((v) => v.toUpperCase());
      const scope = p.get("scope") ?? (vendors.length ? "all" : "internal");
      if (!["internal", "vendors", "all"].includes(scope)) throw new HttpError(400, "scope phải là internal, vendors hoặc all");
      if (scope !== "vendors") {
        for (const c of db.companies) {
          if (companies.length && !companies.includes(c.code)) continue;
          groups.push({
            members: db.users.filter((u) => u.companyCode === c.code && (includeSystem || !u.system)),
            meta: { code: c.code, name: c.isHolding ? c.name : c.shortName, subtitle: `${c.sector} · Mã SAP ${c.sapCode}`, kind: "COMPANY" },
          });
        }
      }
      if (scope !== "internal") {
        for (const v of db.vendors) {
          if (vendors.length && !vendors.includes(v.code)) continue;
          const g = vendorGroup(v.code);
          if (g) groups.push(g);
        }
      }
    }

    const filtering = hasFilters(filters);
    const matchedIds = new Set(groups.flatMap((g) => g.members.filter((u) => matches(u, filters)).map((u) => u.id)));
    const allPeople = groups.flatMap((g) => g.members);
    const summary = {
      groups: groups.length,
      people: allPeople.length,
      matched: matchedIds.size,
      noRole: allPeople.filter((u) => !u.roles.length).length,
      locked: allPeople.filter((u) => u.status !== "ACTIVE").length,
    };
    const applied = { format, ...Object.fromEntries([...p.entries()].filter(([k]) => k !== "format")) };

    if (format === "flat") {
      const people = allPeople
        .filter((u) => matchedIds.has(u.id))
        .map((u) => toPerson(db, u))
        .sort((a, b) => (a.group ?? "").localeCompare(b.group ?? "", "vi") || a.level - b.level || a.name.localeCompare(b.name, "vi"));
      return { filters: applied, summary, people };
    }

    const trees = groups
      .map((g) => {
        let members = g.members;
        if (filtering) {
          const keep = new Set(g.members.filter((u) => matchedIds.has(u.id)).map((u) => u.id));
          if (!keep.size) return null;
          if (keepAncestors) {
            const inGroup = new Map(g.members.map((u) => [u.id, u]));
            for (const id of [...keep]) {
              for (let cur = inGroup.get(id), guard = 0; cur?.managerId && guard < 20; guard++) {
                const m = inGroup.get(cur.managerId);
                if (!m) break;
                keep.add(m.id);
                cur = m;
              }
            }
          }
          members = g.members.filter((u) => keep.has(u.id));
        }
        return buildTree(db, members, filtering ? matchedIds : new Set(members.map((u) => u.id)), g.meta);
      })
      .filter((g): g is OrgGroup => !!g);

    return { filters: applied, summary, groups: trees };
  });
}
