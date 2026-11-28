import { eligibleApprovers, workflowOf } from "./rules";
import type { ApprovalRequest, DB, User } from "./types";

export interface ApproverIssue {
  level: number;
  label: string;
  kind: "WRONG_CATEGORY" | "APPROVER_LOCKED" | "APPROVER_MISSING";
  message: string;
  current: { id: string; name: string; email: string } | null;
  suggestions: { id: string; name: string; email: string; title?: string; categories?: string[] }[];
}

const brief = (u: User) => ({ id: u.id, name: u.name, email: u.email, title: u.title, categories: u.categories });

/**
 * Phát hiện người duyệt có vấn đề ở các cấp chưa có quyết định của một yêu cầu đang chờ:
 * - WRONG_CATEGORY: cấp "Buyer phụ trách ngành hàng" nhưng buyer được chọn không phụ trách ngành hàng của NCC.
 * - APPROVER_LOCKED / APPROVER_MISSING: người duyệt bị khóa hoặc không còn tồn tại.
 * Kèm đề xuất người thay thế hợp lệ (cùng công ty, đúng role, ưu tiên đúng ngành hàng).
 * Luật cố định, không phỏng đoán — IT Support và AI agent dùng chung kết quả này.
 */
export function approverIssues(db: DB, a: ApprovalRequest): ApproverIssue[] {
  if (a.status !== "PENDING") return [];
  const wf = workflowOf(db, a.type);
  const category = db.vendors.find((v) => v.code === a.vendorCode)?.category;
  const issues: ApproverIssue[] = [];

  for (const step of a.steps) {
    if (step.status === "APPROVED" || step.status === "REJECTED") continue;
    const lv = wf.levels[step.level - 1];
    const approver = db.users.find((u) => u.id === step.approverId);
    const eligible = eligibleApprovers(db, a.type, step.level, a.companyCode).filter((u) => u.id !== a.createdBy && u.id !== step.approverId);
    const isBuyerLevel = lv?.roles.includes("BUYER");
    const inCharge = (u: User) => !!category && !!u.categories?.includes(category);
    const ranked = isBuyerLevel && category ? [...eligible.filter(inCharge), ...eligible.filter((u) => !inCharge(u))] : eligible;
    const current = approver ? { id: approver.id, name: approver.name, email: approver.email } : null;

    if (!approver) {
      issues.push({ level: step.level, label: step.label, kind: "APPROVER_MISSING", message: "Người duyệt không còn tồn tại trên hệ thống.", current, suggestions: ranked.map(brief) });
    } else if (approver.status !== "ACTIVE") {
      issues.push({
        level: step.level,
        label: step.label,
        kind: "APPROVER_LOCKED",
        message: `${approver.name} đang bị khóa tài khoản — yêu cầu sẽ bị treo ở cấp này.`,
        current,
        suggestions: ranked.map(brief),
      });
    } else if (isBuyerLevel && category && approver.categories && !approver.categories.includes(category)) {
      const right = eligible.filter(inCharge);
      issues.push({
        level: step.level,
        label: step.label,
        kind: "WRONG_CATEGORY",
        message: `${approver.name} không phụ trách ngành hàng "${category}" (phụ trách: ${approver.categories.join(", ")}).`,
        current,
        suggestions: right.map(brief),
      });
    }
  }
  return issues;
}
