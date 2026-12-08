import { revalidatePath, revalidateTag } from "next/cache";
import { isAdmin } from "@/lib/admin-auth";
import { mergeSite } from "@/lib/site-data";
import { hasBlob, readSite, saveSite, SITE_TAG } from "@/lib/site-store";

export const dynamic = "force-dynamic";

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "cache-control": "no-store" } });

/** Đăng nhập + lấy nội dung hiện tại */
export async function GET(req: Request) {
  if (!process.env.ADMIN_PASSWORD) return json({ ok: false, error: "Chưa đặt ADMIN_PASSWORD trên Vercel / .env.local" }, 503);
  if (!isAdmin(req)) return json({ ok: false, error: "Sai mật khẩu" }, 401);
  try {
    return json({ ok: true, storage: hasBlob(), site: await readSite() });
  } catch (e) {
    return json({ ok: false, error: (e as Error).message }, 502);
  }
}

/** Lưu nội dung mới → trang chính cập nhật ngay */
export async function POST(req: Request) {
  if (!isAdmin(req)) return json({ ok: false, error: "Sai mật khẩu" }, 401);
  if (!hasBlob()) return json({ ok: false, error: "Chưa bật Vercel Blob (thiếu BLOB_READ_WRITE_TOKEN)" }, 503);
  const text = await req.text();
  if (text.length > 500_000) return json({ ok: false, error: "Dữ liệu quá lớn" }, 413);
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return json({ ok: false, error: "Dữ liệu không hợp lệ" }, 400); }
  const r = raw as { wedding?: unknown; intro?: unknown } | null;
  if (!r || typeof r.wedding !== "object" || typeof r.intro !== "object") return json({ ok: false, error: "Thiếu wedding / intro" }, 400);
  try {
    await saveSite(mergeSite(raw));
  } catch (e) {
    return json({ ok: false, error: `Lưu thất bại: ${(e as Error).message}` }, 502);
  }
  revalidateTag(SITE_TAG);
  revalidatePath("/", "layout");
  return json({ ok: true });
}
