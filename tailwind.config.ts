import type { Config } from "tailwindcss";

// Mẫu "Minimalism đỏ đậm": đỏ rượu vang + kem giấy + vàng đồng
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Màu lấy từ biến CSS (src/lib/theme.ts) để đổi được ở /admin; vẫn dùng được kiểu bg-wine/10
        wine: "rgb(var(--c-wine) / <alpha-value>)",      // đỏ rượu chủ đạo (chữ, nút, khối)
        "wine-deep": "rgb(var(--c-wine-deep) / <alpha-value>)",
        "wine-mid": "rgb(var(--c-wine-mid) / <alpha-value>)",
        rose: "rgb(var(--c-rose) / <alpha-value>)",
        crimson: "rgb(var(--c-crimson) / <alpha-value>)",
        gold: "rgb(var(--c-gold) / <alpha-value>)",
        cream: "rgb(var(--c-cream) / <alpha-value>)",     // chữ trên nền đỏ, thẻ kem
        paper: "rgb(var(--c-paper) / <alpha-value>)",     // nền trang
      },
      // Cỡ chữ nhân với --fs (chỉnh ở /admin → Cỡ chữ); không đặt --fs thì giữ nguyên cỡ gốc
      fontSize: {
        xs: ["calc(0.75rem * var(--fs, 1))", { lineHeight: "1rem" }],
        sm: ["calc(0.875rem * var(--fs, 1))", { lineHeight: "1.25rem" }],
        base: ["calc(1rem * var(--fs, 1))", { lineHeight: "1.5rem" }],
        lg: ["calc(1.125rem * var(--fs, 1))", { lineHeight: "1.75rem" }],
        xl: ["calc(1.25rem * var(--fs, 1))", { lineHeight: "1.75rem" }],
        "2xl": ["calc(1.5rem * var(--fs, 1))", { lineHeight: "2rem" }],
        "4xl": ["calc(2.25rem * var(--fs, 1))", { lineHeight: "2.5rem" }],
      },
      fontFamily: {
        viaoda: ['"Viaoda Libre"', '"EB Garamond"', "serif"],
        script: ['"Pinyon Script"', '"Great Vibes"', "cursive"],
        name: ['"EB Garamond"', '"Times New Roman"', "serif"],
        body: ['"Libre Baskerville"', "Baskerville", '"Times New Roman"', "serif"],
        cormorant: ['"Cormorant Garamond"', '"Times New Roman"', "serif"],
        nautigal: ['"The Nautigal"', '"Pinyon Script"', "cursive"],
        head: ['"Times New Roman"', "Times", "serif"],
        button: ["Lora", "serif"],
        ui: ["Montserrat", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
export default config;
