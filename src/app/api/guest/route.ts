// API trung gian giữa thiệp và Google Sheet (Apps Script).
// Trình duyệt chỉ gọi /api/guest; đường dẫn Apps Script + mã bí mật nằm trong biến môi trường trên Vercel:
//   GOOGLE_SCRIPT_URL    = https://script.google.com/macros/s/.../exec
//   GOOGLE_SCRIPT_SECRET = (trùng SECRET trong google-apps-script/Code.gs)
// Chưa cài biến môi trường → trả 503, thiệp tự quay về lưu tạm trên máy khách như cũ.

import { cardParam } from "@/lib/card";
import { loadSite } from "@/lib/site-store";

/** Bên của thiệp (nhà trai / nhà gái) → ghi vào đúng trang tính. null = thiệp không tồn tại */
const sideOf = async (card: string) => (await loadSite(card))?.wedding.side ?? null;

export const dynamic = "force-dynamic";

const URL_ = process.env.GOOGLE_SCRIPT_URL;
const SECRET = process.env.GOOGLE_SCRIPT_SECRET;

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

/** Đọc JSON từ Apps Script; nhận về trang web (chưa cho "Bất kỳ ai", sai URL, chưa cấp quyền) thì báo rõ lý do */
async function scriptJson(r: Response) {
  const text = await r.text();
  try { return JSON.parse(text); } catch {
    throw new Error(`Apps Script trả về trang web (mã ${r.status}) thay vì dữ liệu: kiểm tra URL /exec, quyền truy cập "Bất kỳ ai" và đã cấp quyền cho script`);
  }
}

export async function GET(req: Request) {
  if (!URL_ || !SECRET) return json({ ok: false, error: "not configured" }, 503);
  const card = cardParam(req);
  if (card === null) return json({ ok: false, error: "bad card" }, 400);
  const side = await sideOf(card);
  if (!side) return json({ ok: false, error: "no such card" }, 404);
  try {
    const r = await fetch(`${URL_}?action=wishes&side=${side}&card=${card}&secret=${encodeURIComponent(SECRET)}`, { cache: "no-store", redirect: "follow" });
    const d = await scriptJson(r);
    if (!d.ok) return json({ ok: false, error: d.error ?? "script error" }, 502);
    return json({ ok: true, wishes: d.wishes });
  } catch (e) {
    return json({ ok: false, error: `upstream failed: ${(e as Error).message}` }, 502);
  }
}

export async function POST(req: Request) {
  if (!URL_ || !SECRET) return json({ ok: false, error: "not configured" }, 503);
  const card = cardParam(req);
  if (card === null) return json({ ok: false, error: "bad card" }, 400);
  const side = await sideOf(card);
  if (!side) return json({ ok: false, error: "no such card" }, 404);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ ok: false, error: "bad json" }, 400); }

  const type = b.type;
  const name = typeof b.name === "string" ? b.name.trim().slice(0, 120) : "";
  if (!name) return json({ ok: false, error: "missing name" }, 400);
  let payload: Record<string, unknown>;
  if (type === "rsvp") {
    if (b.attending !== "yes" && b.attending !== "no") return json({ ok: false, error: "bad attending" }, 400);
    payload = { type, name, attending: b.attending };
  } else if (type === "wish") {
    const message = typeof b.message === "string" ? b.message.trim().slice(0, 2000) : "";
    if (!message) return json({ ok: false, error: "missing message" }, 400);
    payload = { type, name, message };
  } else {
    return json({ ok: false, error: "bad type" }, 400);
  }

  try {
    const r = await fetch(URL_, {
      method: "POST",
      headers: { "content-type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ ...payload, card, side, secret: SECRET }),
      redirect: "follow",
      cache: "no-store",
    });
    const d = await scriptJson(r);
    if (!d.ok) return json({ ok: false, error: d.error ?? "script error" }, 502);
    return json({ ok: true, createdAt: d.createdAt });
  } catch (e) {
    return json({ ok: false, error: `upstream failed: ${(e as Error).message}` }, 502);
  }
}
