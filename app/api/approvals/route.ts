import { approvalView } from "@/lib/approvalView";
import { mutate } from "@/lib/db";
import { newId } from "@/lib/password";
import { assertEligible, canViewApproval, companyOf, currentStep, workflowOf } from "@/lib/rules";
import { audit, HttpError, readJson, requirePermission, requireSession, run } from "@/lib/server";
import type { ApprovalRequest, LineItem } from "@/lib/types";

/**
 * Danh sách yêu cầu phê duyệt.
 * ?scope=todo : đang chờ tôi duyệt
 * ?scope=mine : tôi tạo (mặc định)
 * ?scope=all  : tất cả tôi được xem (IT Support thấy toàn bộ, CBNV thấy yêu cầu của công ty mình)
 * Lọc thêm: ?status=PENDING|APPROVED|REJECTED  ?company=VHM  ?type=QUOTATION  ?vendor=V100001  ?q=mã/tiêu đề/số tham chiếu
 *           ?issues=1 : chỉ yêu cầu nghi chọn nhầm người duyệt / người duyệt bị khóa (xem lib/approvalChecks.ts)
 */
export async function GET(req: Request) {
  return run(async () => {
    const { user, db } = await requireSession();
    const p = new URL(req.url).searchParams;
    const scope = p.get("scope") ?? "mine";
    const status = p.get("status");
    const company = p.get("company");
    const type = p.get("type");
    const vendor = p.get("vendor")?.toUpperCase();
    const q = p.get("q")?.trim().toLowerCase();
    const issuesOnly = p.get("issues") === "1";

    const list = db.approvals
      .filter((a) => {
        if (scope === "todo") return currentStep(a)?.approverId === user.id;
        if (scope === "all") return canViewApproval(db, user, a);
        return a.createdBy === user.id;
      })
      .filter((a) => !status || a.status === status)
      .filter((a) => !company || a.companyCode === company)
      .filter((a) => !type || a.type === type)
      .filter((a) => !vendor || a.vendorCode === vendor)
      .filter((a) => !q || [a.code, a.title, a.reference ?? ""].some((s) => s.toLowerCase().includes(q)))
      .sort((x, y) => y.createdAt.localeCompare(x.createdAt))
      .map((a) => approvalView(db, a))
      .filter((a) => !issuesOnly || a.issues.length > 0);
    return { approvals: list };
  });
}

function parseItems(raw: unknown): LineItem[] | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw)) throw new HttpError(400, "items phải là mảng");
  const items = raw.map((it, i) => {
    const r = it as Partial<LineItem>;
    const item = {
      name: String(r.name ?? "").trim(),
      quantity: Number(r.quantity),
      unit: String(r.unit ?? "").trim(),
      unitPrice: Number(r.unitPrice),
    };
    if (!item.name || !item.unit || !(item.quantity > 0) || !(item.unitPrice >= 0)) {
      throw new HttpError(400, `Dòng hàng ${i + 1} chưa hợp lệ (cần tên, số lượng > 0, đơn vị, đơn giá ≥ 0)`);
    }
    return item;
  });
  return items.length ? items : undefined;
}

/**
 * Tạo yêu cầu: chọn công ty thành viên, loại yêu cầu và approver cho từng cấp.
 * Body: { companyCode, type, title, reference?, amount?, items?, note?, vendorCode? (chỉ CBNV), approvers: [id cấp 1, id cấp 2, …] }
 * Nếu có items, amount = tổng thành tiền các dòng.
 */
export async function POST(req: Request) {
  return run(async () => {
    const body = await readJson<{
      companyCode?: string;
      type?: string;
      title?: string;
      reference?: string;
      amount?: number;
      items?: unknown;
      note?: string;
      vendorCode?: string;
      approvers?: string[];
    }>(req);
    const { user: actor } = await requireSession();

    return mutate((db) => {
      const me = db.users.find((u) => u.id === actor.id)!;
      requirePermission(db, me, "approval.create");
      const wf = workflowOf(db, body.type ?? "");
      const company = companyOf(db, body.companyCode);

      const side = me.accountType === "CBNV" ? "INTERNAL" : "SUPPLIER";
      if (!wf.creators.includes(side)) {
        throw new HttpError(403, `Loại yêu cầu "${wf.name}" chỉ dành cho ${wf.creators.includes("SUPPLIER") ? "nhà cung cấp" : "CBNV nội bộ"}`);
      }
      if (side === "SUPPLIER") {
        const vendor = db.vendors.find((v) => v.code === me.vendorCode);
        if (!vendor || vendor.status !== "ACTIVE") throw new HttpError(403, "Nhà cung cấp đang bị chặn trên SAP");
        if (!vendor.companies.includes(company.code)) {
          throw new HttpError(400, `${vendor.shortName} chưa được đăng ký cung cấp cho ${company.shortName}`);
        }
      } else if (me.companyCode !== company.code) {
        throw new HttpError(403, "CBNV chỉ tạo yêu cầu cho công ty của mình");
      }

      const title = body.title?.trim();
      if (!title) throw new HttpError(400, "Nhập tiêu đề yêu cầu");
      const items = parseItems(body.items);
      const amount = items ? items.reduce((s, i) => s + i.quantity * i.unitPrice, 0) : Number(body.amount ?? 0);
      if (!Number.isFinite(amount) || amount < 0) throw new HttpError(400, "Số tiền không hợp lệ");

      const approvers = body.approvers ?? [];
      if (approvers.length !== wf.levels.length) {
        throw new HttpError(400, `Luồng "${wf.name}" có ${wf.levels.length} cấp duyệt; cần chọn đủ ${wf.levels.length} approver`);
      }
      approvers.forEach((id, i) => assertEligible(db, wf.type, i + 1, company.code, id));
      if (approvers.includes(me.id)) throw new HttpError(400, "Không được tự chọn mình làm approver");

      // NCC luôn gắn với NCC của mình; CBNV có thể chỉ định NCC liên quan (VD: hợp đồng nguyên tắc).
      let vendorCode = me.vendorCode;
      if (side === "INTERNAL" && body.vendorCode) {
        const v = db.vendors.find((x) => x.code === body.vendorCode!.toUpperCase());
        if (!v) throw new HttpError(400, "Mã vendor không tồn tại");
        if (!v.companies.includes(company.code)) throw new HttpError(400, `${v.shortName} không cung cấp cho ${company.shortName}`);
        vendorCode = v.code;
      }

      db.counters.approval += 1;
      const request: ApprovalRequest = {
        id: newId("a"),
        code: `YC-${String(db.counters.approval).padStart(4, "0")}`,
        type: wf.type,
        companyCode: company.code,
        title,
        reference: body.reference?.trim() || undefined,
        amount,
        items,
        note: body.note?.trim() || undefined,
        vendorCode,
        createdBy: me.id,
        createdAt: new Date().toISOString(),
        status: "PENDING",
        currentLevel: 1,
        steps: wf.levels.map((lv, i) => ({
          level: i + 1,
          label: lv.label,
          approverId: approvers[i],
          status: i === 0 ? "PENDING" : "WAITING",
        })),
      };
      db.approvals.push(request);
      audit(db, me.id, "approval.create", request.code, `${company.shortName} · ${wf.name}: ${title}`);
      return { approval: approvalView(db, request) };
    });
  });
}
