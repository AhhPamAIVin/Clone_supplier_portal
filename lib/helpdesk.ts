import fixture from "@/data/helpdesk-mock.json";
import { formatDate } from "./catalog";
import { EMAIL_RE, HttpError } from "./server";
import type { DB, HelpdeskNote, HelpdeskOverride, HelpdeskStore, HelpdeskTicket, SdpRef, SdpRequest, SdpTime } from "./types";

/**
 * Kết nối helpdesk ManageEngine ServiceDesk Plus Cloud.
 *
 * - ĐỌC: gọi ServiceDesk Plus API v3 (HELPDESK_SOURCE=sdp), hoặc dữ liệu giả lập data/helpdesk-mock.json
 *   (HELPDESK_SOURCE=mock). Chỉ lấy ticket thuộc group Supply Portal (lọc theo id group).
 * - GHI: luôn đi vào kho giả lập db.helpdesk (không gửi gì lên ServiceDesk Plus). Thay đổi được ghép lên
 *   dữ liệu đọc được khi hiển thị.
 */

export const STATUSES = ["Open", "In Progress", "On Hold", "Resolved", "Closed", "Canceled"];
const MOCK_GROUP: SdpRef = { id: "mock-supply-portal", name: "Supply Portal" };

/** Giá trị mặc định của ServiceDesk Plus, dùng khi không đọc được danh mục từ hệ thống (mock / token hết hạn). */
const DEFAULT_LOOKUPS = {
  priorities: ["Low", "Normal", "Medium", "High", "Critical"],
  urgencies: ["Low", "Normal", "High", "Urgent"],
  impacts: ["Low", "Affects User", "Affects Group", "Affects Department", "Affects Business"],
  levels: ["Tier 1", "Tier 2", "Tier 3", "Tier 4"],
  modes: ["E-Mail", "Phone Call", "Web Form", "Chat"],
  categories: ["Supply Portal"],
  subcategories: ["Tài khoản", "Phân quyền", "Luồng duyệt", "Báo giá", "Đơn hàng", "Hóa đơn", "Đồng bộ SAP", "Khác"],
  departments: [] as string[],
  sites: ["Base Site"],
};

export function helpdeskConfig() {
  const source: "sdp" | "mock" = process.env.HELPDESK_SOURCE === "mock" || !process.env.SDP_BASE_URL ? "mock" : "sdp";
  const group: SdpRef =
    source === "sdp"
      ? { id: process.env.SDP_GROUP_ID, name: process.env.SDP_GROUP_NAME || "Supply Portal" }
      : MOCK_GROUP;
  if (source === "sdp" && !group.id) throw new HttpError(500, "Thiếu SDP_GROUP_ID: không xác định được group Supply Portal");
  return { source, group, baseUrl: process.env.SDP_BASE_URL?.replace(/\/$/, "") };
}

export function emptyHelpdeskStore(): HelpdeskStore {
  return { created: [], overrides: {}, notes: {}, history: {}, seq: 0 };
}

// ---------- Xác thực Zoho OAuth ----------

let cachedToken: { value: string; expiresAt: number } | null = null;

/**
 * Access token Zoho chỉ sống ~1 giờ. Nếu có SDP_REFRESH_TOKEN + SDP_CLIENT_ID + SDP_CLIENT_SECRET thì tự xin
 * token mới khi hết hạn; nếu không thì dùng SDP_ACCESS_TOKEN cố định.
 */
async function accessToken(force = false): Promise<string> {
  const { SDP_REFRESH_TOKEN: refresh, SDP_CLIENT_ID: clientId, SDP_CLIENT_SECRET: secret } = process.env;
  if (refresh && clientId && secret) {
    if (!force && cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;
    const accounts = (process.env.SDP_ACCOUNTS_URL || "https://accounts.zoho.com").replace(/\/$/, "");
    const url = `${accounts}/oauth/v2/token?${new URLSearchParams({ refresh_token: refresh, client_id: clientId, client_secret: secret, grant_type: "refresh_token" })}`;
    const res = await fetch(url, { method: "POST", cache: "no-store" });
    const body = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string };
    if (!body.access_token) throw new HttpError(502, `Không xin được access token Zoho: ${body.error ?? res.status}`);
    cachedToken = { value: body.access_token, expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000 };
    return cachedToken.value;
  }
  const token = process.env.SDP_ACCESS_TOKEN;
  if (!token) throw new HttpError(500, "Thiếu SDP_ACCESS_TOKEN (hoặc bộ SDP_REFRESH_TOKEN / SDP_CLIENT_ID / SDP_CLIENT_SECRET)");
  return token;
}

