// Đọc / ghi nội dung thiệp trên Vercel Blob (thiệp chính: site-config/, thiệp khác: cards/<mã>/). Chỉ chạy phía máy chủ.
// Chưa bật Blob (thiếu BLOB_READ_WRITE_TOKEN) → dùng nội dung trong wedding.ts như cũ.
import { del, list, put } from "@vercel/blob";
import { unstable_cache } from "next/cache";
import { defaultSite, mergeSite, type SiteData } from "./site-data";

const prefixOf = (card: string) => (card ? `cards/${card}/` : "site-config/");
const KEEP = 5; // giữ 5 bản lưu gần nhất
export const SITE_TAG = "site";
export const hasBlob = () => !!process.env.BLOB_READ_WRITE_TOKEN;

const newestFirst = <T extends { uploadedAt: Date | string }>(a: T, b: T) => +new Date(b.uploadedAt) - +new Date(a.uploadedAt);

/** Bản mới nhất, đọc thẳng từ Blob (không cache). null = chưa lưu lần nào */
export async function readSite(card = ""): Promise<SiteData | null> {
  if (!hasBlob()) return null;
  const { blobs } = await list({ prefix: prefixOf(card) });
  const latest = blobs.sort(newestFirst)[0];
  if (!latest) return null;
  const r = await fetch(latest.url, { cache: "no-store" });
  if (!r.ok) throw new Error(`Không đọc được cấu hình (${r.status})`);
  return mergeSite(await r.json());
}

export async function listCards(): Promise<string[]> {
  if (!hasBlob()) return [];
  const { folders } = await list({ prefix: "cards/", mode: "folded" });
  return folders.map((f) => f.split("/")[1]).sort();
}

/** Dùng cho trang thiệp: cache đến khi /admin lưu bản mới (hoặc tối đa 5 phút). null = không có thiệp này */
export const loadSite = unstable_cache(
  async (card: string = "") => {
    // Thiệp phụ mà Blob lỗi thì báo lỗi, đừng hiện nội dung (và số tài khoản) của thiệp khác
    if (card) return readSite(card);
    try { return (await readSite()) ?? defaultSite; } catch { return defaultSite; }
  },
  ["site-config"],
  { tags: [SITE_TAG], revalidate: 300 },
);

/** Xoá một thiệp phụ (không cho xoá thiệp chính). Giữ lại ảnh / nhạc vì thiệp khác có thể đang dùng chung */
export async function deleteSite(card: string) {
  if (!card) throw new Error("Không xoá được thiệp chính");
  const { blobs } = await list({ prefix: prefixOf(card) });
  if (blobs.length) await del(blobs.map((b) => b.url));
}

export async function saveSite(site: SiteData, card = "") {
  const prefix = prefixOf(card);
  const { url } = await put(`${prefix}site-${Date.now()}.json`, JSON.stringify(site), {
    access: "public",
    contentType: "application/json",
    addRandomSuffix: true,
  });
  // dọn bản cũ, giữ lại KEEP bản (không đụng bản vừa lưu)
  try {
    const { blobs } = await list({ prefix });
    const old = blobs.filter((b) => b.url !== url).sort(newestFirst).slice(KEEP - 1).map((b) => b.url);
    if (old.length) await del(old);
  } catch {}
  return url;
}
