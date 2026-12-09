"use client";
import { useEffect, useRef, useState, useMemo } from "react";
import dynamic from "next/dynamic";
import { couple } from "@/lib/site-data";
import { hasWebGL, prefersReducedMotion } from "@/lib/gl/support";
import type { IntroConfig } from "@/data/intro";
import { useSite } from "@/lib/site";
import { fontScaleOf } from "@/lib/site-data";
import { themeVars } from "@/lib/theme";
import Cover from "./Cover";
import Hero from "./Hero";
import Info from "./Info";
import Album from "./Album";
import Reception from "./Reception";
import Venue from "./Venue";
import Guestbook from "./Guestbook";
import GiftBox from "./GiftBox";
import MusicButton from "./MusicButton";

// Nền cánh hoa 3D + bụi vàng (Three.js) — chỉ tải ở trình duyệt
const AmbientScene = dynamic(() => import("./gl/AmbientScene"), { ssr: false });

/** màu `hex` phủ với độ đậm `a` lên nền trắng */
function mixOverWhite(hex: string, a: number) {
  const n = parseInt(hex.replace("#", "").padEnd(6, "0").slice(0, 6), 16);
  const ch = (v: number) => Math.round(255 * (1 - a) + v * a);
  return `rgb(${ch((n >> 16) & 255)}, ${ch((n >> 8) & 255)}, ${ch(n & 255)})`;
}

