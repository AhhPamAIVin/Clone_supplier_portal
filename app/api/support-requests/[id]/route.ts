import { mutate } from "@/lib/db";
import { audit, HttpError, readJson, requirePermission, requireSession, run } from "@/lib/server";
import { ticketLookup } from "@/lib/tickets";

/** IT Support đóng yêu cầu. Body: { status: "DONE" | "REJECTED" | "OPEN", resolution } */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return run(async () => {
    const { id } = await ctx.params;
    const body = await readJson<{ status?: string; resolution?: string }>(req);
    const { user: actor } = await requireSession();

    return mutate((db) => {
      const me = db.users.find((u) => u.id === actor.id)!;
      requirePermission(db, me, "admin.users");
      const t = (db.tickets ?? []).find((x) => x.id === id || x.code === id.toUpperCase());
      if (!t) throw new HttpError(404, "Không tìm thấy yêu cầu");
      if (body.status !== "DONE" && body.status !== "REJECTED" && body.status !== "OPEN") {
        throw new HttpError(400, "status phải là DONE, REJECTED hoặc OPEN");
      }
      const resolution = body.resolution?.trim().slice(0, 1000);
      if (body.status !== "OPEN" && !resolution) throw new HttpError(400, "Nhập kết quả xử lý");
      t.status = body.status;
      if (body.status === "OPEN") {
        t.resolvedBy = t.resolvedAt = t.resolution = undefined;
      } else {
        t.resolvedBy = me.id;
        t.resolvedAt = new Date().toISOString();
        t.resolution = resolution;
      }
      audit(db, me.id, `support.${body.status.toLowerCase()}`, t.code, resolution);
      return { ticket: { ...t, resolvedByName: me.name, lookup: ticketLookup(db, t) } };
    });
  });
}