/** GET tới ServiceDesk Plus API v3. Chỉ dùng để ĐỌC. */
async function sdpGet<T>(path: string, inputData?: unknown, retried = false): Promise<T> {
  const { baseUrl } = helpdeskConfig();
  const url = new URL(baseUrl + path);
  if (inputData) url.searchParams.set("input_data", JSON.stringify(inputData));
  const res = await fetch(url, {
    headers: { Authorization: `Zoho-oauthtoken ${await accessToken()}`, Accept: "application/vnd.manageengine.sdp.v3+json" },
    cache: "no-store",
  });
  if (res.status === 401) {
    if (!retried && process.env.SDP_REFRESH_TOKEN) {
      await accessToken(true);
      return sdpGet(path, inputData, true);
    }
    throw new HttpError(502, "ServiceDesk Plus từ chối token (access token Zoho chỉ sống ~1 giờ). Cập nhật SDP_ACCESS_TOKEN hoặc cấu hình refresh token.");
  }
  if (res.status === 404) throw new HttpError(404, "Không tìm thấy ticket");
  if (!res.ok) throw new HttpError(502, `ServiceDesk Plus trả lỗi ${res.status}`);
  return (await res.json()) as T;
}

// ---------- Đọc dữ liệu gốc ----------

const mockTickets = () => fixture as unknown as SdpRequest[];

/** API danh sách mặc định không trả priority, category, level, SLA… nên phải yêu cầu rõ. */
const LIST_FIELDS = [
  "display_id",
  "subject",
  "status",
  "priority",
  "urgency",
  "impact",
  "group",
  "category",
  "subcategory",
  "requester",
  "technician",
  "level",
  "sla",
  "site",
  "department",
  "mode",
  "created_time",
  "due_by_time",
  "last_updated_time",
  "resolved_time",
  "is_overdue",
];

async function fetchGroupRequests(): Promise<SdpRequest[]> {
  const { source, group } = helpdeskConfig();
  if (source === "mock") return mockTickets().filter((r) => r.group?.id === group.id);
  const all: SdpRequest[] = [];
  for (let start = 1, page = 0; page < 10; page++) {
    const body = await sdpGet<{ requests?: SdpRequest[]; list_info?: { has_more_rows?: boolean } }>("/requests", {
      list_info: {
        row_count: 100,
        start_index: start,
        sort_field: "created_time",
        sort_order: "desc",
        search_criteria: { field: "group.id", condition: "is", value: group.id },
        fields_required: LIST_FIELDS,
      },
    });
    all.push(...(body.requests ?? []));
    if (!body.list_info?.has_more_rows) break;
    start += 100;
  }
  return all;
}

async function fetchRequest(id: string): Promise<SdpRequest | null> {
  const { source } = helpdeskConfig();
  if (source === "mock") return mockTickets().find((r) => r.id === id) ?? null;
  if (!/^\d+$/.test(id)) return null;
  try {
    const body = await sdpGet<{ request?: SdpRequest }>(`/requests/${id}`);
    return body.request ?? null;
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) return null;
    throw e;
  }
}

async function fetchNotes(id: string): Promise<HelpdeskNote[]> {
  if (helpdeskConfig().source === "mock" || !/^\d+$/.test(id)) return [];
  type RawNote = { id: string; description?: string; created_time?: SdpTime; created_by?: SdpRef };
  const body = await sdpGet<{ notes?: RawNote[] }>(`/requests/${id}/notes`, { list_info: { row_count: 100 } });
  return (body.notes ?? []).map((n) => ({
    id: n.id,
    at: toIso(n.created_time) ?? "",
    author: n.created_by?.name ?? "—",
    text: htmlToText(n.description ?? ""),
    source: "sdp" as const,
  }));
}

// ---------- Chuẩn hóa ----------

function toIso(t?: SdpTime | null): string | null {
  const ms = Number(t?.value);
  return Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString() : null;
}

