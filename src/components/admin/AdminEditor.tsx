"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { upload } from "@vercel/blob/client";
import Invitation from "../Invitation";
import { SiteProvider } from "@/lib/site";
import { currentCard, isCard } from "@/lib/card";
import { defaultSite, mergeSite, venueLine, type SiteData } from "@/lib/site-data";
import { BANK_BIN, bankFromBin, parseVietQR } from "@/lib/vietqr";
import { decodeQrImage } from "@/lib/qr-decode";
import { isShortMapsLink, mapQueryFromText } from "@/lib/maps";
import { VAR_OWNER, type ThemeColors } from "@/lib/theme";

/**
 * Trang /admin: sửa nội dung thiệp, tải ảnh / nhạc, xem trước ngay bên cạnh, bấm Lưu là trang chính cập nhật.
 * Dữ liệu lưu trên Vercel Blob (xem src/lib/site-store.ts), mật khẩu = ADMIN_PASSWORD.
 */

type Path = (string | number)[];
const PW_KEY = "thiep-admin-pw";
const DRAFT_KEY = "thiep-admin-draft:"; // + mã thiệp: bản nháp chưa lưu, giữ trên máy khi mất mạng / đóng trang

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
const COLOR_FIELDS: [keyof ThemeColors, string, string][] = [
  ["primary", "Màu chủ đạo", "Chữ, nút, khối đỏ, lịch"],
  ["deep", "Màu đậm", "Nền trang bìa, bóng đổ"],
  ["accent", "Màu nhấn", "Vàng đồng: biểu tượng, hạt rơi"],
  ["cream", "Màu chữ trên nền đậm", "Chữ trong khối đỏ, nút sáng"],
  ["paper", "Nền giấy của thiệp", "Nền chính của thiệp"],
  ["outside", "Nền hai bên thiệp", "Thấy khi mở trên màn hình rộng"],
];

