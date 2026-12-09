// Màu của thiệp: 6 màu chọn trong /admin → biến CSS (--c-*) mà Tailwind (wine, gold, cream…) và globals.css dùng.
export type ThemeColors = { primary: string; deep: string; accent: string; cream: string; paper: string; outside: string };

type RGB = [number, number, number];
const hexToRgb = (hex: string): RGB => {
  const h = /^#?([0-9a-f]{6})$/i.exec(hex.trim())?.[1] ?? "000000";
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
function rgbToHsl([r, g, b]: RGB): RGB {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l * 100];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s * 100, l * 100];
}
function hslToRgb([h, s, l]: RGB): RGB {
  s = Math.min(100, Math.max(0, s)) / 100; l = Math.min(100, Math.max(0, l)) / 100;
  const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)].map((v) => Math.round(v * 255)) as RGB;
}
/** sáng / tối hơn dl điểm, độ đậm nhân ks */
const shade = (hex: string, dl: number, ks = 1): RGB => { const [h, s, l] = rgbToHsl(hexToRgb(hex)); return hslToRgb([h, s * ks, l + dl]); };
const ch = (c: RGB) => c.join(" ");

/** Biến CSS cho một bộ màu. Các sắc phụ (đỏ nhạt, vàng nhạt, giấy sẫm) tự suy ra từ 6 màu chính */
export function themeVars(c: ThemeColors): Record<string, string> {
  return {
    "--c-wine": ch(hexToRgb(c.primary)),
    "--c-wine-mid": ch(shade(c.primary, 7)),
    "--c-rose": ch(shade(c.primary, 19, 0.7)),
    "--c-crimson": ch(shade(c.primary, 23, 0.9)),
    "--c-wine-deep": ch(hexToRgb(c.deep)),
    "--c-gold": ch(hexToRgb(c.accent)),
    "--c-gold-light": ch(shade(c.accent, 14)),
    "--c-cream": ch(hexToRgb(c.cream)),
    "--c-paper": ch(hexToRgb(c.paper)),
    "--c-paper-dark": ch(shade(c.paper, -10, 0.5)),
    "--c-outside": ch(hexToRgb(c.outside)),
  };
}

/** Biến CSS nào thuộc màu chính nào (dùng cho chế độ “bấm để chọn” ở /admin) */
export const VAR_OWNER: Record<string, keyof ThemeColors> = {
  "--c-wine": "primary", "--c-wine-mid": "primary", "--c-rose": "primary", "--c-crimson": "primary",
  "--c-wine-deep": "deep", "--c-gold": "accent", "--c-gold-light": "accent", "--c-cream": "cream",
  "--c-paper": "paper", "--c-paper-dark": "paper", "--c-outside": "outside",
};