/** intro: cấu hình chuyển cảnh (mặc định lấy từ src/data/intro.ts) · startOpened: bỏ qua trang bìa (dùng ở /lab) */
export default function Invitation({ intro: introProp, startOpened = false }: { intro?: IntroConfig; startOpened?: boolean }) {
  const { wedding, intro: siteIntro } = useSite();
  const intro = introProp ?? siteIntro;
  // Màu thiệp → biến CSS: đặt trên <main> (có ngay khi tải trang) và trên <html> (cho hộp thoại mở ngoài <main>)
  const vars = useMemo(() => themeVars(wedding.colors), [wedding.colors]);
  useEffect(() => { const h = document.documentElement; for (const [k, v] of Object.entries(vars)) h.style.setProperty(k, v); }, [vars]);
  const [opened, setOpened] = useState(startOpened); // trang thiệp đã hiện
  const [showCover, setShowCover] = useState(!startOpened); // màn bìa còn trên cùng
  const [playing, setPlaying] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);
  const [volume, setVolume] = useState(wedding.music.volume ?? 0.5);
  const userPaused = useRef(false); // khách đã chủ động tắt nhạc → không tự bật lại
  const [ambient, setAmbient] = useState(false);
  // Trong lúc màn bìa còn: khoá cuộn + tô màu dải chừa cho thanh cuộn (scrollbar-gutter) cùng màu bìa.
  // Khi bìa mờ đi: dải đó chuyển dần sang màu nền tối của hiệu ứng → không lộ vệt trắng, không xê dịch.
  useEffect(() => {
    const h = document.documentElement;
    if (showCover) {
      h.style.overflow = "hidden";
      h.style.backgroundColor = "rgb(var(--c-wine))";
      return;
    }
    h.style.overflow = "";
    const t = setTimeout(() => { h.style.transition = ""; h.style.backgroundColor = ""; }, 4000);
    return () => clearTimeout(t);
  }, [showCover]);
  const onCoverLeave = () => {
    const h = document.documentElement;
    h.style.transition = "background-color .5s ease-in-out";
    h.style.backgroundColor = intro.enabled ? mixOverWhite(intro.dimColor, intro.dim) : "rgb(var(--c-outside))";
  };
  const [pageReady, setPageReady] = useState(false); // phong bì đầu trang đã vẽ xong → cho bìa mờ đi
  useEffect(() => {
    if (!opened || pageReady) return;
    const t = setTimeout(() => setPageReady(true), 3000); // chờ tối đa 3s
    return () => clearTimeout(t);
  }, [opened, pageReady]);
  useEffect(() => { setAmbient(hasWebGL() && !prefersReducedMotion()); }, []);
  const hasMusic = wedding.music.url !== "";

  // Tải lại trang luôn quay về màn bìa: dọn ?open=1 cũ (nếu có) khỏi thanh địa chỉ
  useEffect(() => {
    if (new URLSearchParams(location.search).has("open")) history.replaceState(null, "", location.pathname);
  }, []);

  useEffect(() => { if (audio.current) audio.current.volume = volume; }, [volume, opened]);

  // Mặc định bật nhạc sẵn: thử phát ngay khi thiệp mở; nếu trình duyệt chặn (vào thẳng ?open=1 chưa bấm gì)
  // thì phát ở lần chạm / bấm phím đầu tiên của khách.
  useEffect(() => {
    if (!opened || !hasMusic) return;
    const a = audio.current;
    if (!a || !a.paused || userPaused.current) return;
    const tryPlay = () => { if (!userPaused.current) a.play().then(() => setPlaying(true)).catch(() => {}); };
    a.play().then(() => setPlaying(true)).catch(() => {
      const evs = ["pointerdown", "keydown", "touchstart"] as const;
      const once = () => { evs.forEach((e) => window.removeEventListener(e, once)); tryPlay(); };
      evs.forEach((e) => window.addEventListener(e, once, { once: true, passive: true }));
    });
  }, [opened, hasMusic]);

  const toggle = () => {
    const a = audio.current;
    if (!a) return;
    if (a.paused) { userPaused.current = false; a.play().then(() => setPlaying(true)).catch(() => {}); }
    else { userPaused.current = true; a.pause(); setPlaying(false); }
  };

  // Lúc bấm "Mở thiệp": bật nhạc (phải nằm trong thao tác bấm để qua chính sách autoplay).
  // Trang thiệp (kể cả phong bì 3D, cánh hoa 3D) được dựng sẵn PHÍA SAU màn bìa ngay sau cú bấm,
  // để phần việc nặng (tải ảnh, biên dịch shader) xong trước khi bìa mờ đi → chuyển cảnh không bị khựng.
  const start = () => {
    audio.current?.play().then(() => setPlaying(true)).catch(() => {});
    setTimeout(() => setOpened(true), 150); // để hiệu ứng con dấu kịp chạy trước
  };

  // Bọc một phần thiệp để đặt cỡ chữ riêng (display: contents → không đổi bố cục)
  const fs = (part: keyof typeof wedding.fontScale, node: React.ReactNode) => (
    <div style={{ display: "contents", ["--fs" as string]: fontScaleOf(wedding, part) }}>{node}</div>
  );

  return (
    <main className="min-h-screen bg-[rgb(var(--c-outside))] text-wine" style={vars as React.CSSProperties}>
      <div className="paper-bg relative mx-auto min-h-screen w-full max-w-[900px] overflow-clip md:border md:border-wine/[.13]">
      {hasMusic && <audio ref={audio} src={wedding.music.url} loop preload="auto" />}
      {showCover && fs("cover", <Cover onStart={start} onReveal={() => setOpened(true)} onDone={() => setShowCover(false)} canLeave={pageReady} onLeave={onCoverLeave} />)}
      {opened && (
        <div className={`${intro.enabled ? "" : "page-in "}relative overflow-x-clip`}>
          {/* Hình kiến trúc cổ điển mờ làm nền (tự vẽ) */}
          {[["3.4%", "170%"], ["27.5%", "150%"], ["52%", "158%"], ["bottom", "155%"]].map(([top, w]) => (
            <img key={top} src="/art/castle-background.webp" alt="" aria-hidden className="pointer-events-none absolute left-1/2 z-0 max-w-none -translate-x-1/2 opacity-[0.1]" style={{ ...(top === "bottom" ? { bottom: 0 } : { top }), width: `min(${w}, 900px)` }} />
          ))}
          {fs("hero", <Hero intro={intro.enabled ? intro : null} canStart={!showCover} onReady={() => setPageReady(true)} />)}
          {fs("info", <Info />)}
          {fs("album", <Album />)}
          {fs("reception", <Reception />)}
          {fs("venue", <Venue />)}
          {fs("guestbook", <Guestbook />)}
          {fs("gift", <GiftBox />)}
          {fs("footer", <footer className="relative z-10 flex flex-col items-center px-6 pb-10 text-center">
            <p className="max-w-sm font-body text-[length:calc(13px*var(--fs,1))] leading-relaxed">{wedding.thankYou}</p>
            <p className="mt-4 font-head text-[length:calc(11px*var(--fs,1))] tracking-[0.2em] opacity-60">♡ {couple(wedding)[0].short} &amp; {couple(wedding)[1].short}</p>
          </footer>)}
        </div>
      )}
      {opened && ambient && <AmbientScene />}
      {opened && hasMusic && <MusicButton playing={playing} onToggle={toggle} volume={volume} onVolume={setVolume} />}
      </div>
    </main>
  );
}
