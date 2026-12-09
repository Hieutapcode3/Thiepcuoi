// Tự kiểm tra bộ đọc mã VietQR, link Google Maps và bảng màu.  Chạy: node scripts/check-parsers.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const load = (p) => {
  const js = ts.transpileModule(readFileSync(new URL(p, import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const m = { exports: {} };
  new Function("module", "exports", "require", js)(m, m.exports, () => ({}));
  return m.exports;
};
const { buildVietQR, parseVietQR, bankFromBin, crc16 } = load("../src/lib/vietqr.ts");
const { mapQueryFromText, isShortMapsLink } = load("../src/lib/maps.ts");
const { themeVars } = load("../src/lib/theme.ts");

// VietQR: tạo rồi đọc lại
const qr = buildVietQR({ bin: "970436", account: "0123456789" });
assert.deepEqual(parseVietQR(qr), { bin: "970436", account: "0123456789", name: undefined });
assert.equal(bankFromBin("970436"), "Vietcombank");
assert.equal(parseVietQR(qr.slice(0, -1) + (qr.endsWith("0") ? "1" : "0")), null, "sai CRC phải bị từ chối");
assert.equal(parseVietQR("https://example.com"), null);
// có tên người nhận (tag 59) như mã của vài ngân hàng
const tlv = (id, v) => id + String(v.length).padStart(2, "0") + v;
const withName = qr.slice(0, -8) + tlv("59", "NGUYEN VAN A") + "6304";
assert.equal(parseVietQR(withName + crc16(withName))?.name, "NGUYEN VAN A");

// Google Maps
assert.equal(mapQueryFromText("10.7769, 106.7009"), "10.776900,106.700900");
assert.equal(mapQueryFromText("https://www.google.com/maps/place/Gala+Center/@10.79,106.66,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d10.7952!4d106.6644"), "10.795200,106.664400");
assert.equal(mapQueryFromText("https://www.google.com/maps/@10.5,106.5,15z"), "10.500000,106.500000");
assert.equal(mapQueryFromText("https://maps.google.com/?q=10.1,106.2"), "10.100000,106.200000");
assert.equal(mapQueryFromText("https://www.google.com/maps/place/Gala+Center/"), "Gala Center");
assert.equal(mapQueryFromText("không phải link"), null);
assert.equal(mapQueryFromText("https://maps.app.goo.gl/abc123"), null);
assert.ok(isShortMapsLink("https://maps.app.goo.gl/abc123"));

// Màu mặc định → biến CSS
const v = themeVars({ primary: "#511419", deep: "#380a0e", accent: "#c9a24a", cream: "#ece4d8", paper: "#fff7eb", outside: "#ffffff" });
assert.equal(v["--c-wine"], "81 20 25");
assert.equal(themeVars({ primary: "lỗi", deep: "#000000", accent: "#000000", cream: "#000000", paper: "#000000", outside: "#000000" })["--c-wine"], "0 0 0");
console.log("✓ parsers ok");
