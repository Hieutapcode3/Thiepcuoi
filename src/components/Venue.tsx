"use client";
import { useWedding } from "@/lib/site";
import { mapsDirUrl } from "@/lib/calendar";
import { venueLine } from "@/lib/site-data";
import { Reveal } from "./ui";

export default function Venue() {
  const wedding = useWedding();
  const r = wedding.reception;
  const full = venueLine(r);
  const q = r.mapQuery || full; // có toạ độ từ link Google Maps thì ghim đúng điểm đó
  return (
    <>
      {/* Địa điểm + bản đồ */}
      <Reveal className="relative z-10 overflow-x-clip px-6 pb-2 pt-8 text-center">
        <h3 className="font-head text-[length:calc(16px*var(--fs,1))] font-bold tracking-[0.03em]">TIỆC CƯỚI SẼ TỔ CHỨC TẠI</h3>
        <p className="mx-auto mt-2 max-w-sm text-[length:calc(12px*var(--fs,1))] leading-relaxed opacity-80">{full}</p>
        <div className="mx-auto mt-5 w-full max-w-[420px] overflow-hidden rounded-xl shadow-lg md:max-w-[560px]">
          <iframe
            title="Bản đồ địa điểm tiệc cưới"
            src={`https://www.google.com/maps?q=${encodeURIComponent(q)}${r.mapQuery ? "&z=16" : ""}&output=embed`}
            loading="lazy" referrerPolicy="no-referrer-when-downgrade"
            className="block h-[260px] w-full border-0 bg-wine/10"
          />
        </div>
        <a href={mapsDirUrl(q)} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-2 font-head text-[length:calc(13px*var(--fs,1))] font-bold tracking-wide">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M3 11l18-8-8 18-2-8z" /></svg>
          Chỉ đường
        </a>
      </Reveal>

    </>
  );
}
