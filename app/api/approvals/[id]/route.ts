import { approvalView } from "@/lib/approvalView";
import { canViewApproval } from "@/lib/rules";
import { can, HttpError, requireSession, run } from "@/lib/server";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return run(async () => {
    const { id } = await ctx.params;
    const { user, db } = await requireSession();
    const a = db.approvals.find((x) => x.id === id || x.code === id.toUpperCase());
    if (!a || !canViewApproval(db, user, a)) throw new HttpError(404, "Không tìm thấy yêu cầu");
    return { approval: approvalView(db, a), canChangeApprover: can(db, user, "admin.workflow") };
  });
}