/** Màu chính nào đang tô vùng được bấm: so màu nền / chữ / viền của phần tử (và các lớp cha) với các biến --c-* */
function colorOwnerAt(el: Element): keyof ThemeColors | null {
  const root = getComputedStyle(document.documentElement);
  const vars = Object.entries(VAR_OWNER).map(([v, owner]) => [root.getPropertyValue(v).trim().split(/\s+/).map(Number), owner] as const);
  const parse = (s: string) =>
    [...s.matchAll(/rgba?\(([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\)/g)]
      .filter((m) => m[4] === undefined || Number(m[4]) > 0.05)
      .map((m) => [Number(m[1]), Number(m[2]), Number(m[3])]);
  for (let e: Element | null = el, depth = 0; e && depth < 8; e = e.parentElement, depth++) {
    const cs = getComputedStyle(e);
    const found = [...parse(cs.backgroundColor), ...parse(cs.backgroundImage)];
    const hasText = [...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
    if (e === el && hasText) found.push(...parse(cs.color)); // chỉ lấy màu chữ khi bấm đúng vào chữ
    if (e === el && e instanceof SVGElement) found.push(...parse(cs.stroke), ...parse(cs.fill));
    if (parseFloat(cs.borderTopWidth) > 0) found.push(...parse(cs.borderTopColor));
    for (const c of found) for (const [v, owner] of vars) if (v.length === 3 && c.every((x, i) => Math.abs(x - v[i]) <= 4)) return owner;
  }
  return null;
}

const FONT_PARTS: [keyof SiteData["wedding"]["fontScale"], string][] = [
  ["all", "Toàn bộ thiệp"], ["cover", "Trang bìa"], ["hero", "Đầu thiệp (Save the date, tên)"], ["info", "Thông tin hai gia đình"],
  ["album", "Album ảnh"], ["reception", "Thông tin tiệc cưới, lịch"], ["venue", "Địa điểm & bản đồ"], ["guestbook", "Sổ lưu bút"],
  ["gift", "Mừng cưới"], ["footer", "Lời cảm ơn cuối thiệp"],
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
  const [mapLink, setMapLink] = useState("");
  const [pick, setPick] = useState(false); // đang ở chế độ bấm vào thiệp để chọn màu
  const [hl, setHl] = useState<keyof ThemeColors | null>(null);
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
      // Có bản nháp chưa lưu từ lần trước (mất mạng, đóng trang…) thì mở lại bản nháp đó
      let draft: SiteData | null = null;
      try { const s = localStorage.getItem(DRAFT_KEY + c); if (s) draft = mergeSite(JSON.parse(s)); } catch {}
      const restore = !!draft && JSON.stringify(draft) !== JSON.stringify(d.site);
      setPw(password); setSite(restore ? draft : d.site); setSaved(d.exists ? d.site : null); setStorage(d.storage); setAuthed(true);
      if (restore) setStatus({ kind: "ok", text: "Đã mở lại các thay đổi chưa lưu từ lần trước." });
    } catch {
      setLoginErr("Lỗi mạng, thử lại");
    }
  };
  useEffect(() => {
    let p: string | null = null;
    try { p = sessionStorage.getItem(PW_KEY); } catch {}
    if (p) { setPw(p); void login(p); } // mất mạng thì mật khẩu vẫn nằm sẵn trong ô, có mạng bấm Đăng nhập lại
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = (p: Path, v: unknown) => setSite((s) => setIn(s, p, v));
  const val = (p: Path) => getIn(site, p);

  /** Đọc ảnh mã QR chuyển khoản → điền ngân hàng, BIN, số tài khoản (và tên nếu mã có ghi) */
  const readQr = async (file: File, i: number) => {
    setStatus({ kind: "busy", text: "Đang đọc mã QR…" });
    try {
      const q = parseVietQR(await decodeQrImage(file));
      if (!q) throw new Error("Ảnh này không phải mã QR chuyển khoản ngân hàng (VietQR).");
      const p: Path = ["wedding", "gifts", i];
      const bank = bankFromBin(q.bin);
      set([...p, "bin"], q.bin);
      set([...p, "account"], q.account);
      if (bank) set([...p, "bank"], bank);
      if (q.name) set([...p, "holder"], q.name);
      setStatus({
        kind: "ok",
        text: `Đã đọc: ${bank ?? `mã BIN ${q.bin}`} · ${q.account}${q.name ? ` · ${q.name}` : ""}.` +
          (q.name ? "" : " Mã không ghi tên, hãy gõ tên chủ tài khoản.") + (bank ? "" : " Hãy gõ tên ngân hàng."),
      });
    } catch (e) {
      setStatus({ kind: "err", text: (e as Error).message });
    }
  };

  /** Lấy vị trí từ link Google Maps (link rút gọn thì nhờ máy chủ mở) */
  const applyMap = async () => {
    const link = mapLink.trim();
    if (!link) return;
    try {
      let q = mapQueryFromText(link);
      if (!q && isShortMapsLink(link)) {
        setStatus({ kind: "busy", text: "Đang mở link…" });
        const r = await fetch(`/api/admin/maplink?url=${encodeURIComponent(link)}`, { headers: { "x-admin-password": pw }, cache: "no-store" });
        const d = await r.json();
        if (!d.ok) throw new Error(d.error);
        q = d.query;
      }
      if (!q) throw new Error("Không đọc được vị trí. Dán link từ Google Maps (Chia sẻ → Sao chép đường liên kết) hoặc toạ độ như 10.7769, 106.7009");
      set(["wedding", "reception", "mapQuery"], q);
      setMapLink("");
      setStatus({ kind: "ok", text: `Đã ghim: ${q}. Bấm Lưu để cập nhật thiệp.` });
    } catch (e) {
      setStatus({ kind: "err", text: (e as Error).message });
    }
  };

  // Chế độ “bấm để chọn màu”: chặn thao tác trên thiệp, bấm vào đâu thì mở đúng ô màu của vùng đó
  useEffect(() => {
    if (!pick) return;
    const inAdmin = (e: Event) => (e.target as Element).closest?.("[data-admin-ui]");
    const block = (e: Event) => { if (!inAdmin(e)) { e.preventDefault(); e.stopPropagation(); } };
    const onClick = (e: MouseEvent) => {
      if (inAdmin(e)) return;
      e.preventDefault(); e.stopPropagation();
      const owner = colorOwnerAt(e.target as Element);
      setPick(false);
      setPanel(true);
      if (!owner) { setStatus({ kind: "err", text: "Vùng này là ảnh vẽ sẵn (phong bì, hoa…), không đổi màu được." }); return; }
      setHl(owner);
      requestAnimationFrame(() => {
        const d = document.getElementById("sec-colors") as HTMLDetailsElement | null;
        if (d) d.open = true;
        document.getElementById(`color-${owner}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
      });
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setPick(false); setPanel(true); } };
    document.addEventListener("pointerdown", block, true);
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKey);
    document.body.style.cursor = "crosshair";
    return () => {
      document.removeEventListener("pointerdown", block, true);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKey);
      document.body.style.cursor = "";
    };
  }, [pick]);

  const saving = useRef(false); // mỗi lúc chỉ một lượt lưu, để bản cũ không ghi đè bản mới
  const [retry, setRetry] = useState(0);
  const save = async (auto = false) => {
    if (!site || saving.current) return;
    saving.current = true;
    const snap = site;
    setStatus({ kind: "busy", text: auto ? "Đang tự lưu…" : "Đang lưu…" });
    try {
      const r = await fetch(`/api/admin/site?card=${card}`, { method: "POST", headers: { "content-type": "application/json", "x-admin-password": pw }, body: JSON.stringify(snap) });
      const d = await r.json();
      if (!d.ok) throw new Error(d.error);
      setSaved(snap);
      if (card && !cards.includes(card)) setCards([...cards, card]);
      const time = new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
      setStatus({ kind: "ok", text: auto ? `Đã tự lưu lúc ${time} ✓` : `Đã lưu ✓ Link thiệp: ${location.origin}/${card}` });
    } catch (e) {
      const offline = typeof navigator !== "undefined" && !navigator.onLine;
      setStatus({ kind: "err", text: offline
        ? "Mất mạng: thay đổi vẫn được giữ trên máy này, sẽ tự lưu khi có mạng lại."
        : `${auto ? "Tự lưu" : "Lưu"} thất bại: ${(e as Error).message || "lỗi không rõ"}. Sẽ thử lại sau ít giây.` });
      if (!offline) setTimeout(() => setRetry((n) => n + 1), 15000);
    } finally {
      saving.current = false;
    }
  };

  // Giữ bản nháp trên máy mỗi khi có thay đổi chưa lưu (mất mạng / lỡ đóng trang vẫn còn)
  useEffect(() => {
    if (!authed || !site) return;
    try { if (dirty) localStorage.setItem(DRAFT_KEY + card, JSON.stringify(site)); else localStorage.removeItem(DRAFT_KEY + card); } catch {}
  }, [site, dirty, authed, card]);

  // Tự lưu lên máy chủ 2,5 giây sau lần sửa cuối. Thiệp mới (chưa có link) vẫn phải bấm Lưu lần đầu.
  useEffect(() => {
    if (!dirty || !storage || saved === null || busy) return;
    const t = setTimeout(() => void save(true), 2500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [site, saved, dirty, storage, busy, retry]);
  useEffect(() => {
    const online = () => setRetry((n) => n + 1);
    window.addEventListener("online", online);
    return () => window.removeEventListener("online", online);
  }, []);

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

      {pick && (
        <div data-admin-ui className="fixed left-1/2 top-3 z-[95] -translate-x-1/2 rounded-full bg-amber-400 px-4 py-1.5 font-ui text-[12px] font-medium text-neutral-900 shadow-lg">
          🎯 Bấm vào vùng muốn đổi màu · <button type="button" className="underline" onClick={() => { setPick(false); setPanel(true); }}>Huỷ (Esc)</button>
        </div>
      )}

      <button data-admin-ui onClick={() => setPanel((p) => !p)} className="fixed left-3 top-3 z-[90] rounded-full bg-neutral-900 px-3 py-1.5 font-ui text-[12px] font-medium text-white shadow-lg">
        {panel ? "✕ Ẩn bảng" : "✎ Sửa thiệp"}{dirty ? " •" : ""}
      </button>

      {panel && (
        <aside data-admin-ui className="fixed bottom-3 left-3 top-12 z-[90] flex w-[min(380px,calc(100vw-24px))] flex-col rounded-xl bg-white/95 font-ui text-neutral-800 shadow-2xl">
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
              <div className="space-y-1.5 rounded-md border border-neutral-200 p-2">
                <span className="block text-[11px] text-neutral-500">Ghim đúng vị trí trên bản đồ</span>
                <div className="flex gap-1.5">
                  <input value={mapLink} onChange={(e) => setMapLink(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void applyMap(); } }}
                    placeholder="Dán link Google Maps hoặc toạ độ" className={inputCls} aria-label="Link Google Maps" />
                  <button type="button" className={`${btnCls} shrink-0`} onClick={applyMap} disabled={!mapLink.trim()}>Ghim</button>
                </div>
                {w.reception.mapQuery
                  ? <p className="flex items-center justify-between gap-2 text-[11px] text-green-700"><span>Đang ghim: {w.reception.mapQuery}</span>
                      <button type="button" className="shrink-0 text-neutral-500 underline" onClick={() => set(["wedding", "reception", "mapQuery"], "")}>Bỏ ghim</button></p>
                  : <p className="text-[11px] text-neutral-400">Chưa ghim: bản đồ đang tìm theo tên nhà hàng + địa chỉ.</p>}
                <iframe title="Xem trước bản đồ" loading="lazy" className="h-36 w-full rounded border-0 bg-neutral-100"
                  src={`https://www.google.com/maps?q=${encodeURIComponent(w.reception.mapQuery || venueLine(w.reception))}${w.reception.mapQuery ? "&z=16" : ""}&output=embed`} />
                <p className="text-[11px] text-neutral-400">Cách lấy link: mở Google Maps, tìm nhà hàng, bấm Chia sẻ → Sao chép đường liên kết.</p>
              </div>
            </>)}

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
              <p className="pt-2 text-[11px] font-medium text-neutral-600">Chuyển động album</p>
              <label className="block">
                <span className="mb-0.5 block text-[11px] text-neutral-500">Kiểu chuyển động (cần trình duyệt có WebGL)</span>
                <select value={w.albumFx.style} onChange={(e) => set(["wedding", "albumFx", "style"], e.target.value)} className={inputCls}>
                  <option value="ring">Vòng quay 3D</option><option value="flow">Lật ảnh (hai bên nghiêng vào)</option>
                  <option value="stack">Xếp chồng như xoè bài</option><option value="fade">Mờ chuyển dần</option>
                </select>
              </label>
              {([
                ["size", "Cỡ tất cả ảnh", 0.5, 1.3, 0.05, (v: number) => `${Math.round(v * 100)}%`],
                ["centerSize", "Phóng to / thu nhỏ ảnh giữa", 0.7, 1.5, 0.05, (v: number) => `${Math.round(v * 100)}%`],
                ["autoSec", "Tự chuyển ảnh mỗi (0 = không tự chuyển)", 0, 10, 0.5, (v: number) => (v > 0 ? `${v} giây` : "tắt")],
              ] as [string, string, number, number, number, (v: number) => string][]).map(([k, label, min, max, step, show]) => (
                <label key={k} className="block">
                  <span className="flex justify-between text-[11px] text-neutral-500"><span>{label}</span><b>{show(val(["wedding", "albumFx", k]))}</b></span>
                  <input type="range" min={min} max={max} step={step} value={val(["wedding", "albumFx", k])} onChange={(e) => set(["wedding", "albumFx", k], parseFloat(e.target.value))} className="w-full accent-[#6e1a20]" />
                </label>
              ))}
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

            {section("Lời nhắn", <>
              {field("Câu trích dẫn", ["wedding", "heroQuote"])}
              {field("Lời chào", ["wedding", "welcome"])}
              {field("Lời cảm ơn cuối thiệp", ["wedding", "thankYou"], "textarea")}
            </>)}

            {section("Mừng cưới (tài khoản ngân hàng)", <>
              <datalist id="banks">{Object.keys(BANK_BIN).map((b) => <option key={b} value={b} />)}</datalist>
              {listEditor(["wedding", "gifts"], (i) => <>
                {row(field("Của", ["wedding", "gifts", i, "owner"]),
                  field("Ngân hàng", ["wedding", "gifts", i, "bank"], "text", { list: "banks", onChange: (v) => { set(["wedding", "gifts", i, "bank"], v); if (BANK_BIN[v]) set(["wedding", "gifts", i, "bin"], BANK_BIN[v]); } }))}
                {row(field("Số tài khoản", ["wedding", "gifts", i, "account"]), field("Tên chủ TK (không dấu)", ["wedding", "gifts", i, "holder"]))}
                {/* mã ngân hàng (BIN) không cho sửa tay: lấy từ danh sách ngân hàng hoặc từ ảnh QR; hiện ra để biết QR đang chuyển về đâu */}
                {w.gifts[i]?.bin
                  ? <p className="mt-1 text-[11px] text-green-700">Mã QR trên thiệp chuyển về: {bankFromBin(w.gifts[i].bin) ?? `ngân hàng mã ${w.gifts[i].bin}`}</p>
                  : <p className="mt-1 text-[11px] text-amber-700">Chưa tạo được mã QR: chọn ngân hàng trong danh sách gợi ý hoặc tải ảnh QR.</p>}
                <label className={`${btnCls} mt-1.5 inline-block cursor-pointer`}>
                  📷 Điền tự động từ ảnh mã QR
                  <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void readQr(f, i); }} />
                </label>
              </>, { owner: "", bank: "", bin: "", account: "", holder: "" })}
              <p className="text-[11px] text-neutral-400">Ngân hàng không có trong danh sách gợi ý thì dùng nút đọc ảnh QR. Kiểm tra kỹ số tài khoản: khách quét mã QR sẽ chuyển vào đây.</p>
            </>)}

            <details id="sec-colors" className="group border-b border-neutral-200 py-2">
              <summary className="cursor-pointer select-none py-1 text-[13px] font-semibold text-neutral-800">Màu sắc</summary>
              <div className="mt-2 space-y-1.5">
                <button type="button" className={`${btnCls} w-full py-1.5`} onClick={() => { setStatus(null); setPick(true); setPanel(false); }}>🎯 Bấm vào thiệp để chọn vùng cần đổi màu</button>
                {COLOR_FIELDS.map(([k, label, hint]) => (
                  <label key={k} id={`color-${k}`} className={`flex cursor-pointer items-center gap-2.5 rounded-md p-1.5 ${hl === k ? "bg-amber-50 ring-2 ring-amber-400" : ""}`}>
                    <input type="color" value={w.colors[k]} onChange={(e) => set(["wedding", "colors", k], e.target.value)} className="h-8 w-10 shrink-0 cursor-pointer rounded border border-neutral-300" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12px] font-medium">{label}</span>
                      <span className="block text-[11px] text-neutral-500">{hint}</span>
                    </span>
                    <span className="font-mono text-[11px] text-neutral-500">{w.colors[k]}</span>
                  </label>
                ))}
                <button type="button" className={btnCls} onClick={() => { set(["wedding", "colors"], defaultSite.wedding.colors); setHl(null); }}>Khôi phục màu mặc định</button>
                <p className="text-[11px] text-neutral-400">Phong bì, hoa, lâu đài và hộp quà 3D là ảnh vẽ sẵn nên giữ màu gốc.</p>
              </div>
            </details>

            {section("Cỡ chữ", <>
              {FONT_PARTS.map(([k, label]) => (
                <label key={k} className={`block ${k === "all" ? "border-b border-neutral-200 pb-2" : ""}`}>
                  <span className="flex justify-between text-[11px] text-neutral-500"><span className={k === "all" ? "font-semibold text-neutral-700" : ""}>{label}</span><b>{Math.round((w.fontScale[k] ?? 1) * 100)}%</b></span>
                  <input type="range" min={0.7} max={1.5} step={0.05} value={w.fontScale[k] ?? 1} onChange={(e) => set(["wedding", "fontScale", k], parseFloat(e.target.value))} className="w-full accent-[#6e1a20]" />
                </label>
              ))}
              <button type="button" className={btnCls} onClick={() => set(["wedding", "fontScale"], defaultSite.wedding.fontScale)}>Về cỡ chữ gốc</button>
              <p className="text-[11px] text-neutral-400">“Toàn bộ thiệp” nhân thêm cho mọi phần. Chữ to quá có thể làm dòng tràn trên điện thoại, hãy xem thử ở khung bên phải.</p>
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
              <button type="button" disabled={!dirty || !storage || status?.kind === "busy" || !!busy} onClick={() => void save()}
                className="flex-1 rounded-md bg-[#6e1a20] py-2 text-[13px] font-semibold text-white hover:bg-[#511419] disabled:opacity-40">
                {!dirty ? "✓ Đã lưu" : saved === null ? "💾 Lưu & tạo thiệp" : "💾 Lưu ngay"}
              </button>
            </div>
          </div>
        </aside>
      )}
    </>
  );
}
