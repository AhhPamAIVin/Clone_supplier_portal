import type { ApproverIssue } from "@/lib/approvalChecks";
import type { ApprovalRequest, ApprovalStep } from "@/lib/types";

export type { ApproverIssue };

export interface Person {
  id: string;
  name: string;
  email: string;
  title?: string;
  companyCode?: string;
  vendorCode?: string;
  categories?: string[];
}

export interface ApprovalView extends Omit<ApprovalRequest, "steps"> {
  typeName: string;
  companyName: string;
  vendorName?: string;
  vendorCategory?: string;
  creator: Person;
  steps: (ApprovalStep & { approver: Person })[];
  nextApprover: (Person & { level: number; label: string }) | null;
  issues: ApproverIssue[];
}

export interface WorkflowView {
  type: string;
  name: string;
  description: string;
  creators: ("SUPPLIER" | "INTERNAL")[];
  levels: { level: number; label: string; roles: string[]; scope: "COMPANY" | "GROUP"; approvers: Person[] }[];
}

export interface CompanyView {
  code: string;
  sapCode: string;
  shortName: string;
  name: string;
  sector: string;
  isHolding: boolean;
  address: string;
  categories?: string[];
  vendors?: { code: string; shortName: string; category: string; status: string }[];
  stats?: {
    staff: number;
    staffWithoutRole: number;
    vendors: number;
    pending: number;
    approved: number;
    rejected: number;
    pendingAmount: number;
  };
}

/** Hiển thị approver kèm chức danh và ngành hàng phụ trách (giúp user chọn đúng người). */
export function approverLabel(p: Person): string {
  const parts = [p.name];
  if (p.title) parts.push(p.title);
  if (p.categories?.length) parts.push(`phụ trách: ${p.categories.join(", ")}`);
  return parts.join(" — ");
}

export interface OrgNode {
  id: string;
  name: string;
  email: string;
  title?: string;
  department?: string;
  accountType: string;
  managerId?: string;
  /** false khi node chỉ được giữ lại làm cấp trên của người khớp bộ lọc. */
  matched: boolean;
  roles: string[];
  categories?: string[];
  status: string;
  /** Quản lý trực tiếp ở phòng ban / công ty khác (VD: trưởng phòng mua hàng báo cáo giám đốc mua hàng tập đoàn). */
  reportsTo?: { name: string; title?: string; company?: string };
  /** Những người ở phòng ban / công ty khác báo cáo cho người này. */
  remoteReports?: { name: string; title?: string; company?: string }[];
  children: OrgNode[];
}

export interface OrgGroup {
  code: string;
  name: string;
  subtitle: string;
  kind: "COMPANY" | "VENDOR";
  headcount: number;
  /** Số người khớp bộ lọc trong nhóm. */
  matched: number;
  departments: { name: string; headcount: number; roots: OrgNode[] }[];
}

/** Một người trong sơ đồ tổ chức dạng phẳng (GET /api/org?format=flat). */
export interface OrgPerson {
  id: string;
  name: string;
  email: string;
  title?: string;
  department?: string;
  accountType: string;
  companyCode?: string;
  vendorCode?: string;
  /** Tên công ty / NCC. */
  group?: string;
  roles: string[];
  categories?: string[];
  status: string;
  managerId?: string;
  managerName?: string;
  managerEmail?: string;
  directReports: number;
  /** Số cấp quản lý phía trên (0 = cấp cao nhất). */
  level: number;
  /** Chuỗi báo cáo từ cấp cao nhất tới người này. */
  path: string[];
}
