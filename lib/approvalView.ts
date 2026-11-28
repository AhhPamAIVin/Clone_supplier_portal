import { approverIssues } from "./approvalChecks";
import { currentStep } from "./rules";
import type { ApprovalRequest, DB } from "./types";

export function personOf(db: DB, id: string) {
  const u = db.users.find((x) => x.id === id);
  if (!u) return { id, name: "(không tồn tại)", email: "" };
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    title: u.title,
    companyCode: u.companyCode,
    vendorCode: u.vendorCode,
    categories: u.categories,
  };
}

/** Gắn thông tin công ty, NCC, người tạo, approver để client hiển thị "ai là người duyệt tiếp theo". */
export function approvalView(db: DB, a: ApprovalRequest) {
  const step = currentStep(a);
  const company = db.companies.find((c) => c.code === a.companyCode);
  const vendor = db.vendors.find((v) => v.code === a.vendorCode);
  return {
    ...a,
    typeName: db.workflows.find((w) => w.type === a.type)?.name ?? a.type,
    companyName: company?.shortName ?? a.companyCode,
    vendorName: vendor?.name,
    vendorCategory: vendor?.category,
    creator: personOf(db, a.createdBy),
    steps: a.steps.map((s) => ({ ...s, approver: personOf(db, s.approverId) })),
    nextApprover: step ? { level: step.level, label: step.label, ...personOf(db, step.approverId) } : null,
    issues: approverIssues(db, a),
  };
}
