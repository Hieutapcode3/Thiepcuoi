import type { Metadata } from "next";
import { couple, type SiteData } from "./site-data";

export function siteMetadata({ wedding }: SiteData): Metadata {
  const names = couple(wedding).map((p) => p.short).join(" - ");
  const title = `Thiệp cưới ${names} | Wedding`;
  return {
    title,
    description: `Trân trọng kính mời bạn tới dự lễ cưới của ${names}`,
    openGraph: { title, type: "website", locale: "vi_VN" },
  };
}
