import { approvalView } from "@/lib/approvalView";
import { mutate } from "@/lib/db";
import { currentStep } from "@/lib/rules";
import { audit, HttpError, readJson, requirePermission, requireSession, run } from "@/lib/server";

/** Approver hiện tại duyệt hoặc từ chối. Body: { decision: "APPROVE" | "REJECT", comment? } */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return run(async () => {
    const { id } = await ctx.params;
    const body = await readJson<{ decision?: string; comment?: string }>(req);
    const { user: actor } = await requireSession();

    return mutate((db) => {
      const me = db.users.find((u) => u.id === actor.id)!;
      requirePermission(db, me, "approval.approve");
      const a = db.approvals.find((x) => x.id === id);
      if (!a) throw new HttpError(404, "Không tìm thấy yêu cầu");
      const step = currentStep(a);
      if (!step) throw new HttpError(400, "Yêu cầu đã kết thúc");
      if (step.approverId !== me.id) throw new HttpError(403, "Bạn không phải approver của cấp hiện tại");
      if (body.decision !== "APPROVE" && body.decision !== "REJECT") throw new HttpError(400, "decision phải là APPROVE hoặc REJECT");
      if (body.decision === "REJECT" && !body.comment?.trim()) throw new HttpError(400, "Nhập lý do từ chối");

      step.status = body.decision === "APPROVE" ? "APPROVED" : "REJECTED";
      step.decidedAt = new Date().toISOString();
      step.comment = body.comment?.trim() || undefined;

      if (step.status === "REJECTED") {
        a.status = "REJECTED";
      } else if (a.currentLevel < a.steps.length) {
        a.currentLevel += 1;
        a.steps[a.currentLevel - 1].status = "PENDING";
      } else {
        a.status = "APPROVED";
      }
      audit(db, me.id, `approval.${body.decision.toLowerCase()}`, a.code, `Cấp ${step.level}${step.comment ? `: ${step.comment}` : ""}`);
      return { approval: approvalView(db, a) };
    });
  });
}
