// Sinh data/seed.json cho bản demo.
// Chạy: npm run seed:generate
//
// Toàn bộ dữ liệu là giả lập phục vụ demo: tên người, email (*.example), MST, số tài khoản, số chứng từ
// đều là dữ liệu bịa, không phải dữ liệu thật của bất kỳ tổ chức nào.

import { writeFileSync } from "fs";
import { fileURLToPath } from "url";

// Tăng khi đổi cấu trúc dữ liệu: các bản dữ liệu đang lưu sẽ tự nạp lại từ seed mới.
const SEED_VERSION = 6;
// Mật khẩu KHÔNG nằm trong seed: tài khoản quản trị dùng ADMIN_PASSWORD, các tài khoản khác dùng SEED_PASSWORD
// (đọc từ biến môi trường lúc nạp dữ liệu, xem lib/db.ts).

// ---------- Tiện ích sinh dữ liệu ổn định (cùng input -> cùng output) ----------

function rng(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(20261128);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const digits = (n) => Array.from({ length: n }, () => Math.floor(rand() * 10)).join("");

const HO = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Vũ", "Võ", "Đặng", "Bùi", "Đỗ", "Hồ", "Ngô", "Dương", "Lý", "Đinh", "Trịnh", "Mai", "Tạ"];
const MALE = { dem: ["Văn", "Minh", "Quốc", "Hữu", "Đức", "Hải", "Thanh", "Công", "Tiến"], ten: ["An", "Bình", "Cường", "Dũng", "Hiếu", "Hùng", "Huy", "Khánh", "Long", "Nam", "Phong", "Phúc", "Quân", "Quang", "Sơn", "Trung", "Tuấn", "Việt", "Thắng", "Toàn"] };
const FEMALE = { dem: ["Thị", "Thu", "Ngọc", "Thanh", "Minh", "Phương", "Bảo", "Kim"], ten: ["Anh", "Dung", "Giang", "Hà", "Hạnh", "Hoa", "Hương", "Lan", "Linh", "Mai", "Nga", "Ngân", "Thảo", "Trang", "Vân", "Yến", "Quyên", "Nhung"] };

const usedNames = new Set();
function personName() {
  for (;;) {
    const g = rand() < 0.5 ? MALE : FEMALE;
    const name = `${pick(HO)} ${pick(g.dem)} ${pick(g.ten)}`;
    if (!usedNames.has(name)) {
      usedNames.add(name);
      return name;
    }
  }
}

function ascii(s) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D");
}

const usedEmails = new Set();
/** "Nguyễn Văn An" -> "annv@domain" (kiểu email doanh nghiệp phổ biến ở Việt Nam). */
function emailFor(name, domain) {
  const parts = ascii(name).toLowerCase().split(" ");
  const base = parts.at(-1) + parts.slice(0, -1).map((p) => p[0]).join("");
  let email = `${base}@${domain}`;
  for (let i = 2; usedEmails.has(email); i++) email = `${base}${i}@${domain}`;
  usedEmails.add(email);
  return email;
}
function reserve(email) {
  usedEmails.add(email);
  return email;
}
const phone = () => `09${digits(8)}`;

// ---------- Danh mục ----------

const roles = [
  { id: "SUPPLIER_ADMIN", name: "Admin nhà cung cấp", description: "Đại diện NCC, toàn bộ nghiệp vụ của NCC (tài khoản do IT Support quản lý)", scope: "SUPPLIER", permissions: ["approval.create", "quotation.view", "po.view", "delivery.view", "invoice.view"] },
  { id: "SUPPLIER_SALES", name: "NCC - Kinh doanh", description: "Gửi báo giá, xem đơn hàng, cập nhật giao hàng", scope: "SUPPLIER", permissions: ["approval.create", "quotation.view", "po.view", "delivery.view"] },
  { id: "SUPPLIER_ACCOUNTANT", name: "NCC - Kế toán", description: "Nộp và theo dõi hóa đơn, thanh toán", scope: "SUPPLIER", permissions: ["approval.create", "invoice.view"] },
  { id: "BUYER", name: "Chuyên viên mua hàng (Buyer)", description: "Phụ trách ngành hàng; duyệt cấp 1 báo giá, điều chỉnh đơn hàng, lịch giao hàng", scope: "INTERNAL", permissions: ["approval.create", "approval.approve", "quotation.view", "po.view", "delivery.view"] },
  { id: "PROCUREMENT_MANAGER", name: "Trưởng phòng Mua hàng", description: "Duyệt báo giá, điều chỉnh đơn hàng, hợp đồng của công ty", scope: "INTERNAL", permissions: ["approval.create", "approval.approve", "quotation.view", "po.view", "delivery.view", "invoice.view"] },
  { id: "WAREHOUSE_MANAGER", name: "Quản lý kho", description: "Xác nhận nhập kho, duyệt thay đổi lịch giao hàng", scope: "INTERNAL", permissions: ["approval.approve", "delivery.view", "po.view"] },
  { id: "AP_ACCOUNTANT", name: "Kế toán công nợ", description: "Đối chiếu hóa đơn với PO và phiếu nhập kho", scope: "INTERNAL", permissions: ["approval.approve", "invoice.view", "po.view"] },
  { id: "CHIEF_ACCOUNTANT", name: "Kế toán trưởng", description: "Duyệt cuối hóa đơn, thay đổi thông tin thanh toán của NCC", scope: "INTERNAL", permissions: ["approval.approve", "invoice.view", "po.view"] },
  { id: "PROCUREMENT_DIRECTOR", name: "Giám đốc Mua hàng Tập đoàn", description: "Duyệt cấp cuối hợp đồng nguyên tắc của các công ty thành viên", scope: "INTERNAL", permissions: ["approval.approve", "quotation.view", "po.view", "delivery.view", "invoice.view"] },
  { id: "IT_SUPPORT", name: "IT Support", description: "Quản trị tài khoản, phân quyền, luồng duyệt, tra cứu vendor SAP", scope: "INTERNAL", permissions: ["admin.users", "admin.workflow", "admin.vendors", "admin.audit"] },
];

