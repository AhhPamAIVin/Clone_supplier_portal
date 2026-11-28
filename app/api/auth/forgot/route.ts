import { mutate } from "@/lib/db";
import { audit, HttpError, issueResetLink, maskEmail, readJson, run } from "@/lib/server";

/**
 * Quên mật khẩu / quên email đăng nhập (không cần đăng nhập).
 *
 * - { email }            : gửi link đặt lại mật khẩu tới email đó (nếu tồn tại). Luôn trả cùng một thông báo
 *                          để không lộ email nào có tài khoản.
 * - { mst, vendorCode }  : tra cứu email admin NCC theo MST + mã vendor (dữ liệu SAP).
 *
 * Link đặt lại mật khẩu CHỈ được gửi tới email của chủ tài khoản, không bao giờ trả về trong response:
 * MST là thông tin công khai, trả link ở đây đồng nghĩa ai cũng chiếm được tài khoản NCC.
 */
export async function POST(req: Request) {
  return run(async () => {
    const body = await readJson<{ email?: string; mst?: string; vendorCode?: string }>(req);

    return mutate((db) => {
      if (body.email) {
        const email = body.email.trim().toLowerCase();
        const user = db.users.find((u) => u.email === email && u.status === "ACTIVE" && !u.system);
        if (user) {
          issueResetLink(db, user.id, req);
          audit(db, null, "auth.forgot", user.email);
        }
        return {
          status: "SENT",
          message: "Nếu email tồn tại trên hệ thống, link đặt lại mật khẩu đã được gửi tới email đó.",
        };
      }

      const mst = body.mst?.trim();
      const vendorCode = body.vendorCode?.trim().toUpperCase();
      if (!mst || !vendorCode) throw new HttpError(400, "Nhập email, hoặc nhập cả MST và mã vendor");

      const vendor = db.vendors.find((v) => v.mst === mst && v.code === vendorCode);
      if (!vendor) {
        return {
          status: "NOT_FOUND",
          message:
            "Không tìm thấy nhà cung cấp khớp MST và mã vendor. Vui lòng kiểm tra lại, hoặc gửi IT Support: tên công ty, người liên hệ, số điện thoại để được hỗ trợ.",
        };
      }
      if (vendor.status === "BLOCKED") {
        return { status: "VENDOR_BLOCKED", message: "Nhà cung cấp đang bị chặn trên SAP. Vui lòng liên hệ bộ phận mua hàng." };
      }
      const admin = db.users.find((u) => u.accountType === "NCC" && u.vendorCode === vendor.code);
      if (!admin) {
        return {
          status: "NO_ACCOUNT",
          message: "Nhà cung cấp chưa có tài khoản trên portal. IT Support sẽ tạo tài khoản admin từ dữ liệu SAP.",
        };
      }
      if (admin.status !== "ACTIVE") {
        return {
          status: "LOCKED",
          maskedEmail: maskEmail(admin.email),
          message: `Tài khoản admin NCC (${maskEmail(admin.email)}) đang bị khóa. Liên hệ IT Support để mở khóa.`,
        };
      }
      issueResetLink(db, admin.id, req);
      audit(db, null, "auth.forgot.vendor", admin.email, `MST ${mst}, vendor ${vendor.code}`);
      return {
        status: "SENT",
        maskedEmail: maskEmail(admin.email),
        message: `Email đăng nhập của admin NCC là ${maskEmail(admin.email)}. Link đặt lại mật khẩu đã được gửi tới email này. Nhân viên NCC vui lòng liên hệ admin NCC để được cấp/reset tài khoản.`,
      };
    });
  });
}
