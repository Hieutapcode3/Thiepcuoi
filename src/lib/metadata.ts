import type { Metadata } from "next";
import { couple, type SiteData } from "./site-data";

// Địa chỉ gốc để ảnh xem trước (og:image) thành link đầy đủ. Vercel tự điền biến này bằng tên miền chính của dự án.
export const metadataBase = new URL(process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

export function siteMetadata({ wedding }: SiteData): Metadata {
  const names = couple(wedding).map((p) => p.short).join(" - ");
  const title = `Thiệp cưới ${names} | Wedding`;
  const description = `Trân trọng kính mời bạn tới dự lễ cưới của ${names}`;
  const images = [{ url: "/og.jpg", width: 1200, height: 630, alt: title }];
  return {
    metadataBase,
    title,
    description,
    openGraph: { title, description, type: "website", locale: "vi_VN", images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}