const lv = (label, roleIds, scope = "COMPANY") => ({ label, roles: roleIds, scope });
const workflows = [
  { type: "QUOTATION", name: "Báo giá", description: "NCC gửi báo giá theo RFQ của công ty thành viên", creators: ["SUPPLIER"], levels: [lv("Buyer phụ trách ngành hàng", ["BUYER"]), lv("Trưởng phòng Mua hàng", ["PROCUREMENT_MANAGER"])] },
  { type: "PO_CHANGE", name: "Điều chỉnh đơn hàng", description: "Thay đổi số lượng, đơn giá, quy cách trên PO đã phát hành", creators: ["SUPPLIER", "INTERNAL"], levels: [lv("Buyer phụ trách ngành hàng", ["BUYER"]), lv("Trưởng phòng Mua hàng", ["PROCUREMENT_MANAGER"])] },
  { type: "DELIVERY_SCHEDULE", name: "Thay đổi lịch giao hàng", description: "Dời ngày giao, chia đợt giao, đổi kho nhận", creators: ["SUPPLIER"], levels: [lv("Buyer phụ trách ngành hàng", ["BUYER"]), lv("Quản lý kho", ["WAREHOUSE_MANAGER"])] },
  { type: "INVOICE", name: "Hóa đơn", description: "NCC nộp hóa đơn để đối chiếu với PO và phiếu nhập kho", creators: ["SUPPLIER"], levels: [lv("Kế toán công nợ", ["AP_ACCOUNTANT"]), lv("Kế toán trưởng", ["CHIEF_ACCOUNTANT"])] },
  { type: "CONTRACT", name: "Hợp đồng nguyên tắc", description: "Hợp đồng khung năm với NCC, cần duyệt cấp tập đoàn", creators: ["INTERNAL"], levels: [lv("Trưởng phòng Mua hàng", ["PROCUREMENT_MANAGER"]), lv("Kế toán trưởng", ["CHIEF_ACCOUNTANT"]), lv("Giám đốc Mua hàng Tập đoàn", ["PROCUREMENT_DIRECTOR"], "GROUP")] },
  { type: "VENDOR_UPDATE", name: "Cập nhật thông tin NCC", description: "Đổi tài khoản ngân hàng, địa chỉ, người liên hệ (thông tin nhạy cảm cần duyệt)", creators: ["SUPPLIER"], levels: [lv("Buyer phụ trách ngành hàng", ["BUYER"]), lv("Kế toán trưởng", ["CHIEF_ACCOUNTANT"])] },
];

// Công ty thành viên. buyerSplit: ngành hàng của buyer 1 / buyer 2.
const companyDefs = [
  { code: "VIC", sapCode: "1000", shortName: "Vingroup", name: "Tập đoàn Vingroup", sector: "Tập đoàn (công ty mẹ)", isHolding: true, address: "Hà Nội", domain: "vingroup.example", buyerSplit: null },
  { code: "VHM", sapCode: "2000", shortName: "Vinhomes", name: "Vinhomes", sector: "Bất động sản", address: "Hà Nội", domain: "vinhomes.example", buyerSplit: [["Vật liệu xây dựng"], ["Thiết bị điện - cơ điện (MEP)", "Nội thất", "Cáp & thiết bị điện", "CNTT"]] },
  { code: "VFS", sapCode: "3000", shortName: "VinFast", name: "VinFast", sector: "Sản xuất ô tô, xe máy điện", address: "Hải Phòng", domain: "vinfast.example", buyerSplit: [["Linh kiện ô tô"], ["Pin & điện", "Bao bì - logistics", "Cáp & thiết bị điện", "Bảo hộ lao động - đồng phục"]] },
  { code: "VPL", sapCode: "4000", shortName: "Vinpearl", name: "Vinpearl", sector: "Du lịch, khách sạn, vui chơi giải trí", address: "Nha Trang, Khánh Hòa", domain: "vinpearl.example", buyerSplit: [["Thực phẩm & đồ uống"], ["Đồ vải - amenities khách sạn", "Hóa chất & dịch vụ vệ sinh", "Thiết bị điện - cơ điện (MEP)", "Bao bì - logistics"]] },
  { code: "VMC", sapCode: "5000", shortName: "Vinmec", name: "Hệ thống Y tế Vinmec", sector: "Y tế", address: "Hà Nội", domain: "vinmec.example", buyerSplit: [["Dược phẩm"], ["Vật tư - thiết bị y tế", "Đồ vải - amenities khách sạn", "CNTT"]] },
  { code: "VSC", sapCode: "6000", shortName: "Vinschool", name: "Hệ thống Giáo dục Vinschool", sector: "Giáo dục phổ thông", address: "Hà Nội", domain: "vinschool.example", buyerSplit: [["Thiết bị giáo dục", "CNTT"], ["Nội thất", "Thực phẩm & đồ uống"]] },
  { code: "VUNI", sapCode: "6100", shortName: "VinUni", name: "Trường Đại học VinUni", sector: "Giáo dục đại học", address: "Gia Lâm, Hà Nội", domain: "vinuni.example", buyerSplit: [["Thiết bị phòng thí nghiệm", "Vật tư - thiết bị y tế"], ["CNTT", "Thiết bị giáo dục"]] },
  { code: "GSM", sapCode: "7000", shortName: "Xanh SM", name: "Xanh SM (GSM)", sector: "Vận tải - taxi điện", address: "Hà Nội", domain: "xanhsm.example", buyerSplit: [["Lốp & phụ tùng"], ["Bảo hộ lao động - đồng phục"]] },
  { code: "VGR", sapCode: "7100", shortName: "V-Green", name: "V-Green", sector: "Hạ tầng trạm sạc xe điện", address: "Hà Nội", domain: "vgreen.example", buyerSplit: [["Xây lắp trạm sạc", "Vật liệu xây dựng"], ["Cáp & thiết bị điện", "Bảo hộ lao động - đồng phục"]] },
];

const companies = companyDefs.map(({ domain: _d, buyerSplit, ...c }) => ({ ...c, categories: buyerSplit ? buyerSplit.flat() : [] }));

