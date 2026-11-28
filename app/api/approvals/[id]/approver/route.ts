import { approvalView } from "@/lib/approvalView";
import { mutate } from "@/lib/db";
import { assertEligible } from "@/lib/rules";
import { audit, HttpError, readJson, requirePermission, requireSession, run } from "@/lib/server";

/**
 * IT Support sửa approver khi user chọn sai.
 * Body: { level, approverId, reason }. Chỉ sửa được cấp chưa có quyết định.
 */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return run(async () => {
    const { id } = await ctx.params;
    const body = await readJson<{ level?: number; approverId?: string; reason?: string }>(req);
    const { user: actor } = await requireSession();

    return mutate((db) => {
      const me = db.users.find((u) => u.id === actor.id)!;
      requirePermission(db, me, "admin.workflow");
      const a = db.approvals.find((x) => x.id === id);
      if (!a) throw new HttpError(404, "Không tìm thấy yêu cầu");
      if (a.status !== "PENDING") throw new HttpError(400, "Yêu cầu đã kết thúc, không thể đổi approver");
      const step = a.steps.find((s) => s.level === Number(body.level));
      if (!step) throw new HttpError(400, "Cấp duyệt không tồn tại");
      if (step.status === "APPROVED" || step.status === "REJECTED") throw new HttpError(400, "Cấp này đã có quyết định");
      if (!body.approverId) throw new HttpError(400, "Chọn approver mới");
      if (body.approverId === step.approverId) throw new HttpError(400, "Approver mới trùng approver hiện tại");
      if (body.approverId === a.createdBy) throw new HttpError(400, "Không thể chọn người tạo làm approver");
      assertEligible(db, a.type, step.level, a.companyCode, body.approverId);

      const oldName = db.users.find((u) => u.id === step.approverId)?.email ?? step.approverId;
      const newName = db.users.find((u) => u.id === body.approverId)?.email ?? body.approverId;
      step.approverId = body.approverId;
      audit(db, me.id, "approval.change_approver", a.code, `Cấp ${step.level}: ${oldName} → ${newName}${body.reason ? ` (${body.reason})` : ""}`);
      return {
        approval: approvalView(db, a),
        message: `Đã đổi approver cấp ${step.level} sang ${newName}. Hãy thông báo cho người tạo yêu cầu.`,
      };
    });
  });
}
