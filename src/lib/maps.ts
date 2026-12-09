// Lấy vị trí từ link Google Maps người dùng dán vào: "vĩ độ,kinh độ" nếu link có toạ độ, không thì tên địa điểm.
const coord = (a: string, b: string) => {
  const lat = Number(a), lng = Number(b);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? `${lat.toFixed(6)},${lng.toFixed(6)}` : null;
};

export function mapQueryFromText(input: string): string | null {
  const s = input.trim();
  const raw = /^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/.exec(s); // dán thẳng toạ độ
  if (raw) return coord(raw[1], raw[2]);
  let url: URL;
  try { url = new URL(s); } catch { return null; }
  const t = decodeURIComponent(url.href);
  // !3d!4d = đúng ghim địa điểm; @lat,lng = tâm khung nhìn (kém chính xác hơn)
  const m = /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(t) ?? /@(-?\d+\.\d+),(-?\d+\.\d+)/.exec(t);
  if (m) return coord(m[1], m[2]);
  for (const k of ["q", "query", "ll", "destination", "daddr"]) {
    const v = url.searchParams.get(k)?.trim();
    if (!v) continue;
    const c = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/.exec(v);
    return c ? coord(c[1], c[2]) : v;
  }
  const place = /\/place\/([^/]+)/.exec(url.pathname);
  return place ? decodeURIComponent(place[1]).replace(/\+/g, " ") : null;
}

/** Link rút gọn (maps.app.goo.gl/…) phải nhờ máy chủ mở ra mới biết toạ độ */
export const isShortMapsLink = (s: string) => /^https:\/\/(maps\.app\.goo\.gl|goo\.gl)\//i.test(s.trim());