// account: "ACTIVE" | "LOCKED" | "NONE". staff: NV kèm role (null = chưa có role).
const BANKS = ["Vietcombank", "Techcombank", "BIDV", "VietinBank", "MB Bank", "ACB", "VPBank", "Sacombank"];
const TERMS = ["30 ngày kể từ ngày nhận hóa đơn hợp lệ", "45 ngày", "60 ngày", "Thanh toán 2 đợt 50/50"];
const vendorDefs = [
  { code: "V100001", mst: "0101234567", shortName: "Thép Minh Phát", name: "Công ty TNHH Thép Minh Phát", category: "Vật liệu xây dựng", companies: ["VHM", "VGR"], address: "KCN Phố Nối A, Hưng Yên", domain: "minhphat.example", adminEmail: "admin@minhphat.example", account: "ACTIVE", since: "2021-03-15", staff: [{ email: "sales@minhphat.example", role: "SUPPLIER_SALES" }, { email: "ketoan@minhphat.example", role: null }] },
  { code: "V100002", mst: "0309876543", shortName: "Bao Bì Sài Gòn", name: "Công ty CP Bao Bì Sài Gòn", category: "Bao bì - logistics", companies: ["VFS", "VPL"], address: "KCX Tân Thuận, Quận 7, TP.HCM", domain: "baobisg.example", adminEmail: "contact@baobisg.example", account: "ACTIVE", since: "2020-08-01", staff: [{ role: "SUPPLIER_SALES" }, { role: "SUPPLIER_ACCOUNTANT" }] },
  { code: "V100003", mst: "0401122334", shortName: "Hóa Chất Đông Á", name: "Công ty TNHH Hóa Chất Đông Á", category: "Hóa chất & dịch vụ vệ sinh", companies: ["VPL"], address: "KCN Liên Chiểu, Đà Nẵng", domain: "dongachem.example", adminEmail: "sales@dongachem.example", account: "NONE", since: "2026-10-20", staff: [] },
  { code: "V100004", mst: "0201555666", shortName: "Vận Tải Hải Phong", name: "Công ty TNHH Vận Tải Hải Phong", category: "Bao bì - logistics", companies: ["VFS"], address: "Quận Ngô Quyền, Hải Phòng", domain: "haiphong-logistics.example", adminEmail: "info@haiphong-logistics.example", account: "ACTIVE", status: "BLOCKED", since: "2019-05-10", staff: [{ role: "SUPPLIER_SALES" }] },
  { code: "V100005", mst: "0106789012", shortName: "Bê Tông Tân Long", name: "Công ty CP Bê Tông Tân Long", category: "Vật liệu xây dựng", companies: ["VHM"], address: "Gia Lâm, Hà Nội", domain: "tanlongconcrete.example", account: "ACTIVE", since: "2022-01-12", staff: [{ role: "SUPPLIER_SALES" }, { role: "SUPPLIER_ACCOUNTANT" }] },
  { code: "V100006", mst: "0312345098", shortName: "Cơ Điện Ánh Dương", name: "Công ty CP Cơ Điện Ánh Dương", category: "Thiết bị điện - cơ điện (MEP)", companies: ["VHM", "VPL"], address: "Thủ Đức, TP.HCM", domain: "anhduongmep.example", account: "ACTIVE", since: "2020-11-03", staff: [{ role: "SUPPLIER_SALES" }, { role: "SUPPLIER_ACCOUNTANT" }, { role: null }] },
  { code: "V100007", mst: "0108765432", shortName: "Nội Thất Hoa Sen", name: "Công ty TNHH Nội Thất Hoa Sen", category: "Nội thất", companies: ["VHM", "VSC"], address: "Thạch Thất, Hà Nội", domain: "hoasenfurniture.example", account: "ACTIVE", since: "2021-07-19", staff: [{ role: "SUPPLIER_SALES" }, { role: "SUPPLIER_ACCOUNTANT" }] },
  { code: "V100008", mst: "0202468135", shortName: "Linh Kiện Ô Tô Đại Việt", name: "Công ty TNHH Linh Kiện Ô Tô Đại Việt", category: "Linh kiện ô tô", companies: ["VFS"], address: "KCN Đình Vũ, Hải Phòng", domain: "daivietauto.example", account: "ACTIVE", since: "2019-09-25", staff: [{ role: "SUPPLIER_SALES" }, { role: "SUPPLIER_SALES" }, { role: "SUPPLIER_ACCOUNTANT" }] },
  { code: "V100009", mst: "2300987654", shortName: "Cơ Khí Sao Bắc", name: "Công ty CP Cơ Khí Chính Xác Sao Bắc", category: "Linh kiện ô tô", companies: ["VFS"], address: "KCN Yên Phong, Bắc Ninh", domain: "saobacmech.example", account: "ACTIVE", since: "2020-02-14", staff: [{ role: "SUPPLIER_SALES" }, { role: "SUPPLIER_ACCOUNTANT" }] },
  { code: "V100010", mst: "0105551234", shortName: "Cáp Điện Thành Công", name: "Công ty CP Cáp Điện Thành Công", category: "Cáp & thiết bị điện", companies: ["VGR", "VFS", "VHM"], address: "Đông Anh, Hà Nội", domain: "thanhcongcable.example", account: "ACTIVE", since: "2021-04-08", staff: [{ role: "SUPPLIER_SALES" }, { role: "SUPPLIER_ACCOUNTANT" }] },
  { code: "V100011", mst: "0304445566", shortName: "Dược Phẩm An Khang", name: "Công ty CP Dược Phẩm An Khang", category: "Dược phẩm", companies: ["VMC"], address: "Quận 10, TP.HCM", domain: "ankhangpharma.example", account: "ACTIVE", since: "2020-06-30", staff: [{ role: "SUPPLIER_SALES" }, { role: "SUPPLIER_ACCOUNTANT" }] },
  { code: "V100012", mst: "0107778899", shortName: "Vật Tư Y Tế Phúc An", name: "Công ty TNHH Vật Tư Y Tế Phúc An", category: "Vật tư - thiết bị y tế", companies: ["VMC", "VUNI"], address: "Cầu Giấy, Hà Nội", domain: "phucanmedical.example", account: "ACTIVE", since: "2021-12-01", staff: [{ role: "SUPPLIER_SALES" }, { role: "SUPPLIER_ACCOUNTANT" }] },
  { code: "V100013", mst: "0109990011", shortName: "Thiết Bị Giáo Dục Trí Việt", name: "Công ty CP Thiết Bị Giáo Dục Trí Việt", category: "Thiết bị giáo dục", companies: ["VSC", "VUNI"], address: "Thanh Xuân, Hà Nội", domain: "trivietedu.example", account: "ACTIVE", since: "2022-05-17", staff: [{ role: "SUPPLIER_SALES" }, { role: "SUPPLIER_ACCOUNTANT" }] },
  { code: "V100014", mst: "4201234321", shortName: "Dệt May Ngọc Lan", name: "Công ty TNHH Dệt May Ngọc Lan", category: "Đồ vải - amenities khách sạn", companies: ["VPL", "VMC"], address: "Diên Khánh, Khánh Hòa", domain: "ngoclantextile.example", account: "ACTIVE", since: "2020-03-09", staff: [{ role: "SUPPLIER_SALES" }, { role: "SUPPLIER_ACCOUNTANT" }] },
  { code: "V100015", mst: "4209876123", shortName: "Thực Phẩm Đồng Xanh", name: "Công ty CP Thực Phẩm Sạch Đồng Xanh", category: "Thực phẩm & đồ uống", companies: ["VPL", "VSC"], address: "Cam Lâm, Khánh Hòa", domain: "dongxanhfood.example", account: "ACTIVE", since: "2021-01-22", staff: [{ role: "SUPPLIER_SALES" }, { role: "SUPPLIER_ACCOUNTANT" }, { role: null }] },
  { code: "V100016", mst: "0316543210", shortName: "CNTT Sao Mai", name: "Công ty CP Giải Pháp CNTT Sao Mai", category: "CNTT", companies: ["VUNI", "VSC", "VMC", "VHM"], address: "Quận 3, TP.HCM", domain: "saomaiit.example", account: "ACTIVE", since: "2022-09-05", staff: [{ role: "SUPPLIER_SALES" }, { role: "SUPPLIER_ACCOUNTANT" }] },
  { code: "V100017", mst: "3701112223", shortName: "Lốp Xe Phương Nam", name: "Công ty TNHH Lốp Xe Phương Nam", category: "Lốp & phụ tùng", companies: ["GSM"], address: "Thuận An, Bình Dương", domain: "phuongnamtire.example", account: "ACTIVE", since: "2023-04-11", staff: [{ role: "SUPPLIER_SALES" }, { role: "SUPPLIER_ACCOUNTANT" }] },
  { code: "V100018", mst: "0103334445", shortName: "Bảo Hộ An Toàn Việt", name: "Công ty TNHH Bảo Hộ Lao Động An Toàn Việt", category: "Bảo hộ lao động - đồng phục", companies: ["GSM", "VFS", "VGR"], address: "Hoàng Mai, Hà Nội", domain: "antoanviet.example", account: "ACTIVE", since: "2022-02-28", staff: [{ role: "SUPPLIER_SALES" }, { role: "SUPPLIER_ACCOUNTANT" }] },
  { code: "V100019", mst: "0110002233", shortName: "Xây Lắp Điện Năng Xanh", name: "Công ty CP Xây Lắp Điện Năng Xanh", category: "Xây lắp trạm sạc", companies: ["VGR"], address: "Long Biên, Hà Nội", domain: "nangxanh.example", account: "NONE", since: "2026-11-02", staff: [] },
  { code: "V100020", mst: "0204445556", shortName: "Pin Lithium Bắc Hà", name: "Công ty TNHH Thiết Bị Pin Lithium Bắc Hà", category: "Pin & điện", companies: ["VFS"], address: "KCN Tràng Duệ, Hải Phòng", domain: "bachabattery.example", account: "LOCKED", since: "2022-10-10", staff: [{ role: "SUPPLIER_SALES" }] },
  { code: "V100021", mst: "0111234987", shortName: "Thiết Bị Thí Nghiệm Khoa Nguyên", name: "Công ty TNHH Thiết Bị Thí Nghiệm Khoa Nguyên", category: "Thiết bị phòng thí nghiệm", companies: ["VUNI"], address: "Bắc Từ Liêm, Hà Nội", domain: "khoanguyenlab.example", account: "NONE", since: "2026-11-18", staff: [] },
];

