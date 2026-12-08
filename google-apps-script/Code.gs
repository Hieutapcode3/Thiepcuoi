/**
 * Lưu "Xác nhận tham dự" + "Lời chúc" của thiệp cưới vào Google Sheet.
 * Cách cài: xem README.md (mục "Lưu lời chúc & xác nhận tham dự").
 *
 * 1. Tạo Google Sheet mới → Tiện ích mở rộng → Apps Script → dán toàn bộ file này.
 * 2. Đổi SECRET bên dưới thành một chuỗi bí mật bất kỳ (trùng với GOOGLE_SCRIPT_SECRET trên Vercel).
 * 3. Triển khai → Tùy chọn triển khai mới → Ứng dụng web: "Thực thi với tư cách: Tôi", "Ai có quyền truy cập: Bất kỳ ai".
 */
const SECRET = "doi-chuoi-bi-mat-nay";

const SHEETS = {
  rsvp: { name: "XacNhanThamDu", header: ["Thời gian", "Tên", "Tham dự", "ISO", "Thiệp (trống = thiệp chính)"] },
  wish: { name: "LoiChuc", header: ["Thời gian", "Tên", "Lời chúc", "ISO", "Hiển thị (bỏ trống = hiện, gõ 'an' = ẩn)", "Thiệp (trống = thiệp chính)"] },
};

function sheet_(kind) {
  const cfg = SHEETS[kind];
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(cfg.name);
  if (!sh) {
    sh = ss.insertSheet(cfg.name);
    sh.appendRow(cfg.header);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, cfg.header.length).setFontWeight("bold");
  } else if (sh.getLastColumn() < cfg.header.length) {
    sh.getRange(1, 1, 1, cfg.header.length).setValues([cfg.header]).setFontWeight("bold"); // bảng cũ thiếu cột mới
  }
  return sh;
}

// chống công thức độc (= + - @ ở đầu ô) và cắt độ dài
function clean_(v, max) {
  let s = String(v == null ? "" : v).trim().slice(0, max);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function vnTime_(d) {
  return Utilities.formatDate(d, "Asia/Ho_Chi_Minh", "dd/MM/yyyy HH:mm:ss");
}

/** GET ?action=wishes&secret=... → danh sách lời chúc (mới nhất trước) */
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.secret !== SECRET) return json_({ ok: false, error: "unauthorized" });
  if (p.action !== "wishes") return json_({ ok: false, error: "unknown action" });
  const rows = sheet_("wish").getDataRange().getValues().slice(1);
  const wishes = rows
    .filter((r) => r[1] && r[2] && String(r[4] || "").toLowerCase() !== "an" && String(r[5] || "") === (p.card || ""))
    .map((r) => ({ name: String(r[1]), message: String(r[2]), createdAt: String(r[3]) }))
    .reverse()
    .slice(0, 300);
  return json_({ ok: true, wishes: wishes });
}

/** POST {secret, type: "rsvp"|"wish", name, attending?, message?} → thêm 1 dòng */
function doPost(e) {
  let body = {};
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: "bad json" }); }
  if (body.secret !== SECRET) return json_({ ok: false, error: "unauthorized" });
  const now = new Date();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (body.type === "rsvp") {
      sheet_("rsvp").appendRow([vnTime_(now), clean_(body.name, 120), body.attending === "yes" ? "Có" : "Không", now.toISOString(), clean_(body.card, 40)]);
    } else if (body.type === "wish") {
      sheet_("wish").appendRow([vnTime_(now), clean_(body.name, 120), clean_(body.message, 2000), now.toISOString(), "", clean_(body.card, 40)]);
    } else {
      return json_({ ok: false, error: "unknown type" });
    }
  } finally {
    lock.releaseLock();
  }
  return json_({ ok: true, createdAt: now.toISOString() });
}
