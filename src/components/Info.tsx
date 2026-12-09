"use client";
import type { Family } from "@/data/wedding";
import { useWedding } from "@/lib/site";
import { couple } from "@/lib/site-data";
import { parseDate, pad, weekdayVi } from "@/lib/dates";
import { BigDate, Flower } from "./Art";
import { Reveal, SectionTitle } from "./ui";

function FamilyBlock({ f }: { f: Family }) {
  return (
    <div className="px-2 text-center">
      <p className="text-[length:calc(13px*var(--fs,1))] font-light opacity-80">Ông Bà</p>
      <p className="mt-1 text-[length:calc(14px*var(--fs,1))] font-bold">{f.father}</p>
      <p className="text-[length:calc(14px*var(--fs,1))] font-bold">{f.mother}</p>
      <p className="mt-2 text-[length:calc(11px*var(--fs,1))] font-light leading-snug opacity-70">{f.address}</p>
    </div>
  );
}

export default function Info() {
  const wedding = useWedding();
  const c = wedding.ceremony;
  const { y, m, d } = parseDate(c.date);
  const gai = wedding.side === "gai";
  const [first, second] = couple(wedding);
  const le = gai ? "LỄ VU QUY" : "LỄ THÀNH HÔN";
  return (
    <Reveal className="relative z-10 mx-auto w-[88%] max-w-[420px] md:max-w-[560px]">
      <section className="wine-panel relative rounded-2xl px-5 py-9 text-center text-cream">
        <SectionTitle onDark className="text-[length:calc(16px*var(--fs,1))]">THÔNG TIN LỄ CƯỚI</SectionTitle>

        <div className="mt-6 grid grid-cols-[1fr_auto_1fr] items-start gap-3">
          <FamilyBlock f={gai ? wedding.brideFamily : wedding.groomFamily} />
          <span className="mt-1 h-16 w-px bg-cream/40" />
          <FamilyBlock f={gai ? wedding.groomFamily : wedding.brideFamily} />
        </div>

        <p className="mt-9 font-head text-[length:calc(16px*var(--fs,1))] leading-relaxed tracking-[0.06em]">TRÂN TRỌNG BÁO TIN<br />{le} CỦA CON CHÚNG TÔI</p>

        <div className="mt-7">
          <p className="font-viaoda text-[length:calc(40px*var(--fs,1))] leading-tight">{first.full}</p>
          <p className="mt-1 font-head text-[length:calc(10px*var(--fs,1))] tracking-[0.35em] opacity-70">{first.rank.toUpperCase()}</p>
          <p className="my-3 font-script text-[length:calc(34px*var(--fs,1))] leading-none text-cream/80">&amp;</p>
          <p className="font-viaoda text-[length:calc(40px*var(--fs,1))] leading-tight">{second.full}</p>
          <p className="mt-1 font-head text-[length:calc(10px*var(--fs,1))] tracking-[0.35em] opacity-70">{second.rank.toUpperCase()}</p>
        </div>

        <p className="mt-9 font-head text-[length:calc(15px*var(--fs,1))] leading-relaxed tracking-[0.08em]">{le} ĐƯỢC CỬ HÀNH TẠI<br />{c.venue}</p>
        <div className="mt-4 flex items-center justify-center gap-7 font-head text-[length:calc(13px*var(--fs,1))] tracking-[0.12em]">
          <span>VÀO LÚC {c.time}</span><span>{weekdayVi(c.date)}</span>
        </div>
        <div className="mt-4"><BigDate d={pad(d)} m={pad(m)} y={y} /></div>
        <p className="mt-4 font-head text-[length:calc(11px*var(--fs,1))] tracking-[0.12em] opacity-80">(TỨC NGÀY {c.lunar.toUpperCase()})</p>

        <Flower className="-right-[76px] top-[230px] h-[328px]" />
      </section>
    </Reveal>
  );
}