// ---------- Người dùng ----------

const users = [];
let uid = 0;
function addUser(u) {
  const user = { id: u.id ?? `u-${String(++uid).padStart(3, "0")}`, status: "ACTIVE", ...u };
  users.push(user);
  return user;
}

const iso = (date, time = "08:00") => new Date(`${date}T${time}:00+07:00`).toISOString();

// Nhân sự nội bộ theo công ty
const staffByCompany = {};
for (const c of companyDefs) {
  const s = (staffByCompany[c.code] = {});
  const mk = (key, role, title, department, extra = {}) => {
    const name = extra.name ?? personName();
    s[key] = addUser({
      email: extra.email ? reserve(extra.email) : emailFor(name, c.domain),
      name,
      accountType: "CBNV",
      companyCode: c.code,
      title,
      department,
      phone: phone(),
      roles: role ? [role] : [],
      createdAt: extra.createdAt ?? iso(pick(["2023-03-01", "2023-08-14", "2024-01-08", "2024-06-17", "2025-02-10"])),
      ...(extra.categories ? { categories: extra.categories } : {}),
    });
  };
  if (c.isHolding) {
    // Tài khoản quản trị hệ thống (tài khoản kỹ thuật, không phải một nhân sự cụ thể).
    s.admin = addUser({
      id: "u-admin",
      email: reserve("admin@vingroup.example"),
      name: "Quản trị hệ thống",
      accountType: "CBNV",
      companyCode: c.code,
      title: "Tài khoản quản trị hệ thống",
      department: "Ban Công nghệ thông tin",
      roles: ["IT_SUPPORT"],
      system: true,
      credential: "admin",
      createdAt: iso("2023-01-01"),
    });
    // Tài khoản kỹ thuật cho request dùng API key (test / tích hợp / AI agent). Không đăng nhập bằng mật khẩu được.
    s.api = addUser({
      id: "u-api",
      email: reserve("api@vingroup.example"),
      name: "Tài khoản API",
      accountType: "CBNV",
      companyCode: c.code,
      title: "Tài khoản kỹ thuật (API key)",
      department: "Ban Công nghệ thông tin",
      roles: ["IT_SUPPORT"],
      system: true,
      credential: "none",
      createdAt: iso("2023-01-01"),
    });
    mk("it", "IT_SUPPORT", "Trưởng nhóm IT Support", "Ban Công nghệ thông tin", { email: "it.support@vingroup.example" });
    mk("it2", "IT_SUPPORT", "Chuyên viên IT Support", "Ban Công nghệ thông tin");
    mk("director", "PROCUREMENT_DIRECTOR", "Giám đốc Mua hàng Tập đoàn", "Khối Mua hàng Tập đoàn");
    mk("newbie", null, "Chuyên viên phân tích mua hàng", "Khối Mua hàng Tập đoàn", { createdAt: iso("2026-11-24") });
    s.it2.managerId = s.it.id;
    s.newbie.managerId = s.director.id;
    continue;
  }
  const [cats1, cats2] = c.buyerSplit;
  mk("buyer1", "BUYER", "Chuyên viên mua hàng", "Phòng Mua hàng", { categories: cats1 });
  mk("buyer2", "BUYER", "Chuyên viên mua hàng", "Phòng Mua hàng", { categories: cats2 });
  mk("manager", "PROCUREMENT_MANAGER", "Trưởng phòng Mua hàng", "Phòng Mua hàng");
  mk("warehouse", "WAREHOUSE_MANAGER", "Quản lý kho", "Kho vận");
  mk("ap", "AP_ACCOUNTANT", "Kế toán công nợ", "Phòng Kế toán");
  mk("chief", "CHIEF_ACCOUNTANT", "Kế toán trưởng", "Phòng Kế toán");
  if (c.code === "VFS") mk("newbie", null, "Chuyên viên mua hàng (mới)", "Phòng Mua hàng", { createdAt: iso("2026-11-25") });

  // Quan hệ báo cáo: buyer -> trưởng phòng mua hàng -> giám đốc mua hàng tập đoàn (báo cáo chuyên môn);
  // kế toán công nợ -> kế toán trưởng.
  s.buyer1.managerId = s.manager.id;
  s.buyer2.managerId = s.manager.id;
  if (s.newbie) s.newbie.managerId = s.manager.id;
  s.manager.managerId = staffByCompany.VIC.director.id;
  s.ap.managerId = s.chief.id;
}

// Nhà cung cấp + tài khoản NCC
const vendors = [];
const vendorUsers = {};
for (const d of vendorDefs) {
  const contactName = personName();
  const adminEmail = d.adminEmail ?? `admin@${d.domain}`;
  vendors.push({
    code: d.code,
    mst: d.mst,
    name: d.name,
    shortName: d.shortName,
    category: d.category,
    companies: d.companies,
    address: d.address,
    contactName,
    contactEmail: adminEmail,
    phone: `02${digits(9)}`,
    bankName: pick(BANKS),
    bankAccount: `****${digits(4)}`,
    paymentTerm: pick(TERMS),
    since: d.since,
    status: d.status ?? "ACTIVE",
  });
  const vu = (vendorUsers[d.code] = { staff: [] });
  if (d.account === "NONE") continue;
  vu.admin = addUser({
    email: reserve(adminEmail),
    name: contactName,
    accountType: "NCC",
    vendorCode: d.code,
    title: "Đại diện nhà cung cấp",
    phone: phone(),
    roles: ["SUPPLIER_ADMIN"],
    status: d.account,
    createdAt: iso(d.since),
  });
  for (const st of d.staff) {
    const name = personName();
    const u = addUser({
      email: st.email ? reserve(st.email) : emailFor(name, d.domain),
      name,
      accountType: "NV",
      vendorCode: d.code,
      title: st.role === "SUPPLIER_ACCOUNTANT" ? "Kế toán" : st.role === "SUPPLIER_SALES" ? "Nhân viên kinh doanh" : "Nhân viên mới",
      phone: phone(),
      roles: st.role ? [st.role] : [],
      managerId: vu.admin.id,
      createdAt: st.role ? iso(d.since, "10:00") : iso("2026-11-25", "09:30"),
    });
    vu.staff.push(u);
  }
}

