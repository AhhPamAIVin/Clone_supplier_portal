import { personOf } from "@/lib/approvalView";
import { companyOf, eligibleApprovers } from "@/lib/rules";
import { requireSession, run } from "@/lib/server";

/**
 * Định nghĩa luồng duyệt. Truyền ?company=VHM để nhận kèm danh sách approver hợp lệ
 * cho từng cấp của công ty đó.
 */
export async function GET(req: Request) {
  return run(async () => {
    const { db } = await requireSession();
    const companyCode = new URL(req.url).searchParams.get("company");
    if (companyCode) companyOf(db, companyCode);
    return {
      workflows: db.workflows.map((wf) => ({
        ...wf,
        levels: wf.levels.map((lv, i) => ({
          ...lv,
          level: i + 1,
          approvers: companyCode ? eligibleApprovers(db, wf.type, i + 1, companyCode).map((u) => personOf(db, u.id)) : [],
        })),
      })),
    };
  });
}
