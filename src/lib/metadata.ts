import type { Metadata } from "next";
import { couple, type SiteData } from "./site-data";

export function siteMetadata({ wedding }: SiteData): Metadata {
  const names = couple(wedding).map((p) => p.short).join(" & ");
  return {
    title: `Thiệp cưới ${names}`,
    description: `Trân trọng kính mời bạn tới dự lễ cưới của ${names}`,
    openGraph: { title: `Thiệp cưới ${names}`, type: "website", locale: "vi_VN" },
  };
}