// ---------- Yêu cầu phê duyệt ----------
// progress: L1/L2/L3 = đang chờ cấp đó; APPROVED; R1/R2 = bị từ chối ở cấp đó.
// wrong: user chọn nhầm buyer (không phụ trách ngành hàng) ở cấp 1 -> tình huống cho IT Support.
const I = (name, quantity, unit, unitPrice) => ({ name, quantity, unit, unitPrice });
const requests = [
  // Vinhomes
  { c: "VHM", t: "QUOTATION", v: "V100001", by: "sales", d: "2026-11-26 09:15", p: "L1", wrong: true, title: "Báo giá thép cho dự án Vinhomes Ocean Park 3 – đợt 1", ref: "RFQ-VHM-2026-0412", items: [I("Thép cuộn CB400-V D10", 120, "tấn", 15_800_000), I("Thép thanh vằn CB400-V D16", 85, "tấn", 16_100_000), I("Thép thanh vằn CB400-V D25", 60, "tấn", 16_250_000)], note: "Giá giao tại chân công trình, đã gồm VAT. Hiệu lực báo giá 15 ngày." },
  { c: "VHM", t: "QUOTATION", v: "V100005", by: "sales", d: "2026-11-20 14:00", p: "L2", title: "Báo giá bê tông thương phẩm M350 – tháp T5", ref: "RFQ-VHM-2026-0398", items: [I("Bê tông thương phẩm M350 R28", 2400, "m³", 1_420_000), I("Phụ gia chống thấm", 2400, "m³", 65_000)] },
  { c: "VHM", t: "DELIVERY_SCHEDULE", v: "V100001", by: "admin", d: "2026-11-10 10:30", p: "APPROVED", title: "Lùi lịch giao thép D25 sang 12/12 do tàu nhập phôi trễ", ref: "PO 4500123456", note: "Đợt 1 vẫn giao đúng hạn 30/11." },
  { c: "VHM", t: "INVOICE", v: "V100006", by: "acc", d: "2026-11-25 16:20", p: "L1", title: "Hóa đơn 0001287 – tủ điện tổng MSB tòa S2.01", ref: "HĐ 0001287 / PO 4500122890", items: [I("Tủ điện tổng MSB 4000A", 2, "bộ", 685_000_000), I("Lắp đặt và thử nghiệm", 1, "gói", 48_000_000)] },
  { c: "VHM", t: "CONTRACT", v: "V100007", by: "buyer", d: "2026-11-12 09:00", p: "L3", title: "Hợp đồng nguyên tắc nội thất bàn giao căn hộ năm 2027", ref: "HĐNT-VHM-2027-007", amount: 38_500_000_000, note: "Áp dụng cho các dự án Vinhomes miền Bắc." },
  { c: "VHM", t: "VENDOR_UPDATE", v: "V100010", by: "admin", d: "2026-11-18 11:45", p: "R1", title: "Đổi tài khoản ngân hàng nhận thanh toán sang Vietcombank", amount: 0, reject: "Thiếu công văn xác nhận của ngân hàng, đề nghị NCC bổ sung." },
  { c: "VHM", t: "PO_CHANGE", v: "V100007", by: "admin", d: "2026-11-27 08:40", p: "L1", title: "Đổi mã gỗ công nghiệp tủ bếp theo PO 4500124001", ref: "PO 4500124001", amount: 0, note: "Mã MDF chống ẩm cũ ngừng sản xuất, đề xuất mã tương đương, giữ nguyên đơn giá." },
  // VinFast
  { c: "VFS", t: "QUOTATION", v: "V100008", by: "sales", d: "2026-11-27 10:05", p: "L1", title: "Báo giá cụm ghế trước VF 7 cho năm 2027", ref: "RFQ-VFS-2026-1102", items: [I("Cụm ghế trước trái VF 7", 18000, "bộ", 6_450_000), I("Cụm ghế trước phải VF 7", 18000, "bộ", 6_450_000)] },
  { c: "VFS", t: "QUOTATION", v: "V100009", by: "sales", d: "2026-11-21 15:30", p: "L2", title: "Báo giá chi tiết dập khung sườn – part 51100-VF3", ref: "RFQ-VFS-2026-1088", items: [I("Khung sườn dập 51100-VF3", 25000, "cái", 412_000)] },
  { c: "VFS", t: "PO_CHANGE", v: "V100008", by: "admin", d: "2026-11-03 09:20", p: "APPROVED", title: "Tăng số lượng PO 4500234411 thêm 2.000 bộ ghế VF 5", ref: "PO 4500234411", items: [I("Cụm ghế VF 5 (bổ sung)", 2000, "bộ", 5_200_000)] },
  { c: "VFS", t: "INVOICE", v: "V100002", by: "acc", d: "2026-11-19 13:10", p: "L2", title: "Hóa đơn 0000932 – thùng carton 5 lớp đóng gói phụ tùng", ref: "HĐ 0000932 / PO 4500231877", items: [I("Thùng carton 5 lớp 60x40x40", 50000, "cái", 18_500)] },
  { c: "VFS", t: "DELIVERY_SCHEDULE", v: "V100009", by: "sales", d: "2026-11-24 17:00", p: "L1", wrong: true, title: "Dời đợt giao 2 của PO 4500233100 sang 05/12", ref: "PO 4500233100", note: "Khuôn dập bảo trì đột xuất 5 ngày." },
  { c: "VFS", t: "CONTRACT", v: "V100010", by: "buyer", d: "2026-10-28 09:00", p: "APPROVED", title: "Hợp đồng khung cáp điện hạ thế nhà máy Hải Phòng năm 2027", ref: "HĐNT-VFS-2027-015", amount: 12_600_000_000 },
  { c: "VFS", t: "QUOTATION", v: "V100018", by: "sales", d: "2026-11-08 10:00", p: "R2", title: "Báo giá đồng phục và giày bảo hộ công nhân xưởng lắp ráp", ref: "RFQ-VFS-2026-1031", items: [I("Bộ đồng phục kỹ thuật", 6000, "bộ", 385_000), I("Giày bảo hộ S3", 6000, "đôi", 520_000)], reject: "Giá giày bảo hộ cao hơn 12% so với kỳ trước, đề nghị đàm phán lại." },
  // Vinpearl
  { c: "VPL", t: "QUOTATION", v: "V100015", by: "sales", d: "2026-11-27 07:50", p: "L1", title: "Báo giá rau củ quả sạch cho resort Nha Trang – tháng 12", ref: "RFQ-VPL-2026-0777", items: [I("Rau ăn lá VietGAP", 4800, "kg", 32_000), I("Củ quả các loại", 6500, "kg", 27_000), I("Trái cây nhiệt đới", 3800, "kg", 45_000)] },
  { c: "VPL", t: "QUOTATION", v: "V100014", by: "sales", d: "2026-11-22 14:25", p: "L2", title: "Báo giá bộ đồ vải phòng – thay mới 1.200 phòng", ref: "RFQ-VPL-2026-0761", items: [I("Ga trải giường cotton 300TC", 2400, "chiếc", 465_000), I("Vỏ gối", 4800, "chiếc", 98_000), I("Khăn tắm 70x140", 4800, "chiếc", 152_000)] },
  { c: "VPL", t: "INVOICE", v: "V100006", by: "acc", d: "2026-11-05 09:40", p: "APPROVED", title: "Hóa đơn 0001302 – bảo trì hệ thống điều hòa khu vui chơi", ref: "HĐ 0001302 / PO 4500405120", items: [I("Bảo trì chiller quý 4", 1, "gói", 235_000_000)] },
  { c: "VPL", t: "VENDOR_UPDATE", v: "V100015", by: "admin", d: "2026-11-26 15:15", p: "L1", wrong: true, title: "Cập nhật địa chỉ kho giao hàng mới tại Cam Ranh", amount: 0 },
  { c: "VPL", t: "INVOICE", v: "V100002", by: "acc", d: "2026-11-14 10:10", p: "R1", title: "Hóa đơn 0000951 – túi giấy và hộp quà lưu niệm", ref: "HĐ 0000951 / PO 4500401222", items: [I("Túi giấy kraft in logo", 30000, "cái", 6_200), I("Hộp quà lưu niệm", 20000, "hộp", 24_000)], reject: "Số lượng hộp quà trên hóa đơn không khớp phiếu nhập kho (GRN 5000331 ghi nhận 18.000 hộp)." },
  // Vinmec
  { c: "VMC", t: "QUOTATION", v: "V100011", by: "sales", d: "2026-11-26 11:00", p: "L1", title: "Báo giá kháng sinh nhóm Cephalosporin – quý 1/2027", ref: "RFQ-VMC-2026-0533", items: [I("Ceftriaxone 1g", 60000, "lọ", 21_500), I("Cefuroxime 500mg", 120000, "viên", 6_800)] },
  { c: "VMC", t: "QUOTATION", v: "V100012", by: "sales", d: "2026-11-23 09:35", p: "L2", title: "Báo giá vật tư tiêu hao phòng mổ", ref: "RFQ-VMC-2026-0521", items: [I("Bộ áo choàng phẫu thuật vô trùng", 15000, "bộ", 78_000), I("Găng tay phẫu thuật tiệt trùng", 90000, "đôi", 9_500)] },
  { c: "VMC", t: "INVOICE", v: "V100014", by: "acc", d: "2026-11-07 14:00", p: "APPROVED", title: "Hóa đơn 0000415 – đồng phục y bác sĩ", ref: "HĐ 0000415 / PO 4500502019", items: [I("Bộ blouse bác sĩ", 1200, "bộ", 420_000), I("Bộ đồng phục điều dưỡng", 2600, "bộ", 360_000)] },
  { c: "VMC", t: "CONTRACT", v: "V100012", by: "buyer", d: "2026-11-16 10:00", p: "L2", title: "Hợp đồng nguyên tắc vật tư y tế tiêu hao năm 2027", ref: "HĐNT-VMC-2027-003", amount: 21_000_000_000 },
  { c: "VMC", t: "DELIVERY_SCHEDULE", v: "V100011", by: "admin", d: "2026-11-27 16:40", p: "L2", title: "Giao bổ sung khẩn 5.000 lọ Ceftriaxone cho bệnh viện Times City", ref: "PO 4500503300", amount: 0 },
  // Vinschool
  { c: "VSC", t: "QUOTATION", v: "V100013", by: "sales", d: "2026-11-25 08:30", p: "L1", wrong: true, title: "Báo giá bảng tương tác cho 45 lớp học", ref: "RFQ-VSC-2026-0219", items: [I("Bảng tương tác 86 inch", 45, "bộ", 52_000_000), I("Lắp đặt, đi dây", 45, "phòng", 1_500_000)] },
  { c: "VSC", t: "QUOTATION", v: "V100007", by: "sales", d: "2026-10-30 09:00", p: "APPROVED", title: "Báo giá bàn ghế học sinh tiểu học chống gù", ref: "RFQ-VSC-2026-0188", items: [I("Bộ bàn ghế điều chỉnh độ cao", 1800, "bộ", 2_350_000)] },
  { c: "VSC", t: "INVOICE", v: "V100015", by: "acc", d: "2026-11-28 08:10", p: "L1", title: "Hóa đơn 0002210 – suất ăn bán trú tháng 11", ref: "HĐ 0002210 / PO 4500601044", items: [I("Suất ăn bán trú", 96000, "suất", 38_000)] },
  { c: "VSC", t: "PO_CHANGE", v: "V100013", by: "admin", d: "2026-11-20 10:50", p: "L2", title: "Đổi model máy chiếu theo PO 4500611200 do model cũ ngừng sản xuất", ref: "PO 4500611200", amount: 0 },
  // VinUni
  { c: "VUNI", t: "QUOTATION", v: "V100012", by: "sales", d: "2026-11-19 13:45", p: "L2", title: "Báo giá vật tư phòng thí nghiệm sinh học phân tử", ref: "RFQ-VUNI-2026-0091", items: [I("Bộ kit tách chiết DNA", 400, "bộ", 2_850_000), I("Đầu côn có lọc 200µl", 300, "hộp", 410_000)] },
  { c: "VUNI", t: "QUOTATION", v: "V100016", by: "sales", d: "2026-11-27 11:20", p: "L1", title: "Báo giá 120 máy trạm cho phòng lab AI", ref: "RFQ-VUNI-2026-0097", items: [I("Máy trạm GPU", 120, "bộ", 89_000_000)] },
  { c: "VUNI", t: "INVOICE", v: "V100013", by: "acc", d: "2026-11-06 15:00", p: "APPROVED", title: "Hóa đơn 0000877 – thiết bị thực hành vật lý", ref: "HĐ 0000877 / PO 4500650310", items: [I("Bộ thí nghiệm quang học", 30, "bộ", 18_500_000)] },
  // Xanh SM
  { c: "GSM", t: "QUOTATION", v: "V100017", by: "sales", d: "2026-11-21 09:10", p: "L2", title: "Báo giá lốp xe cho đội taxi điện", ref: "RFQ-GSM-2026-0402", items: [I("Lốp 215/55R17", 8000, "chiếc", 1_950_000), I("Lốp 185/55R16", 6000, "chiếc", 1_420_000)] },
  { c: "GSM", t: "QUOTATION", v: "V100018", by: "sales", d: "2026-11-26 14:00", p: "L1", title: "Báo giá áo khoác đồng phục tài xế mùa đông", ref: "RFQ-GSM-2026-0415", items: [I("Áo khoác gió 2 lớp in logo", 12000, "chiếc", 295_000)] },
  { c: "GSM", t: "INVOICE", v: "V100017", by: "acc", d: "2026-11-11 10:30", p: "R2", title: "Hóa đơn 0001455 – lốp xe đợt 3", ref: "HĐ 0001455 / PO 4500702210", items: [I("Lốp 215/55R17", 2500, "chiếc", 1_950_000)], reject: "Đơn giá trên hóa đơn chưa áp dụng chiết khấu 3% theo hợp đồng nguyên tắc." },
  { c: "GSM", t: "CONTRACT", v: "V100017", by: "buyer", d: "2026-11-25 09:30", p: "L1", title: "Hợp đồng nguyên tắc lốp xe và dịch vụ cân chỉnh năm 2027", ref: "HĐNT-GSM-2027-002", amount: 64_000_000_000 },
  // V-Green
  { c: "VGR", t: "QUOTATION", v: "V100010", by: "sales", d: "2026-11-27 13:30", p: "L1", title: "Báo giá cáp sạc DC 150kW cho 300 trạm", ref: "RFQ-VGR-2026-0310", items: [I("Bộ cáp sạc DC 150kW", 600, "bộ", 18_900_000)] },
  { c: "VGR", t: "QUOTATION", v: "V100001", by: "sales", d: "2026-11-22 10:15", p: "L2", title: "Báo giá thép hình làm khung mái che trạm sạc", ref: "RFQ-VGR-2026-0301", items: [I("Thép hình H200", 140, "tấn", 17_200_000)] },
  { c: "VGR", t: "INVOICE", v: "V100018", by: "acc", d: "2026-11-02 09:00", p: "APPROVED", title: "Hóa đơn 0000690 – bảo hộ lao động đội thi công", ref: "HĐ 0000690 / PO 4500801155", items: [I("Mũ bảo hộ", 800, "cái", 85_000), I("Dây đai an toàn toàn thân", 400, "bộ", 690_000)] },
  { c: "VGR", t: "DELIVERY_SCHEDULE", v: "V100010", by: "admin", d: "2026-11-26 10:00", p: "L1", wrong: true, title: "Chia PO 4500810022 thành 3 đợt giao về 3 kho miền", ref: "PO 4500810022", amount: 0 },
];