/** Bỏ HTML trong mô tả của ServiceDesk Plus, giữ xuống dòng. Không bao giờ render HTML từ hệ thống ngoài. */
export function htmlToText(html: string): string {
  return html
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/\s*(p|div|li|tr|h\d)\s*>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Giá trị sau khi ghép bản sửa: có key trong override thì lấy override (kể cả null = đã xóa). */
function pick<K extends keyof HelpdeskOverride>(o: HelpdeskOverride, key: K, original: HelpdeskOverride[K] | null | undefined) {
  return key in o ? (o[key] ?? null) : (original ?? null);
}

function normalize(store: HelpdeskStore, r: SdpRequest, source: "sdp" | "mock"): HelpdeskTicket {
  const o = store.overrides[r.id] ?? {};
  const requester = r.requester ? { name: r.requester.name, email: r.requester.email_id ?? null } : null;
  const technician = r.technician ? { id: r.technician.id, name: r.technician.name } : null;
  const dueBy = "dueBy" in o ? (o.dueBy ?? null) : toIso(r.due_by_time);
  const status = o.status ?? r.status?.name ?? "Open";
  return {
    id: r.id,
    displayId: r.display_id,
    subject: o.subject ?? r.subject,
    description: o.description ?? htmlToText(r.description ?? ""),
    status,
    priority: pick(o, "priority", r.priority?.name),
    urgency: pick(o, "urgency", r.urgency?.name),
    impact: pick(o, "impact", r.impact?.name),
    group: r.group ? { id: r.group.id, name: r.group.name } : null,
    category: pick(o, "category", r.category?.name),
    subcategory: pick(o, "subcategory", r.subcategory?.name),
    requester: o.requester ?? requester,
    technician: "technician" in o ? (o.technician ?? null) : technician,
    level: pick(o, "level", r.level?.name),
    sla: r.sla?.name ?? null,
    site: pick(o, "site", r.site?.name),
    department: pick(o, "department", r.department?.name),
    mode: pick(o, "mode", r.mode?.name),
    createdAt: toIso(r.created_time),
    updatedAt: store.history[r.id]?.at(-1)?.at ?? toIso(r.last_updated_time),
    dueBy,
    resolvedAt: toIso(r.resolved_time),
    // Hạn xử lý bị sửa thì tính lại "quá hạn" theo hạn mới.
    overdue: "dueBy" in o || "status" in o ? !!dueBy && Date.parse(dueBy) < Date.now() && !["Resolved", "Closed", "Canceled"].includes(status) : !!r.is_overdue,
    source,
    edited: Object.keys(o).length > 0 || (store.notes[r.id]?.length ?? 0) > 0,
  };
}

// ---------- Đọc cho route handlers ----------

export interface TicketFilters {
  status?: string[];
  priority?: string[];
  technician?: string;
  q?: string;
  overdue?: boolean;
  source?: "sdp" | "mock";
}

export async function listTickets(db: DB, f: TicketFilters = {}): Promise<HelpdeskTicket[]> {
  const store = db.helpdesk ?? emptyHelpdeskStore();
  const { source } = helpdeskConfig();
  const remote = (await fetchGroupRequests()).map((r) => normalize(store, r, source));
  const created = store.created.map((r) => normalize(store, r, "mock"));
  const q = f.q?.toLowerCase();
  return [...created, ...remote]
    .filter((t) => !f.status?.length || f.status.includes(t.status))
    .filter((t) => !f.priority?.length || (t.priority && f.priority.includes(t.priority)))
    .filter((t) => !f.technician || (f.technician === "none" ? !t.technician : t.technician?.id === f.technician || t.technician?.name === f.technician))
    .filter((t) => !f.overdue || t.overdue)
    .filter((t) => !f.source || t.source === f.source)
    .filter((t) => !q || [t.displayId, t.subject, t.requester?.name ?? "", t.requester?.email ?? "", t.description].some((s) => s.toLowerCase().includes(q)))
    .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
}

/** Chi tiết một ticket. Ticket không thuộc group Supply Portal được coi như không tồn tại (404). */
export async function getTicket(db: DB, id: string): Promise<HelpdeskTicket> {
  const store = db.helpdesk ?? emptyHelpdeskStore();
  const { source, group } = helpdeskConfig();
  const created = store.created.find((r) => r.id === id || r.display_id === id);
  const raw = created ?? (await fetchRequest(id));
  if (!raw || raw.group?.id !== group.id) throw new HttpError(404, "Không tìm thấy ticket trong group Supply Portal");
  const ticket = normalize(store, raw, created ? "mock" : source);
  const remoteNotes = created ? [] : await fetchNotes(raw.id);
  ticket.notes = [...remoteNotes, ...(store.notes[raw.id] ?? [])].sort((a, b) => a.at.localeCompare(b.at));
  ticket.history = store.history[raw.id] ?? [];
  return ticket;
}

// ---------- Danh mục (cho form sửa) ----------

export interface HelpdeskMeta {
  source: "sdp" | "mock";
  /** Danh mục lấy được từ ServiceDesk Plus hay đang dùng giá trị mặc định. */
  lookupsFrom: "sdp" | "default";
  statuses: string[];
  priorities: string[];
  urgencies: string[];
  impacts: string[];
  levels: string[];
  modes: string[];
  categories: string[];
  subcategories: string[];
  departments: string[];
  sites: string[];
  technicians: SdpRef[];
}

/** Mảng dữ liệu trong response danh mục của ServiceDesk Plus (key khác nhau theo endpoint). */
function listOf(body: Record<string, unknown>): SdpRef[] {
  const key = Object.keys(body).find((k) => k !== "response_status" && Array.isArray(body[k]));
  return key ? (body[key] as SdpRef[]) : [];
}

let metaCache: { at: number; value: HelpdeskMeta } | null = null;

/**
 * Danh mục cho form sửa ticket. Ở chế độ sdp: đọc từ ServiceDesk Plus; danh mục nào không đọc được thì dùng
 * giá trị mặc định (không làm hỏng cả form). Ở chế độ mock: giá trị mặc định + giá trị có trong dữ liệu giả lập.
 */
export async function helpdeskMeta(): Promise<HelpdeskMeta> {
  const { source } = helpdeskConfig();
  const merge = (base: string[], extra: (string | undefined | null)[]) => [...new Set([...base, ...extra.filter((x): x is string => !!x)])];

  if (source === "mock") {
    const t = mockTickets();
    const techs = new Map<string, SdpRef>();
    t.forEach((r) => r.technician?.id && techs.set(r.technician.id, { id: r.technician.id, name: r.technician.name }));
    return {
      source,
      lookupsFrom: "default",
      statuses: STATUSES,
      priorities: merge(DEFAULT_LOOKUPS.priorities, t.map((r) => r.priority?.name)),
      urgencies: DEFAULT_LOOKUPS.urgencies,
      impacts: DEFAULT_LOOKUPS.impacts,
      levels: merge(DEFAULT_LOOKUPS.levels, t.map((r) => r.level?.name)),
      modes: merge(DEFAULT_LOOKUPS.modes, t.map((r) => r.mode?.name)),
      categories: merge(DEFAULT_LOOKUPS.categories, t.map((r) => r.category?.name)),
      subcategories: merge(DEFAULT_LOOKUPS.subcategories, t.map((r) => r.subcategory?.name)),
      departments: merge(DEFAULT_LOOKUPS.departments, t.map((r) => r.department?.name)),
      sites: merge(DEFAULT_LOOKUPS.sites, t.map((r) => r.site?.name)),
      technicians: [...techs.values()],
    };
  }

  if (!metaCache || metaCache.at < Date.now() - 5 * 60_000) {
    const endpoints = ["priorities", "urgencies", "impacts", "levels", "modes", "categories", "departments", "sites", "technicians"] as const;
    const results = await Promise.allSettled(endpoints.map((e) => sdpGet<Record<string, unknown>>(`/${e}`, { list_info: { row_count: 100 } })));
    const got = Object.fromEntries(endpoints.map((e, i) => [e, results[i].status === "fulfilled" ? listOf(results[i].value) : []])) as Record<
      (typeof endpoints)[number],
      SdpRef[]
    >;
    const names = (e: Exclude<(typeof endpoints)[number], "technicians">) => {
      const live = [...new Set(got[e].map((x) => x.name))];
      return live.length ? live : DEFAULT_LOOKUPS[e];
    };
    const anyLive = results.some((r) => r.status === "fulfilled");
    const value: HelpdeskMeta = {
      source,
      lookupsFrom: anyLive ? "sdp" : "default",
      statuses: STATUSES,
      priorities: names("priorities"),
      urgencies: names("urgencies"),
      impacts: names("impacts"),
      levels: names("levels"),
      modes: names("modes"),
      categories: names("categories"),
      subcategories: DEFAULT_LOOKUPS.subcategories,
      departments: names("departments"),
      sites: names("sites"),
      technicians: got.technicians.map((x) => ({ id: x.id, name: x.name })),
    };
    // Không cache khi không đọc được gì (VD token hết hạn) để lần sau thử lại.
    if (!anyLive) return value;
    metaCache = { at: Date.now(), value };
  }
  return metaCache.value;
}

// ---------- GHI (giả lập) ----------

/** Các trường dạng danh mục: giá trị phải nằm trong danh mục tương ứng; null để xóa (trừ trường bắt buộc). */
const CHOICE_FIELDS = [
  { key: "status", label: "Trạng thái", list: "statuses", required: true },
  { key: "priority", label: "Ưu tiên", list: "priorities" },
  { key: "urgency", label: "Urgency", list: "urgencies" },
  { key: "impact", label: "Impact", list: "impacts" },
  { key: "level", label: "Level", list: "levels" },
  { key: "category", label: "Danh mục", list: "categories" },
  { key: "mode", label: "Kênh tạo", list: "modes" },
  { key: "department", label: "Phòng ban", list: "departments" },
  { key: "site", label: "Site", list: "sites" },
] as const;

export interface TicketPatch {
  subject?: unknown;
  description?: unknown;
  status?: unknown;
  priority?: unknown;
  urgency?: unknown;
  impact?: unknown;
  level?: unknown;
  category?: unknown;
  /** Danh mục con: nhập tự do (gợi ý từ danh mục). */
  subcategory?: unknown;
  mode?: unknown;
  department?: unknown;
  site?: unknown;
  /** Hạn xử lý: chuỗi thời gian ISO, hoặc null để xóa. */
  dueBy?: unknown;
  /** id kỹ thuật viên (theo danh mục), hoặc null để bỏ phân công. */
  technicianId?: unknown;
  requesterName?: unknown;
  requesterEmail?: unknown;
  /** Thêm một ghi chú. */
  note?: unknown;
}

const show = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));

