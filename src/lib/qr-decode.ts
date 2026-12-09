// Đọc nội dung mã QR trong một ảnh (chạy trên trình duyệt, chỉ trang /admin dùng).
type JsQR = (d: Uint8ClampedArray, w: number, h: number, o?: { inversionAttempts?: string }) => { data: string } | null;

// shortcut: tải jsQR từ CDN lúc cần thay vì cài gói npm; muốn chạy không cần mạng thì `npm i jsqr` rồi import
const JSQR_URL = "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js";
let jsqr: Promise<JsQR> | null = null;
function loadJsQR(): Promise<JsQR> {
  jsqr ??= new Promise<JsQR>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = JSQR_URL;
    s.async = true;
    s.onload = () => { const f = (window as unknown as { jsQR?: JsQR }).jsQR; if (f) resolve(f); else reject(new Error("Không tải được bộ đọc QR")); };
    s.onerror = () => { jsqr = null; reject(new Error("Không tải được bộ đọc QR (kiểm tra mạng)")); };
    document.head.appendChild(s);
  });
  return jsqr;
}

export async function decodeQrImage(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  try {
    // Trình duyệt có sẵn bộ đọc mã (Chrome Android/macOS, Safari mới) thì dùng luôn
    const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => { detect: (s: ImageBitmap) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
    if (BD) {
      try { const r = await new BD({ formats: ["qr_code"] }).detect(bmp); if (r[0]?.rawValue) return r[0].rawValue; } catch {}
    }
    const jsQR = await loadJsQR();
    const c = document.createElement("canvas");
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    for (const max of [1000, 1600, 600]) { // thử vài cỡ: ảnh chụp màn hình to, mã nhỏ…
      const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      ctx.drawImage(bmp, 0, 0, c.width, c.height);
      const res = jsQR(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: "attemptBoth" });
      if (res?.data) return res.data;
    }
    throw new Error("Không tìm thấy mã QR trong ảnh. Thử ảnh rõ hơn hoặc cắt sát mã.");
  } finally {
    bmp.close();
  }
}
