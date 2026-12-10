// Lưu "Xác nhận tham dự" + "Lời chúc" vào Google Sheet qua /api/guest (mọi khách thấy lời chúc của nhau).
// Không lưu tạm trên máy khách nữa: gửi không được thì báo lỗi để khách gửi lại.

import { currentCard } from "./card";

export type Wish = { name: string; message: string; createdAt: string };
export type Rsvp = { name: string; attending: "yes" | "no"; createdAt: string };

// Mỗi thiệp một sổ lưu bút riêng
const api = () => `/api/guest?card=${currentCard()}`;
const FAIL = "Chưa gửi được, vui lòng kiểm tra mạng và thử lại.";

async function post(body: Record<string, unknown>): Promise<{ createdAt?: string }> {
  let d: { ok?: boolean; createdAt?: string };
  try {
    const r = await fetch(api(), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    d = await r.json();
  } catch {
    throw new Error(FAIL);
  }
  if (!d.ok) throw new Error(FAIL);
  return d;
}

/** Lời chúc trên Google Sheet (lỗi → rỗng, thiệp vẫn hiện lời chúc mẫu) */
export async function listWishes(): Promise<Wish[]> {
  try {
    const r = await fetch(api(), { cache: "no-store" });
    const d = await r.json();
    if (d.ok && Array.isArray(d.wishes)) return d.wishes as Wish[];
  } catch {}
  return [];
}

export async function addWish(w: Omit<Wish, "createdAt">): Promise<Wish> {
  const d = await post({ type: "wish", ...w });
  return { ...w, createdAt: d.createdAt ?? new Date().toISOString() };
}

export async function addRsvp(r: Omit<Rsvp, "createdAt">): Promise<void> {
  await post({ type: "rsvp", ...r });
}