/**
 * Sửa ticket — GIẢ LẬP: lưu vào db.helpdesk, không gọi PUT lên ServiceDesk Plus.
 * Chỉ ticket thuộc group Supply Portal mới sửa được; group không sửa được.
 */
export async function updateTicket(db: DB, id: string, patch: TicketPatch, actor: string): Promise<HelpdeskTicket> {
  db.helpdesk ??= emptyHelpdeskStore();
  const store = db.helpdesk;
  const current = await getTicket(db, id);
  const meta = await helpdeskMeta();
  const o: HelpdeskOverride = { ...(store.overrides[current.id] ?? {}) };
  const changes: string[] = [];
  const record = (label: string, from: unknown, to: unknown) => changes.push(`${label}: ${show(from)} → ${show(to)}`);

  if ((patch as Record<string, unknown>).group !== undefined) throw new HttpError(400, "Không đổi được group: ticket phải thuộc group Supply Portal");

  if (patch.subject !== undefined) {
    const subject = typeof patch.subject === "string" ? patch.subject.trim().slice(0, 250) : "";
    if (!subject) throw new HttpError(400, "Tiêu đề không được trống");
    if (subject !== current.subject) record("Tiêu đề", current.subject, subject), (o.subject = subject);
  }
  if (patch.description !== undefined) {
    if (typeof patch.description !== "string") throw new HttpError(400, "Mô tả phải là chuỗi");
    const description = patch.description.trim().slice(0, 20000);
    if (description !== current.description) changes.push("Mô tả: đã sửa"), (o.description = description);
  }

  for (const f of CHOICE_FIELDS) {
    const value = patch[f.key];
    if (value === undefined) continue;
    const options = meta[f.list] as string[];
    if (value === null || value === "") {
      if ("required" in f && f.required) throw new HttpError(400, `${f.label} không được trống`);
      if (current[f.key] !== null) record(f.label, current[f.key], null), ((o as Record<string, unknown>)[f.key] = null);
      continue;
    }
    if (typeof value !== "string" || value.length > 100) throw new HttpError(400, `${f.label} không hợp lệ`);
    // Danh mục rỗng (VD phòng ban khi không đọc được) thì chấp nhận giá trị nhập tay.
    if (options.length && !options.includes(value) && value !== current[f.key]) {
      throw new HttpError(400, `${f.label} phải là một trong: ${options.join(", ")}`);
    }
    if (value !== current[f.key]) {
      record(f.label, current[f.key], value);
      (o as Record<string, unknown>)[f.key] = value;
    }
  }

  if (patch.subcategory !== undefined) {
    const sub = typeof patch.subcategory === "string" ? patch.subcategory.trim().slice(0, 100) || null : patch.subcategory === null ? null : undefined;
    if (sub === undefined) throw new HttpError(400, "Danh mục con không hợp lệ");
    if (sub !== current.subcategory) record("Danh mục con", current.subcategory, sub), (o.subcategory = sub);
  }

  if (patch.dueBy !== undefined) {
    let due: string | null = null;
    if (patch.dueBy !== null && patch.dueBy !== "") {
      const ms = typeof patch.dueBy === "string" ? Date.parse(patch.dueBy) : NaN;
      if (!Number.isFinite(ms)) throw new HttpError(400, "Hạn xử lý phải là thời gian hợp lệ (ISO 8601)");
      due = new Date(ms).toISOString();
    }
    if (due !== current.dueBy) {
      record("Hạn xử lý", current.dueBy && formatDate(current.dueBy), due && formatDate(due));
      o.dueBy = due;
    }
  }

  if (patch.technicianId !== undefined) {
    let tech: SdpRef | null = null;
    if (patch.technicianId !== null && patch.technicianId !== "") {
      tech = meta.technicians.find((t) => t.id === patch.technicianId) ?? null;
      if (!tech) throw new HttpError(400, "Kỹ thuật viên không tồn tại");
    }
    if ((tech?.id ?? null) !== (current.technician?.id ?? null)) {
      record("Kỹ thuật viên", current.technician?.name, tech?.name);
      o.technician = tech;
    }
  }

  if (patch.requesterName !== undefined || patch.requesterEmail !== undefined) {
    const name = patch.requesterName !== undefined ? (typeof patch.requesterName === "string" ? patch.requesterName.trim().slice(0, 100) : "") : (current.requester?.name ?? "");
    if (!name) throw new HttpError(400, "Tên người yêu cầu không được trống");
    let email = current.requester?.email ?? null;
    if (patch.requesterEmail !== undefined) {
      email = typeof patch.requesterEmail === "string" && patch.requesterEmail.trim() ? patch.requesterEmail.trim().toLowerCase() : null;
      if (email && !EMAIL_RE.test(email)) throw new HttpError(400, "Email người yêu cầu không hợp lệ");
    }
    if (name !== current.requester?.name || email !== (current.requester?.email ?? null)) {
      record("Người yêu cầu", current.requester ? `${current.requester.name} <${current.requester.email ?? ""}>` : null, `${name} <${email ?? ""}>`);
      o.requester = { name, email };
    }
  }

  let note: HelpdeskNote | undefined;
  if (patch.note !== undefined) {
    const text = typeof patch.note === "string" ? patch.note.trim().slice(0, 4000) : "";
    if (!text) throw new HttpError(400, "Ghi chú không được trống");
    note = { id: `mock-note-${++store.seq}`, at: new Date().toISOString(), author: actor, text, source: "mock" };
  }
  if (!changes.length && !note) throw new HttpError(400, "Không có thay đổi nào");

  store.overrides[current.id] = o;
  if (note) (store.notes[current.id] ??= []).push(note), changes.push("Thêm ghi chú");
  (store.history[current.id] ??= []).push({ at: new Date().toISOString(), by: actor, changes });
  return getTicket(db, current.id);
}

/** Tạo ticket — GIẢ LẬP POST /requests lên ServiceDesk Plus, vào group Supply Portal. */
export function createTicket(
  db: DB,
  input: { subject: string; description: string; requester: { name: string; email: string }; priority?: string; subcategory?: string },
): SdpRequest {
  db.helpdesk ??= emptyHelpdeskStore();
  const store = db.helpdesk;
  const { group } = helpdeskConfig();
  const n = ++store.seq;
  const now = { value: String(Date.now()) };
  const ticket: SdpRequest = {
    id: `mock-new-${n}`,
    display_id: `M-${String(n).padStart(4, "0")}`,
    subject: input.subject.slice(0, 250),
    description: input.description,
    status: { name: "Open" },
    priority: { name: input.priority ?? "Medium" },
    group,
    category: { name: "Supply Portal" },
    subcategory: input.subcategory ? { name: input.subcategory } : null,
    requester: { name: input.requester.name, email_id: input.requester.email },
    technician: null,
    mode: { name: "Web Form" },
    created_time: now,
    last_updated_time: now,
    is_overdue: false,
  };
  store.created.unshift(ticket);
  store.created = store.created.slice(0, 500);
  return ticket;
}
