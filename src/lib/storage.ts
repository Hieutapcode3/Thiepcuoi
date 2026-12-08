// Lưu "Xác nhận tham dự" + "Lời chúc".
// Đã cài Google Sheet (biến môi trường trên Vercel) → gửi qua /api/guest, mọi khách đều thấy lời chúc của nhau.
// Chưa cài / lỗi mạng → lưu tạm trong trình duyệt của khách (chỉ máy đó thấy), thiệp vẫn chạy bình thường.

export type Wish = { name: string; message: string; createdAt: string };
export type Rsvp = { name: string; attending: "yes" | "no"; createdAt: string };

const KEYS = { wishes: "thiep:wishes", rsvp: "thiep:rsvp" };
const API = "/api/guest";

function read<T>(key: string): T[] {
  try { return JSON.parse(localStorage.getItem(key) || "[]"); } catch { return []; }
}
function write<T>(key: string, v: T[]) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch {}
}

async function post(body: Record<string, unknown>): Promise<{ ok: boolean; createdAt?: string }> {
  try {
    const r = await fetch(API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return await r.json();
  } catch {
    return { ok: false };
  }
}

export async function listWishes(): Promise<Wish[]> {
  try {
    const r = await fetch(API, { cache: "no-store" });
    const d = await r.json();
    if (d.ok && Array.isArray(d.wishes)) return d.wishes as Wish[];
  } catch {}
  return read<Wish>(KEYS.wishes);
}

export async function addWish(w: Omit<Wish, "createdAt">): Promise<Wish> {
  const d = await post({ type: "wish", ...w });
  const item = { ...w, createdAt: d.createdAt ?? new Date().toISOString() };
  if (!d.ok) write(KEYS.wishes, [item, ...read<Wish>(KEYS.wishes)]);
  return item;
}

export async function addRsvp(r: Omit<Rsvp, "createdAt">): Promise<void> {
  const d = await post({ type: "rsvp", ...r });
  if (!d.ok) write(KEYS.rsvp, [{ ...r, createdAt: new Date().toISOString() }, ...read<Rsvp>(KEYS.rsvp)]);
}