const APPROVE_COMMENTS = {
  QUOTATION: ["Đồng ý", "Giá phù hợp khảo sát thị trường", "Đồng ý, chuyển cấp tiếp theo", ""],
  PO_CHANGE: ["Đồng ý", "Đã kiểm tra nhu cầu sản xuất, đồng ý", ""],
  DELIVERY_SCHEDULE: ["Kho đã sắp xếp nhận hàng theo lịch mới", "Đồng ý", ""],
  INVOICE: ["Đã đối chiếu, khớp PO và phiếu nhập kho", "Đồng ý thanh toán", ""],
  CONTRACT: ["Đồng ý", "Điều khoản thanh toán phù hợp", ""],
  VENDOR_UPDATE: ["Đã xác minh với NCC qua điện thoại", ""],
};
// "Hiện tại" của bộ dữ liệu: mọi quyết định duyệt đều xảy ra trước thời điểm này.
const NOW = Date.parse("2026-11-28T10:00:00+07:00");

const companyStaff = (code) => staffByCompany[code];
function buyerInCharge(companyCode, category, wrong) {
  const s = companyStaff(companyCode);
  const inCharge = s.buyer2.categories.includes(category) ? s.buyer2 : s.buyer1;
  const other = inCharge === s.buyer1 ? s.buyer2 : s.buyer1;
  return wrong ? other : inCharge;
}
function approverFor(level, req, vendor) {
  if (level.scope === "GROUP") return staffByCompany.VIC.director;
  const s = companyStaff(req.c);
  const role = level.roles[0];
  if (role === "BUYER") return buyerInCharge(req.c, vendor.category, req.wrong);
  const key = { PROCUREMENT_MANAGER: "manager", WAREHOUSE_MANAGER: "warehouse", AP_ACCOUNTANT: "ap", CHIEF_ACCOUNTANT: "chief" }[role];
  return s[key];
}
function creatorFor(req, vendor) {
  if (req.by === "buyer") return buyerInCharge(req.c, vendor.category, false);
  const vu = vendorUsers[req.v];
  const wantRole = { sales: "SUPPLIER_SALES", acc: "SUPPLIER_ACCOUNTANT" }[req.by];
  return vu.staff.find((u) => u.roles.includes(wantRole)) ?? vu.admin;
}

