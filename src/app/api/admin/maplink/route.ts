// Mở link Google Maps rút gọn (maps.app.goo.gl/…) để lấy toạ độ. Chỉ đi theo các tên miền Google, chỉ cho admin.
import { isAdmin } from "@/lib/admin-auth";
import { mapQueryFromText } from "@/lib/maps";

export const dynamic = "force-dynamic";
const GOOGLE = /^(maps\.app\.goo\.gl|goo\.gl|((www|maps|consent)\.)?google\.(com|com\.vn))$/i;

export async function GET(req: Request) {
  if (!isAdmin(req)) return Response.json({ ok: false, error: "Sai mật khẩu" }, { status: 401 });
  let u: URL;
  try { u = new URL(new URL(req.url).searchParams.get("url") ?? ""); } catch { return Response.json({ ok: false, error: "Link không hợp lệ" }, { status: 400 }); }
  for (let hop = 0; hop < 6; hop++) {
    if (u.protocol !== "https:" || !GOOGLE.test(u.hostname)) return Response.json({ ok: false, error: "Chỉ nhận link Google Maps" }, { status: 400 });
    if (u.hostname.startsWith("consent.")) { const c = u.searchParams.get("continue"); if (!c) break; u = new URL(c); continue; }
    const q = mapQueryFromText(u.href);
    if (q && !/goo\.gl$/i.test(u.hostname)) return Response.json({ ok: true, query: q });
    let res: Response;
    try { res = await fetch(u, { redirect: "manual", cache: "no-store" }); } catch { return Response.json({ ok: false, error: "Không mở được link" }, { status: 502 }); }
    const loc = res.headers.get("location");
    if (!loc) break;
    u = new URL(loc, u);
  }
  const q = mapQueryFromText(u.href);
  return q ? Response.json({ ok: true, query: q }) : Response.json({ ok: false, error: "Không tìm thấy vị trí trong link" }, { status: 422 });
}
