"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { upload } from "@vercel/blob/client";
import Invitation from "../Invitation";
import { SiteProvider } from "@/lib/site";
import { currentCard, isCard } from "@/lib/card";
import type { SiteData } from "@/lib/site-data";
import { BANK_BIN } from "@/lib/vietqr";

/**
 * Trang /admin: sửa nội dung thiệp, tải ảnh / nhạc, xem trước ngay bên cạnh, bấm Lưu là trang chính cập nhật.
 * Dữ liệu lưu trên Vercel Blob (xem src/lib/site-store.ts), mật khẩu = ADMIN_PASSWORD.
 */

type Path = (string | number)[];
const PW_KEY = "thiep-admin-pw";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const getIn = (o: any, p: Path) => p.reduce((v, k) => v?.[k], o);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function setIn(o: any, p: Path, v: unknown): any {
  if (!p.length) return v;
  const [k, ...rest] = p;
  const c = Array.isArray(o) ? [...o] : { ...o };
  c[k] = setIn(o?.[k], rest, v);
  return c;
}

/** Thu nhỏ ảnh (cạnh dài ≤ 1600px) và chuyển WebP trước khi tải lên */
async function shrinkImage(file: File, max = 1600): Promise<File> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Không xử lý được ảnh"))), "image/webp", 0.84));
  const ext = blob.type === "image/webp" ? "webp" : blob.type === "image/png" ? "png" : "jpg"; // Safari cũ không xuất được WebP
  return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.${ext}`, { type: blob.type });
}
const safeName = (n: string) => n.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").replace(/[^a-zA-Z0-9.-]+/g, "-").slice(-60);

const inputCls = "w-full rounded-md border border-neutral-300 bg-white px-2 py-1.5 text-[13px] focus:border-neutral-800 focus:outline-none";
const btnCls = "rounded-md border border-neutral-300 px-2 py-1 text-[12px] hover:bg-neutral-100 disabled:opacity-40";

const INTRO_SLIDERS: { k: string; label: string; min: number; max: number; step: number; unit?: string }[] = [
  { k: "startDelayMs", label: "Chờ trước khi rơi", min: 0, max: 2000, step: 50, unit: "ms" },
  { k: "fallMs", label: "Thời gian rơi", min: 300, max: 3000, step: 50, unit: "ms" },
  { k: "bounce", label: "Độ nảy", min: 0, max: 1, step: 0.05, unit: "%" },
  { k: "holdMs", label: "Dừng trước khi mở", min: 0, max: 2000, step: 50, unit: "ms" },
  { k: "openSpeed", label: "Tốc độ mở phong bì", min: 0.4, max: 2.5, step: 0.05, unit: "×" },
  { k: "openMs", label: "Thời gian xem ở giữa", min: 600, max: 6000, step: 100, unit: "ms" },
  { k: "shrinkMs", label: "Thời gian thu nhỏ", min: 300, max: 3000, step: 50, unit: "ms" },
  { k: "centerSize", label: "Độ to khi ở giữa", min: 0.3, max: 0.9, step: 0.01, unit: "%" },
  { k: "dim", label: "Độ tối nền", min: 0, max: 0.95, step: 0.05, unit: "%" },
  { k: "blur", label: "Làm mờ nền", min: 0, max: 10, step: 0.5, unit: "px" },
];
const fmt = (v: number, unit?: string) => (unit === "%" ? `${Math.round(v * 100)}%` : unit === "×" ? `${v.toFixed(2)}×` : `${v}${unit ?? ""}`);

export default function AdminEditor() {
  const [pw, setPw] = useState("");
  const [authed, setAuthed] = useState(false);
  const [loginErr, setLoginErr] = useState("");
  const [site, setSite] = useState<SiteData | null>(null);
  const [saved, setSaved] = useState<SiteData | null>(null);
  const [storage, setStorage] = useState(true);
  const [status, setStatus] = useState<{ kind: "ok" | "err" | "busy"; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null); // đang tải file nào
  const [panel, setPanel] = useState(true);
  const [mode, setMode] = useState<"edit" | "play">("edit");
  const [run, setRun] = useState(0);
  const [card, setCard] = useState(""); // "" = thiệp chính
  const [cards, setCards] = useState<string[]>([]);

  const dirty = !!site && JSON.stringify(site) !== JSON.stringify(saved);

  const login = async (password: string) => {
    setLoginErr("");
    try {
      const c = currentCard();
      const r = await fetch(`/api/admin/site?card=${c}`, { headers: { "x-admin-password": password }, cache: "no-store" });
      const d = await r.json();
      if (!d.ok) { setLoginErr(d.error || "Không đăng nhập được"); sessionStorage.removeItem(PW_KEY); return; }
      try { sessionStorage.setItem(PW_KEY, password); } catch {}
      setCard(c); setCards(d.cards);
      setPw(password); setSite(d.site); setSaved(d.exists ? d.site : null); setStorage(d.storage); setAuthed(true);
    } catch {
      setLoginErr("Lỗi mạng, thử lại");
    }
  };
  useEffect(() => {
    let p: string | null = null;
    try { p = sessionStorage.getItem(PW_KEY); } catch {}
    if (p) void login(p);
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = (p: Path, v: unknown) => setSite((s) => setIn(s, p, v));
  const val = (p: Path) => getIn(site, p);

  const save = async () => {
    if (!site) return;
    setStatus({ kind: "busy", text: "Đang lưu…" });
    try {
      const r = await fetch(`/api/admin/site?card=${card}`, { method: "POST", headers: { "content-type": "application/json", "x-admin-password": pw }, body: JSON.stringify(site) });
      const d = await r.json();
      if (!d.ok) throw new Error(d.error);
      setSaved(site);
      if (card && !cards.includes(card)) setCards([...cards, card]);
      setStatus({ kind: "ok", text: `Đã lưu ✓ Link thiệp: ${location.origin}/${card}` });
    } catch (e) {
      setStatus({ kind: "err", text: (e as Error).message || "Lưu thất bại" });
    }
  };

  const removeCard = async () => {
    if (!confirm(`Xoá hẳn thiệp /${card}? Khách mở link này sẽ không thấy thiệp nữa. Không hoàn tác được.`)) return;
    setStatus({ kind: "busy", text: "Đang xoá…" });
    try {
      const r = await fetch(`/api/admin/site?card=${card}`, { method: "DELETE", headers: { "x-admin-password": pw } });
      const d = await r.json();
      if (!d.ok) throw new Error(d.error);
      setSaved(site); // hết "chưa lưu" để trình duyệt không hỏi khi chuyển trang
      setTimeout(() => { location.href = "/admin"; });
    } catch (e) {
      setStatus({ kind: "err", text: (e as Error).message || "Xoá thất bại" });
    }
  };

  const uploadFile = async (file: File, folder: "photos" | "music", tag: string): Promise<string | null> => {
    setBusy(tag);
    setStatus(null);
    try {
      const f = folder === "photos" ? await shrinkImage(file) : file;
      const b = await upload(`${folder}/${Date.now()}-${safeName(f.name)}`, f, { access: "public", handleUploadUrl: "/api/admin/upload", clientPayload: pw });
      return b.url;
    } catch (e) {
      setStatus({ kind: "err", text: `Tải lên thất bại: ${(e as Error).message}` });
      return null;
    } finally {
      setBusy(null);
    }
  };

  // Xem trước: chế độ sửa thì tắt nhạc + hiệu ứng mở thiệp cho đỡ phiền
  const preview = useMemo<SiteData | null>(() => {
    if (!site) return null;
    if (mode === "play") return site;
    return { wedding: { ...site.wedding, music: { ...site.wedding.music, url: "" } }, intro: { ...site.intro, enabled: false } };
  }, [site, mode]);
  const previewKey = site ? `${mode}|${run}|${site.wedding.heroPhoto}|${site.wedding.album.join(",")}|${mode === "play" ? site.wedding.music.url : ""}` : "";

  if (!authed || !site || !preview) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-neutral-100 p-4 font-ui">
        <form onSubmit={(e) => { e.preventDefault(); void login(pw); }} className="w-full max-w-xs rounded-xl bg-white p-6 shadow-lg">
          <h1 className="text-lg font-semibold text-neutral-900">Chỉnh sửa thiệp</h1>
          <p className="mt-1 text-[12px] text-neutral-500">Nhập mật khẩu quản trị (ADMIN_PASSWORD).</p>
          <input type="password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} className={`${inputCls} mt-4`} placeholder="Mật khẩu" aria-label="Mật khẩu" />
          {loginErr && <p className="mt-2 text-[12px] text-red-600">{loginErr}</p>}
          <button className="mt-4 w-full rounded-md bg-neutral-900 py-2 text-[13px] font-medium text-white">Đăng nhập</button>
        </form>
      </main>
    );
  }

  // ---- các ô nhập (hàm thường, không phải component → ô không mất focus khi gõ) ----
  const field = (label: string, p: Path, type: "text" | "date" | "time" | "number" | "textarea" = "text", extra?: { list?: string; onChange?: (v: string) => void }) => (
    <label className="block" key={p.join(".")}>
      <span className="mb-0.5 block text-[11px] text-neutral-500">{label}</span>
      {type === "textarea" ? (
        <textarea rows={3} value={val(p) ?? ""} onChange={(e) => set(p, e.target.value)} className={`${inputCls} resize-y`} />
      ) : (
        <input
          type={type}
          list={extra?.list}
          value={val(p) ?? ""}
          onChange={(e) => (extra?.onChange ? extra.onChange(e.target.value) : set(p, type === "number" ? Number(e.target.value) : e.target.value))}
          className={inputCls}
        />
      )}
    </label>
  );
  const row = (...children: ReactNode[]) => <div className="grid grid-cols-2 gap-2">{children}</div>;
  const section = (title: string, children: ReactNode, open = false) => (
    <details open={open} className="group border-b border-neutral-200 py-2">
      <summary className="cursor-pointer select-none py-1 text-[13px] font-semibold text-neutral-800">{title}</summary>
      <div className="mt-2 space-y-2">{children}</div>
    </details>
  );
  /** Danh sách có nút ↑ ↓ ✕ và “Thêm” */
  const listEditor = <T,>(p: Path, item: (i: number) => ReactNode, blank: T | null, addLabel = "+ Thêm") => {
    const arr: T[] = val(p) ?? [];
    const move = (i: number, d: number) => { const a = [...arr]; const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; set(p, a); };
    return (
      <div className="space-y-2">
        {arr.map((_, i) => (
          <div key={i} className="rounded-md border border-neutral-200 bg-neutral-50 p-2">
            {item(i)}
            <div className="mt-1.5 flex justify-end gap-1">
              <button type="button" className={btnCls} disabled={i === 0} onClick={() => move(i, -1)} aria-label="Lên">↑</button>
              <button type="button" className={btnCls} disabled={i === arr.length - 1} onClick={() => move(i, 1)} aria-label="Xuống">↓</button>
              <button type="button" className={btnCls} onClick={() => set(p, arr.filter((_, j) => j !== i))} aria-label="Xoá">✕</button>
            </div>
          </div>
        ))}
        {blank !== null && <button type="button" className={btnCls} onClick={() => set(p, [...arr, blank])}>{addLabel}</button>}
      </div>
    );
  };
  const filePick = (label: string, accept: string, multiple: boolean, onFiles: (files: File[]) => void, tag: string) => (
    <label className={`${btnCls} inline-block cursor-pointer ${busy ? "pointer-events-none opacity-50" : ""}`}>
      {busy === tag ? "Đang tải…" : label}
      <input type="file" accept={accept} multiple={multiple} className="sr-only" disabled={!!busy || !storage}
        onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ""; if (fs.length) onFiles(fs); }} />
    </label>
  );

  const w = site.wedding;
  const openCard = (c: string) => { location.href = c ? `/admin?card=${c}` : "/admin"; };
  const newCard = () => {
    const c = prompt("Mã thiệp mới (chữ thường không dấu, số, dấu -). Ví dụ: nha-gai")?.trim();
    if (!c) return;
    if (!isCard(c)) return alert("Mã không hợp lệ. Chỉ dùng chữ thường không dấu, số và dấu -");
    openCard(c);
  };

  return (
    <>
      <SiteProvider value={preview}>
        <Invitation key={previewKey} startOpened={mode === "edit"} />
      </SiteProvider>

      <button onClick={() => setPanel((p) => !p)} className="fixed left-3 top-3 z-[90] rounded-full bg-neutral-900 px-3 py-1.5 font-ui text-[12px] font-medium text-white shadow-lg">
        {panel ? "✕ Ẩn bảng" : "✎ Sửa thiệp"}{dirty ? " •" : ""}
      </button>

      {panel && (
        <aside className="fixed bottom-3 left-3 top-12 z-[90] flex w-[min(380px,calc(100vw-24px))] flex-col rounded-xl bg-white/95 font-ui text-neutral-800 shadow-2xl">
          <div className="flex-1 overflow-y-auto px-4 pb-4">
            {!storage && (
              <p className="mt-3 rounded-md bg-amber-50 p-2 text-[12px] text-amber-800">
                Chưa bật Vercel Blob nên chỉ xem thử được, chưa lưu hay tải ảnh lên được. Xem README mục “Trang chỉnh sửa /admin”.
              </p>
            )}

            <div className="space-y-2 border-b border-neutral-200 py-3">
              <div className="flex items-center gap-2">
                <select value={card} onChange={(e) => openCard(e.target.value)} className={inputCls} aria-label="Chọn thiệp">
                  <option value="">Thiệp chính ( / )</option>
                  {[...new Set([...cards, card])].filter(Boolean).map((c) => <option key={c} value={c}>/{c}</option>)}
                </select>
                <button type="button" className={`${btnCls} shrink-0`} onClick={newCard}>+ Thiệp mới</button>
              </div>
              {saved
                ? <div className="flex items-center justify-between text-[12px]">
                    <a href={`/${card}`} target="_blank" className="underline">Mở thiệp /{card}</a>
                    {card && <button type="button" className={`${btnCls} text-red-600`} onClick={removeCard}>Xoá thiệp này</button>}
                  </div>
                : <p className="text-[12px] text-amber-700">Thiệp mới, đang sao chép từ thiệp chính. Bấm Lưu để tạo link /{card}. Nhớ kiểm tra số tài khoản.</p>}
              <label className="block">
                <span className="mb-0.5 block text-[11px] text-neutral-500">Kiểu thiệp</span>
                <select value={w.side} onChange={(e) => set(["wedding", "side"], e.target.value)} className={inputCls}>
                  <option value="trai">Nhà trai (Lễ Thành Hôn)</option>
                  <option value="gai">Nhà gái (Lễ Vu Quy)</option>
                </select>
              </label>
            </div>

            {section("Cô dâu & chú rể", <>
              {row(field("Chú rể – tên đầy đủ", ["wedding", "groom", "full"]), field("Chú rể – tên ngắn", ["wedding", "groom", "short"]))}
              {field("Chú rể – thứ bậc (vd. Trưởng Nam)", ["wedding", "groom", "rank"])}
              {row(field("Cô dâu – tên đầy đủ", ["wedding", "bride", "full"]), field("Cô dâu – tên ngắn", ["wedding", "bride", "short"]))}
              {field("Cô dâu – thứ bậc (vd. Út Nữ)", ["wedding", "bride", "rank"])}
            </>, true)}

            {section("Gia đình hai bên", <>
              <p className="text-[11px] font-medium text-neutral-600">Nhà trai</p>
              {row(field("Bố", ["wedding", "groomFamily", "father"]), field("Mẹ", ["wedding", "groomFamily", "mother"]))}
              {field("Địa chỉ", ["wedding", "groomFamily", "address"])}
              <p className="pt-1 text-[11px] font-medium text-neutral-600">Nhà gái</p>
              {row(field("Bố", ["wedding", "brideFamily", "father"]), field("Mẹ", ["wedding", "brideFamily", "mother"]))}
              {field("Địa chỉ", ["wedding", "brideFamily", "address"])}
            </>)}

            {section("Lễ thành hôn", <>
              {row(field("Ngày", ["wedding", "ceremony", "date"], "date"), field("Giờ", ["wedding", "ceremony", "time"], "time"))}
              {field("Âm lịch (vd. 17 tháng 6 năm Bính Ngọ)", ["wedding", "ceremony", "lunar"])}
              {field("Nơi tổ chức (vd. TƯ GIA)", ["wedding", "ceremony", "venue"])}
            </>)}

            {section("Tiệc cưới", <>
              {row(field("Ngày", ["wedding", "reception", "date"], "date"), field("Giờ khai tiệc", ["wedding", "reception", "time"], "time"))}
              {row(field("Giờ đón khách", ["wedding", "reception", "arrivalTime"], "time"), field("Kéo dài (giờ)", ["wedding", "reception", "durationHours"], "number"))}
              {field("Âm lịch", ["wedding", "reception", "lunar"])}
              {field("Tên nhà hàng / sảnh", ["wedding", "reception", "venueName"])}
              {field("Địa chỉ (dùng cho bản đồ)", ["wedding", "reception", "address"])}
            </>)}

            {section("Lịch trình tiệc", listEditor(["wedding", "schedule"], (i) => <>
              {row(field("Giờ", ["wedding", "schedule", i, "time"], "time"),
                <label key="icon" className="block">
                  <span className="mb-0.5 block text-[11px] text-neutral-500">Biểu tượng</span>
                  <select value={val(["wedding", "schedule", i, "icon"]) ?? ""} onChange={(e) => set(["wedding", "schedule", i, "icon"], e.target.value || undefined)} className={inputCls}>
                    <option value="">(không)</option><option value="camera">Máy ảnh</option><option value="cake">Bánh cưới</option><option value="dish">Món ăn</option><option value="toast">Nâng ly</option>
                  </select>
                </label>)}
              {field("Nội dung", ["wedding", "schedule", i, "title"])}
            </>, { time: "", title: "", icon: undefined }))}

            {section("Ảnh cưới", <>
              <p className="text-[11px] font-medium text-neutral-600">Ảnh trong phong bì</p>
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={w.heroPhoto} alt="" className="h-20 w-16 rounded object-cover shadow" />
                {filePick("Đổi ảnh…", "image/*", false, async ([f]) => { const u = await uploadFile(f, "photos", "hero"); if (u) set(["wedding", "heroPhoto"], u); }, "hero")}
              </div>
              <p className="pt-2 text-[11px] font-medium text-neutral-600">Album ({w.album.length} ảnh) – bấm ★ để dùng làm ảnh phong bì</p>
              <div className="grid grid-cols-3 gap-2">
                {w.album.map((src, i) => (
                  <div key={src + i} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="" className={`aspect-[3/4] w-full rounded object-cover ${src === w.heroPhoto ? "ring-2 ring-amber-500" : ""}`} />
                    <div className="absolute inset-x-0 bottom-0 flex justify-center gap-0.5 bg-black/45 p-0.5">
                      {[
                        ["←", () => { const a = [...w.album]; if (i > 0) { [a[i - 1], a[i]] = [a[i], a[i - 1]]; set(["wedding", "album"], a); } }, "Sang trái"],
                        ["★", () => set(["wedding", "heroPhoto"], src), "Dùng làm ảnh phong bì"],
                        ["→", () => { const a = [...w.album]; if (i < a.length - 1) { [a[i + 1], a[i]] = [a[i], a[i + 1]]; set(["wedding", "album"], a); } }, "Sang phải"],
                        ["✕", () => set(["wedding", "album"], w.album.filter((_, j) => j !== i)), "Xoá khỏi album"],
                      ].map(([t, fn, label]) => (
                        <button key={t as string} type="button" title={label as string} aria-label={label as string} onClick={fn as () => void} className="px-1 text-[12px] text-white hover:text-amber-300">{t as string}</button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              {filePick("+ Thêm ảnh vào album…", "image/*", true, async (fs) => {
                const urls: string[] = [];
                for (const f of fs) { const u = await uploadFile(f, "photos", "album"); if (u) urls.push(u); }
                if (urls.length) setSite((s) => s && setIn(s, ["wedding", "album"], [...s.wedding.album, ...urls]));
              }, "album")}
              <p className="text-[11px] text-neutral-400">Ảnh được tự thu nhỏ (cạnh dài 1600px) trước khi tải lên.</p>
            </>)}

            {section("Nhạc nền", <>
              <p className="break-all text-[11px] text-neutral-500">{w.music.url ? decodeURIComponent(w.music.url.split("/").pop() || "") : "(đang tắt nhạc)"}</p>
              <div className="flex gap-2">
                {filePick("Đổi bài nhạc (mp3)…", "audio/*", false, async ([f]) => { const u = await uploadFile(f, "music", "music"); if (u) set(["wedding", "music", "url"], u); }, "music")}
                {w.music.url && <button type="button" className={btnCls} onClick={() => set(["wedding", "music", "url"], "")}>Tắt nhạc</button>}
              </div>
              <label className="block">
                <span className="flex justify-between text-[11px] text-neutral-500"><span>Âm lượng mặc định</span><b>{Math.round((w.music.volume ?? 0.5) * 100)}%</b></span>
                <input type="range" min={0} max={1} step={0.05} value={w.music.volume ?? 0.5} onChange={(e) => set(["wedding", "music", "volume"], parseFloat(e.target.value))} className="w-full accent-[#6e1a20]" />
              </label>
              <p className="text-[11px] text-neutral-400">Nên dùng file ≤ 5 MB cho khách mở nhanh. Bấm “Xem thử như khách” để nghe.</p>
            </>)}

            {section("Lời nhắn & trang phục", <>
              {field("Câu trích dẫn", ["wedding", "heroQuote"])}
              {field("Lời chào", ["wedding", "welcome"])}
              {field("Lời cảm ơn cuối thiệp", ["wedding", "thankYou"], "textarea")}
              {field("Trang phục", ["wedding", "dressCode"])}
              <span className="block text-[11px] text-neutral-500">Bảng màu gợi ý</span>
              <div className="flex flex-wrap items-center gap-2">
                {w.dressPalette.map((c, i) => (
                  <span key={i} className="flex items-center gap-0.5">
                    <input type="color" value={c} onChange={(e) => set(["wedding", "dressPalette", i], e.target.value)} className="h-7 w-9 cursor-pointer rounded border border-neutral-300" aria-label={`Màu ${i + 1}`} />
                    <button type="button" className="text-[11px] text-neutral-400 hover:text-red-600" onClick={() => set(["wedding", "dressPalette"], w.dressPalette.filter((_, j) => j !== i))} aria-label="Xoá màu">✕</button>
                  </span>
                ))}
                {w.dressPalette.length < 5 && <button type="button" className={btnCls} onClick={() => set(["wedding", "dressPalette"], [...w.dressPalette, "#c9a24a"])}>+ Màu</button>}
              </div>
            </>)}

            {section("Mừng cưới (tài khoản ngân hàng)", <>
              <datalist id="banks">{Object.keys(BANK_BIN).map((b) => <option key={b} value={b} />)}</datalist>
              {listEditor(["wedding", "gifts"], (i) => <>
                {row(field("Của", ["wedding", "gifts", i, "owner"]),
                  field("Ngân hàng", ["wedding", "gifts", i, "bank"], "text", { list: "banks", onChange: (v) => { set(["wedding", "gifts", i, "bank"], v); if (BANK_BIN[v]) set(["wedding", "gifts", i, "bin"], BANK_BIN[v]); } }))}
                {row(field("Số tài khoản", ["wedding", "gifts", i, "account"]), field("Mã BIN ngân hàng", ["wedding", "gifts", i, "bin"]))}
                {field("Tên chủ tài khoản (KHÔNG DẤU)", ["wedding", "gifts", i, "holder"])}
              </>, { owner: "", bank: "", bin: "", account: "", holder: "" })}
              <p className="text-[11px] text-neutral-400">Chọn ngân hàng trong danh sách thì mã BIN tự điền. Kiểm tra kỹ số tài khoản: khách quét mã QR sẽ chuyển vào đây.</p>
            </>)}

            {section("Sổ lưu bút", <>
              <p className="text-[11px] font-medium text-neutral-600">Lời chúc có sẵn</p>
              {listEditor(["wedding", "seedWishes"], (i) => <>
                {field("Tên", ["wedding", "seedWishes", i, "name"])}
                {field("Lời chúc", ["wedding", "seedWishes", i, "message"], "textarea")}
              </>, { name: "", message: "", createdAt: new Date().toISOString() })}
              <label className="block pt-2">
                <span className="mb-0.5 block text-[11px] text-neutral-500">Lời chúc gợi ý (mỗi dòng một câu)</span>
                <textarea rows={5} value={w.wishSuggestions.join("\n")} onChange={(e) => set(["wedding", "wishSuggestions"], e.target.value.split("\n"))}
                  onBlur={(e) => set(["wedding", "wishSuggestions"], e.target.value.split("\n").map((s) => s.trim()).filter(Boolean))} className={`${inputCls} resize-y`} />
              </label>
            </>)}

            {section("Hiệu ứng mở thiệp", <>
              <label className="flex items-center gap-2 text-[13px]">
                <input type="checkbox" checked={site.intro.enabled} onChange={(e) => set(["intro", "enabled"], e.target.checked)} /> Bật hiệu ứng phong bì rơi
              </label>
              <label className="block">
                <span className="mb-0.5 block text-[11px] text-neutral-500">Kiểu xuất hiện</span>
                <select value={site.intro.entry} onChange={(e) => set(["intro", "entry"], e.target.value)} className={inputCls}>
                  <option value="roi">Rơi thẳng + nảy</option><option value="roi-xoay">Rơi chao lượn</option><option value="phong-to">Phóng to dần</option>
                </select>
              </label>
              {INTRO_SLIDERS.map((s) => (
                <label key={s.k} className="block">
                  <span className="flex justify-between text-[11px] text-neutral-500"><span>{s.label}</span><b>{fmt(val(["intro", s.k]), s.unit)}</b></span>
                  <input type="range" min={s.min} max={s.max} step={s.step} value={val(["intro", s.k])} onChange={(e) => set(["intro", s.k], parseFloat(e.target.value))} className="w-full accent-[#6e1a20]" />
                </label>
              ))}
              <label className="flex items-center justify-between text-[11px] text-neutral-500">
                <span>Màu phủ nền</span>
                <input type="color" value={site.intro.dimColor} onChange={(e) => set(["intro", "dimColor"], e.target.value)} className="h-7 w-12 cursor-pointer rounded border border-neutral-300" />
              </label>
              <p className="text-[11px] text-neutral-400">Bấm “Xem thử như khách” để xem hiệu ứng.</p>
            </>)}
          </div>

          {/* thanh dưới: xem thử + lưu */}
          <div className="space-y-2 border-t border-neutral-200 p-3">
            {status && <p className={`text-[12px] ${status.kind === "err" ? "text-red-600" : status.kind === "ok" ? "text-green-700" : "text-neutral-500"}`} role="status">{status.text}</p>}
            <div className="flex gap-2">
              {mode === "edit" ? (
                <button type="button" className={`${btnCls} flex-1 py-2`} onClick={() => { setMode("play"); setRun((r) => r + 1); }}>▶ Xem thử như khách</button>
              ) : (
                <>
                  <button type="button" className={`${btnCls} py-2`} onClick={() => setRun((r) => r + 1)}>↻ Xem lại</button>
                  <button type="button" className={`${btnCls} flex-1 py-2`} onClick={() => setMode("edit")}>✎ Về chế độ sửa</button>
                </>
              )}
            </div>
            <div className="flex gap-2">
              <button type="button" className={`${btnCls} py-2`} disabled={!dirty || !saved} onClick={() => { if (confirm("Bỏ mọi thay đổi chưa lưu?")) setSite(saved); }}>Hoàn tác</button>
              <button type="button" disabled={!dirty || !storage || status?.kind === "busy" || !!busy} onClick={save}
                className="flex-1 rounded-md bg-[#6e1a20] py-2 text-[13px] font-semibold text-white hover:bg-[#511419] disabled:opacity-40">
                {dirty ? "💾 Lưu & cập nhật thiệp" : "Đã lưu"}
              </button>
            </div>
          </div>
        </aside>
      )}
    </>
  );
}