const audit = [];
let logId = 0;
const log = (at, actorId, action, target, detail) => audit.push({ id: `log-${String(++logId).padStart(4, "0")}`, at, actorId, action, target, ...(detail ? { detail } : {}) });

const approvals = requests
  .slice()
  .sort((a, b) => a.d.localeCompare(b.d))
  .map((req, idx) => {
    const wf = workflows.find((w) => w.type === req.t);
    const vendor = vendors.find((v) => v.code === req.v);
    if (!vendor.companies.includes(req.c)) throw new Error(`${req.v} không cung cấp cho ${req.c}`);
    const creator = creatorFor(req, vendor);
    const [date, time] = req.d.split(" ");
    const createdAt = iso(date, time);
    const code = `YC-${String(idx + 1).padStart(4, "0")}`;
    const amount = req.items ? req.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0) : (req.amount ?? 0);

    const pendingLevel = req.p.startsWith("L") ? Number(req.p[1]) : null;
    const rejectLevel = req.p.startsWith("R") ? Number(req.p[1]) : null;
    let t = Date.parse(createdAt);
    const decidedCount = req.p === "APPROVED" ? wf.levels.length : (pendingLevel ?? rejectLevel + 1) - 1;
    const steps = wf.levels.map((level, i) => {
      const n = i + 1;
      const approver = approverFor(level, req, vendor);
      const step = { level: n, label: level.label, approverId: approver.id, status: "WAITING" };
      const decided = req.p === "APPROVED" || (pendingLevel && n < pendingLevel) || (rejectLevel && n <= rejectLevel);
      if (decided) {
        const remaining = decidedCount - n + 1;
        const maxGap = (NOW - t) / (remaining + 1);
        t += Math.min((6 + Math.floor(rand() * 40)) * 3600 * 1000, maxGap);
        step.decidedAt = new Date(t).toISOString();
        step.status = rejectLevel === n ? "REJECTED" : "APPROVED";
        step.comment = step.status === "REJECTED" ? req.reject : pick(APPROVE_COMMENTS[req.t]) || undefined;
        if (!step.comment) delete step.comment;
      } else if (pendingLevel === n) {
        step.status = "PENDING";
      }
      return step;
    });

    const a = {
      id: `a-${String(idx + 1).padStart(3, "0")}`,
      code,
      type: req.t,
      companyCode: req.c,
      title: req.title,
      ...(req.ref ? { reference: req.ref } : {}),
      amount,
      ...(req.items ? { items: req.items } : {}),
      ...(req.note ? { note: req.note } : {}),
      vendorCode: req.v,
      createdBy: creator.id,
      createdAt,
      status: req.p === "APPROVED" ? "APPROVED" : rejectLevel ? "REJECTED" : "PENDING",
      currentLevel: pendingLevel ?? rejectLevel ?? wf.levels.length,
      steps,
    };

    log(createdAt, creator.id, "approval.create", code, `${wf.name}: ${req.title}`);
    for (const s of steps.filter((x) => x.decidedAt)) {
      log(s.decidedAt, s.approverId, `approval.${s.status === "APPROVED" ? "approve" : "reject"}`, code, `Cấp ${s.level}${s.comment ? `: ${s.comment}` : ""}`);
    }
    return a;
  });

