// Nội dung thiệp = wedding.ts + intro.ts (mặc định), có thể bị ghi đè bởi bản đã lưu ở trang /admin.
import { wedding, type Wedding } from "@/data/wedding";
import { introConfig, type IntroConfig } from "@/data/intro";

export type SiteData = { wedding: Wedding; intro: IntroConfig };
export const defaultSite: SiteData = { wedding, intro: introConfig };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** Ghép bản đã lưu lên mặc định (2 tầng), để trường mới thêm vào code sau này không bị thiếu */
function merge<T>(base: T, over: unknown): T {
  if (!isObj(over) || !isObj(base)) return base;
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(over)) {
    if (!(k in out) || v === undefined) continue;
    out[k] = isObj(out[k]) && isObj(v) ? { ...(out[k] as object), ...v } : v;
  }
  return out as T;
}

/** Tên đứng trước / đứng sau: thiệp nhà gái đưa cô dâu lên trước */
export const couple = (w: Wedding) => (w.side === "gai" ? [w.bride, w.groom] : [w.groom, w.bride]);

/** "Tên nhà hàng, địa chỉ" — bỏ phần trống để không thừa dấu phẩy */
export const venueLine = (r: { venueName: string; address: string }) => [r.venueName, r.address].map((s) => s.trim()).filter(Boolean).join(", ");

/** Hệ số cỡ chữ của một phần thiệp = toàn bộ × phần đó */
export const fontScaleOf = (w: Wedding, part: keyof Wedding["fontScale"]) => (w.fontScale.all || 1) * (w.fontScale[part] || 1);

export function mergeSite(raw: unknown): SiteData {
  const r = isObj(raw) ? raw : {};
  return { wedding: merge(defaultSite.wedding, r.wedding), intro: merge(defaultSite.intro, r.intro) };
}
