// Đọc / ghi nội dung thiệp trên Vercel Blob (thư mục site-config/). Chỉ chạy phía máy chủ.
// Chưa bật Blob (thiếu BLOB_READ_WRITE_TOKEN) → dùng nội dung trong wedding.ts như cũ.
import { del, list, put } from "@vercel/blob";
import { unstable_cache } from "next/cache";
import { defaultSite, mergeSite, type SiteData } from "./site-data";

const PREFIX = "site-config/";
const KEEP = 5; // giữ 5 bản lưu gần nhất
export const SITE_TAG = "site";
export const hasBlob = () => !!process.env.BLOB_READ_WRITE_TOKEN;

const newestFirst = <T extends { uploadedAt: Date | string }>(a: T, b: T) => +new Date(b.uploadedAt) - +new Date(a.uploadedAt);

/** Bản mới nhất, đọc thẳng từ Blob (không cache) */
export async function readSite(): Promise<SiteData> {
  if (!hasBlob()) return defaultSite;
  const { blobs } = await list({ prefix: PREFIX });
  const latest = blobs.sort(newestFirst)[0];
  if (!latest) return defaultSite;
  const r = await fetch(latest.url, { cache: "no-store" });
  if (!r.ok) throw new Error(`Không đọc được cấu hình (${r.status})`);
  return mergeSite(await r.json());
}

/** Dùng cho trang chính: cache đến khi /admin lưu bản mới (hoặc tối đa 5 phút nếu Blob lỗi tạm thời) */
export const loadSite = unstable_cache(
  async () => {
    try { return await readSite(); } catch { return defaultSite; }
  },
  ["site-config"],
  { tags: [SITE_TAG], revalidate: 300 },
);

export async function saveSite(site: SiteData) {
  const { url } = await put(`${PREFIX}site-${Date.now()}.json`, JSON.stringify(site), {
    access: "public",
    contentType: "application/json",
    addRandomSuffix: true,
  });
  // dọn bản cũ, giữ lại KEEP bản (không đụng bản vừa lưu)
  try {
    const { blobs } = await list({ prefix: PREFIX });
    const old = blobs.filter((b) => b.url !== url).sort(newestFirst).slice(KEEP - 1).map((b) => b.url);
    if (old.length) await del(old);
  } catch {}
  return url;
}