// ---------- Yêu cầu hỗ trợ tài khoản gửi IT Support ----------
// Mọi việc cấp tài khoản, reset mật khẩu, phân quyền đều do IT Support xử lý qua hàng đợi này.
const userByEmail = (email) => users.find((u) => u.email === email);
const ticketDefs = [
  { d: "2026-11-28 08:05", category: "FORGOT_PASSWORD", contactEmail: "admin@minhphat.example", contactName: vendors[0].contactName, mst: "0101234567", vendorCode: "V100001", message: "Tôi quên mật khẩu đăng nhập, nhờ IT hỗ trợ cấp lại." },
  { d: "2026-11-27 16:40", category: "NO_ACCOUNT", contactEmail: "sales@dongachem.example", contactName: vendors.find((v) => v.code === "V100003").contactName, phone: "0236 3888 123", mst: "0401122334", vendorCode: "V100003", message: "Công ty mới ký hợp đồng cung cấp hóa chất cho Vinpearl, chưa có tài khoản trên portal." },
  { d: "2026-11-27 10:15", category: "FORGOT_PASSWORD", contactEmail: "ketoan.triviet@mail.example", contactName: "Nguyễn Thị Hằng", mst: "0109990011", vendorCode: "V100012", message: "Không nhớ email đăng nhập của công ty Trí Việt." },
  { d: "2026-11-26 09:30", category: "FORGOT_PASSWORD", contactEmail: "admin@bachabattery.example", mst: "0204445556", vendorCode: "V100020", message: "Đăng nhập báo tài khoản bị khóa." },
  { d: "2026-11-27 14:20", category: "PERMISSION", requester: staffByCompany.VFS.newbie, permission: "quotation.view", message: "Em mới vào Phòng Mua hàng VinFast, phụ trách ngành Pin & điện, cần quyền xem và duyệt báo giá." },
  { d: "2026-11-28 07:45", category: "PERMISSION", requester: userByEmail("ketoan@minhphat.example"), permission: "invoice.view", message: "Em là kế toán Minh Phát, cần quyền nộp hóa đơn cho Vinhomes." },
  { d: "2026-11-25 11:00", category: "PERMISSION", requester: staffByCompany.VIC.newbie, permission: "po.view", message: "Cần quyền xem đơn hàng để làm báo cáo phân tích chi tiêu." },
  { d: "2026-11-27 09:10", category: "APPROVAL", approvalCode: "YC-0028", message: "Em chọn nhầm người duyệt cấp 1 cho báo giá thép, nhờ IT đổi sang buyer phụ trách vật liệu xây dựng." },
  { d: "2026-11-25 08:30", category: "APPROVAL", approvalCode: "YC-0024", message: "Yêu cầu dời lịch giao hàng gửi từ hôm qua chưa ai duyệt, nhờ IT kiểm tra giúp." },
  { d: "2026-11-20 09:00", category: "FORGOT_PASSWORD", contactEmail: "contact@baobisg.example", mst: "0309876543", vendorCode: "V100002", message: "Quên mật khẩu.", done: "Đã gửi link đặt lại mật khẩu tới contact@baobisg.example" },
];
let ticketNo = 0;
const tickets = ticketDefs
  .sort((a, b) => a.d.localeCompare(b.d))
  .map((t) => {
    const [date, time] = t.d.split(" ");
    const createdAt = iso(date, time);
    const appr = t.approvalCode ? approvals.find((a) => a.code === t.approvalCode) : undefined;
    if (t.approvalCode && !appr) throw new Error(`Không có yêu cầu ${t.approvalCode}`);
    if (appr && !t.requester) t.requester = users.find((u) => u.id === appr.createdBy);
    const ticket = {
      id: `t-${String(++ticketNo).padStart(3, "0")}`,
      code: `HT-${String(ticketNo).padStart(4, "0")}`,
      createdAt,
      category: t.category,
      ...(t.requester ? { requesterId: t.requester.id, contactEmail: t.requester.email, contactName: t.requester.name } : { contactEmail: t.contactEmail, ...(t.contactName ? { contactName: t.contactName } : {}) }),
      ...(t.phone ? { phone: t.phone } : {}),
      ...(t.mst ? { mst: t.mst, vendorCode: t.vendorCode } : {}),
      ...(t.permission ? { permission: t.permission } : {}),
      ...(appr ? { approvalId: appr.id } : {}),
      message: t.message,
      status: t.done ? "DONE" : "OPEN",
      ...(t.done
        ? { resolvedBy: staffByCompany.VIC.it.id, resolvedAt: new Date(Date.parse(createdAt) + 2 * 3600 * 1000).toISOString(), resolution: t.done }
        : {}),
    };
    log(createdAt, t.requester?.id ?? null, "support.create", ticket.code, t.message);
    if (t.done) log(ticket.resolvedAt, ticket.resolvedBy, "support.done", ticket.code, t.done);
    return ticket;
  });

audit.sort((a, b) => b.at.localeCompare(a.at));

const seed = {
  version: SEED_VERSION,
  companies,
  vendors,
  roles,
  workflows,
  users,
  approvals,
  tickets,
  resetTokens: [],
  outbox: [],
  audit,
  counters: { approval: approvals.length, ticket: tickets.length },
};

const out = fileURLToPath(new URL("../data/seed.json", import.meta.url));
writeFileSync(out, JSON.stringify(seed, null, 2) + "\n", "utf8");

const count = (arr, f) => arr.filter(f).length;
console.log(`Đã ghi ${out}`);
console.log(`  Công ty: ${companies.length} | NCC: ${vendors.length} | Người dùng: ${users.length} (CBNV ${count(users, (u) => u.accountType === "CBNV")}, admin NCC ${count(users, (u) => u.accountType === "NCC")}, NV ${count(users, (u) => u.accountType === "NV")})`);
console.log(`  Yêu cầu: ${approvals.length} (chờ duyệt ${count(approvals, (a) => a.status === "PENDING")}, đã duyệt ${count(approvals, (a) => a.status === "APPROVED")}, từ chối ${count(approvals, (a) => a.status === "REJECTED")}) | Nhật ký: ${audit.length}`);
