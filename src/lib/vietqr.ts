// Tạo chuỗi VietQR (chuẩn EMVCo / NAPAS 247) để vẽ mã QR chuyển khoản.

const tlv = (id: string, value: string) => id + String(value.length).padStart(2, "0") + value;

export function crc16(str: string) {
  let crc = 0xffff;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function buildVietQR(o: { bin: string; account: string; amount?: number; note?: string }) {
  const beneficiary = tlv("00", o.bin) + tlv("01", o.account);
  const merchant = tlv("00", "A000000727") + tlv("01", beneficiary) + tlv("02", "QRIBFTTA");
  let s =
    tlv("00", "01") +
    tlv("01", o.amount ? "12" : "11") +
    tlv("38", merchant) +
    tlv("53", "704");
  if (o.amount) s += tlv("54", String(o.amount));
  s += tlv("58", "VN");
  if (o.note) s += tlv("62", tlv("08", o.note));
  s += "6304";
  return s + crc16(s);
}

/** Tách chuỗi TLV (mã 2 số + độ dài 2 số + giá trị). null nếu hỏng */
function tlv2(s: string): Record<string, string> | null {
  const o: Record<string, string> = {};
  for (let i = 0; i < s.length; ) {
    const id = s.slice(i, i + 2), len = Number(s.slice(i + 2, i + 4));
    if (!/^\d{2}$/.test(id) || !Number.isInteger(len) || i + 4 + len > s.length) return null;
    o[id] = s.slice(i + 4, i + 4 + len);
    i += 4 + len;
  }
  return o;
}

/** Đọc nội dung mã VietQR chuyển khoản: mã BIN ngân hàng, số tài khoản, tên (chỉ khi mã có ghi tên) */
export function parseVietQR(text: string): { bin: string; account: string; name?: string } | null {
  const s = text.trim();
  const top = tlv2(s);
  if (!top?.["38"]) return null;
  if (top["63"] && crc16(s.slice(0, -4)) !== top["63"].toUpperCase()) return null; // mã bị đọc sai
  const m = tlv2(top["38"]);
  if (!m || m["00"] !== "A000000727" || !m["01"]) return null;
  const b = tlv2(m["01"]);
  if (!b?.["00"] || !b["01"]) return null;
  return { bin: b["00"], account: b["01"], name: top["59"]?.trim() || undefined };
}

export const bankFromBin = (bin: string) => Object.entries(BANK_BIN).find(([, v]) => v === bin)?.[0];

// Một số mã BIN thường dùng (tham khảo)
export const BANK_BIN: Record<string, string> = {
  Vietcombank: "970436",
  BIDV: "970418",
  VietinBank: "970415",
  Agribank: "970405",
  Techcombank: "970407",
  MBBank: "970422",
  ACB: "970416",
  VPBank: "970432",
  TPBank: "970423",
  Sacombank: "970403",
};
