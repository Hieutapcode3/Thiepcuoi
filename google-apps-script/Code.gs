/**
 * Lưu "Xác nhận tham dự" + "Lời chúc" của thiệp cưới vào Google Sheet.
 * Cách cài: xem README.md (mục "Lưu lời chúc & xác nhận tham dự").
 *
 * 1. Tạo Google Sheet mới → Tiện ích mở rộng → Apps Script → dán toàn bộ file này.
 * 2. Đổi SECRET bên dưới thành một chuỗi bí mật bất kỳ (trùng với GOOGLE_SCRIPT_SECRET trên Vercel).
 * 3. Triển khai → Tùy chọn triển khai mới → Ứng dụng web: "Thực thi với tư cách: Tôi", "Ai có quyền truy cập: Bất kỳ ai".
 */
const SECRET = "doi-chuoi-bi-mat-nay";

// Mỗi bên một trang tính, lời chúc và xác nhận tham dự chung một bảng (cột "Loại" để lọc)
const TABS = { trai: "Nhà trai", gai: "Nhà gái" };
const HEADER = ["Thời gian", "Loại", "Tên", "Tham dự", "Lời chúc", "Hiển thị (gõ 'an' = ẩn lời chúc)", "Thiệp (trống = thiệp chính)", "ISO"];
const COL = { type: 1, name: 2, attending: 3, message: 4, hidden: 5, card: 6, iso: 7 }; // vị trí cột (đếm từ 0)

function sheet_(side) {
  const name = TABS[side] || TABS.trai;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (sh) return sh;
  sh = ss.insertSheet(name);
  const n = HEADER.length;
  sh.getRange(1, 1, 1, n).setValues([HEADER]).setFontWeight("bold").setFontColor("#ffffff").setBackground("#511419");
  sh.setFrozenRows(1);
  // shortcut: sọc màu + bộ lọc phủ 1000 dòng đầu; quá 1000 khách thì kéo dài vùng sọc trong Sheet
  const all = sh.getRange(1, 1, sh.getMaxRows(), n);
  all.applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false);
  all.createFilter();
  sh.getRange(2, COL.message + 1, sh.getMaxRows() - 1, 1).setWrap(true);
  [140, 90, 160, 80, 360, 120, 120, 170].forEach((w, i) => sh.setColumnWidth(i + 1, w));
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

/** GET ?action=wishes&secret=... → lời chúc của CẢ nhà trai và nhà gái, mọi link thiệp đều hiện chung (mới nhất trước) */
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.secret !== SECRET) return json_({ ok: false, error: "unauthorized" });
  if (p.action !== "wishes") return json_({ ok: false, error: "unknown action" });
  const rows = Object.keys(TABS).reduce((all, side) => all.concat(sheet_(side).getDataRange().getValues().slice(1)), []);
  const wishes = rows
    .filter((r) => r[COL.type] === "Lời chúc" && r[COL.name] && r[COL.message] && String(r[COL.hidden] || "").toLowerCase() !== "an")
    .map((r) => ({ name: String(r[COL.name]), message: String(r[COL.message]), createdAt: String(r[COL.iso]) }))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .slice(0, 300);
  return json_({ ok: true, wishes: wishes });
}

/** POST {secret, side, card, type: "rsvp"|"wish", name, attending?, message?} → thêm 1 dòng vào trang của bên đó */
function doPost(e) {
  let body = {};
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: "bad json" }); }
  if (body.secret !== SECRET) return json_({ ok: false, error: "unauthorized" });
  if (body.type !== "rsvp" && body.type !== "wish") return json_({ ok: false, error: "unknown type" });
  const now = new Date();
  const row = [
    vnTime_(now),
    body.type === "rsvp" ? "Tham dự" : "Lời chúc",
    clean_(body.name, 120),
    body.type === "rsvp" ? (body.attending === "yes" ? "Có" : "Không") : "",
    body.type === "wish" ? clean_(body.message, 2000) : "",
    "",
    clean_(body.card, 40),
    now.toISOString(),
  ];
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    sheet_(body.side).appendRow(row);
  } finally {
    lock.releaseLock();
  }
  return json_({ ok: true, createdAt: now.toISOString() });
}
