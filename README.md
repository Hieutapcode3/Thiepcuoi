# Thiệp cưới – Minimalism Đỏ Đậm

Thiệp cưới online (Next.js 14 + Tailwind 3 + TypeScript), phong cách đỏ rượu – giấy kem – hoa – phong bì.
Có hiệu ứng 3D bằng Three.js (bìa, phong bì, cánh hoa rơi, album vòng quay, lì xì). Máy không có WebGL hoặc bật "giảm chuyển động" sẽ tự dùng bản CSS phẳng.
Ảnh hoa/phong bì lấy từ bản mẫu chungdoi.com để dùng nội bộ — nếu đưa lên mạng công khai hãy thay bằng ảnh của bạn.

## Chạy
```
npm install
npm run dev
```
Mở http://localhost:3000 (màn bìa) hoặc http://localhost:3000/?open=1 (vào thẳng thiệp).

## Hiệu ứng 3D (Three.js)
Mã nằm ở `src/components/gl/` và `src/lib/gl/`:
- `CoverScene` — tim 3D kim loại/lụa lơ lửng có ánh sáng + bóng đổ; bấm "Mở thiệp" thì tim và cánh hoa bắn ra từ con dấu.
- `HeroEnvelope3D` — nắp phong bì lật mở, ảnh trượt lên, hoa hiện ra; nghiêng theo chuột / con quay điện thoại (iOS sẽ hỏi quyền khi bấm "Mở thiệp").
- `AmbientScene` — cánh hoa hồng rơi 3D (phản ứng với cuộn trang) + bụi vàng lấp lánh, phủ cả trang.
- `AlbumRing3D` — album vòng quay: kéo ngang để xoay, bấm ảnh bên cạnh để xoay tới, bấm ảnh giữa để xem lớn.
- `GiftEnvelopes3D` — hai bao lì xì 3D, bấm thì lật 360°.
Chỉnh nhanh: số lượng tim/cánh hoa (`N` trong `CoverScene`, `AmbientScene`), tốc độ rơi (`vy`), màu (`PETAL_COLORS`, `COLORS`).
Three.js được nạp riêng (`next/dynamic`, chỉ ở trình duyệt) nên không làm chậm lần tải đầu của phần chữ.

## Sửa nội dung
- `src/data/wedding.ts`: tên, ngày, địa điểm, lịch trình, dress code, tài khoản ngân hàng (đang là số giả), lời chúc mẫu, nhạc (`music.url`, để trống = không có nhạc).
- Thay ảnh: bỏ ảnh thật vào `public/photos/` rồi sửa đường dẫn trong `wedding.ts`.
- Màu/phông: `tailwind.config.ts`, `src/app/layout.tsx`.

## Đã kiểm tra
- Gõ kiểu TypeScript (không còn lỗi thật), bundle esbuild, chạy Chromium ở 390px và 1280px:
  mở bìa, RSVP, gợi ý + gửi lời chúc, hộp quà + 2 mã QR, album + lightbox, không lỗi console, không tràn ngang.
- Mã VietQR (CRC16) đã đối chiếu với 2 chuỗi thật.

## Chưa kiểm tra / lưu ý
- Hiệu ứng 3D đã chạy thử trong Chromium (WebGL phần mềm): bìa, nổ tim, phong bì, album, lì xì, không lỗi console. Chưa thử trên GPU/điện thoại thật nên hãy xem thử độ mượt; nếu máy yếu giảm `N` hoặc `maxDpr`.
- Chưa chạy `next build` thật (môi trường dựng không tải được npm); hãy chạy `npm install && npm run build` ở máy bạn.
- Bản kiểm thử dùng Tailwind 4 để xấp xỉ Tailwind 3 – có thể lệch vài pixel.
- RSVP và sổ lưu bút đang lưu bằng localStorage (`src/lib/storage.ts`); cần backend thật để chủ nhà xem được.
- Bản đồ Google nhúng cần mạng; chưa có file nhạc; font tải từ Google Fonts.
- Số tài khoản trong dữ liệu là số giả, phải thay trước khi dùng.

## Lưu lời chúc & xác nhận tham dự (Google Sheet)

1. Tạo một Google Sheet mới (vd. "Thiệp cưới – dữ liệu khách").
2. Trong Sheet: **Tiện ích mở rộng → Apps Script**, xoá code mẫu, dán toàn bộ `google-apps-script/Code.gs`.
   Đổi dòng `const SECRET = "doi-chuoi-bi-mat-nay";` thành một chuỗi bí mật của bạn. Bấm 💾 Lưu.
3. **Triển khai → Tùy chọn triển khai mới →** ⚙ chọn **Ứng dụng web**:
   - Thực thi với tư cách: **Tôi**
   - Người có quyền truy cập: **Bất kỳ ai**
   Bấm Triển khai, cho phép quyền truy cập, chép **URL ứng dụng web** (…/exec).
4. Trên Vercel: **Settings → Environment Variables**, thêm:
   - `GOOGLE_SCRIPT_URL` = URL vừa chép
   - `GOOGLE_SCRIPT_SECRET` = chuỗi bí mật ở bước 2
   rồi vào **Deployments → … → Redeploy**.
5. Xong: mỗi lời chúc / xác nhận là một dòng trong trang tính `Nhà trai` hoặc `Nhà gái` (theo kiểu thiệp), cột "Loại" để lọc.
   Muốn ẩn một lời chúc khỏi thiệp: gõ `an` vào cột "Hiển thị" của dòng đó.

Chạy thử trên máy: tạo file `.env.local` với 2 biến trên rồi `npm run dev`.
Sửa Code.gs sau này: **Triển khai → Quản lý triển khai → ✏ → Phiên bản: Mới** (giữ nguyên URL).

## Nhiều thiệp trên một web

- Vào `/admin` → **+ Thiệp mới** → nhập mã (vd. `nha-gai`) → sửa nội dung → **Lưu**. Link thiệp là `https://<tên-miền>/nha-gai`.
- Xoá thiệp: chọn thiệp trong `/admin` → **Xoá thiệp này**. Lời chúc vẫn còn trong Sheet, tạo lại đúng mã cũ sẽ hiện lại.
- Thiệp chính vẫn ở `/`. Mật khẩu `/admin` dùng chung cho mọi thiệp.
- Lời chúc và xác nhận tham dự tách theo thiệp (cột "Thiệp" trong Sheet). Sau khi đổi `Code.gs` phải triển khai **phiên bản mới**.

## Trang chỉnh sửa /admin (sửa chữ, ảnh, nhạc, hiệu ứng không cần code)

1. Cài gói: `npm i @vercel/blob`
2. Trên Vercel → dự án → **Storage → Create Database → Blob** → tạo xong bấm **Connect** vào dự án
   (Vercel tự thêm biến `BLOB_READ_WRITE_TOKEN`).
3. **Settings → Environment Variables** → thêm `ADMIN_PASSWORD` = mật khẩu bạn tự đặt.
4. `git add . && git commit -m "Trang admin" && git push` → mở `https://<tên-miền>/admin`.

- Sửa bên trái, thiệp bên phải đổi ngay. Bấm **Lưu & cập nhật thiệp** là trang chính cập nhật (không cần push).
- Ảnh tự thu nhỏ còn cạnh dài 1600px rồi tải lên Blob. Nhạc nên ≤ 5 MB.
- Chưa từng bấm Lưu → trang chính dùng nội dung trong `src/data/wedding.ts` + `src/data/intro.ts`.
- Chạy trên máy: `.env.local` cần `BLOB_READ_WRITE_TOKEN` (chép từ Vercel, hoặc `npx vercel env pull .env.local`) và `ADMIN_PASSWORD`.
- Ảnh đã xoá khỏi album vẫn nằm trong Blob (không tự dọn); xoá tay ở Vercel → Storage → Blob nếu cần.

### Thêm ở /admin: QR, bản đồ, màu sắc
- **Mừng cưới → 📷 Điền tự động từ ảnh mã QR**: đọc ảnh QR chuyển khoản, tự điền ngân hàng / BIN / số tài khoản (tên chỉ có khi mã ghi tên). Bộ đọc jsQR tải từ cdn.jsdelivr.net khi cần.
- **Tiệc cưới → Ghim đúng vị trí**: dán link Google Maps (Chia sẻ → Sao chép đường liên kết) hoặc toạ độ; bản đồ và nút Chỉ đường dùng đúng điểm đó.
- **Màu sắc**: 6 màu chính (biến CSS `--c-*`, xem `src/lib/theme.ts`); nút 🎯 để bấm vào thiệp và mở đúng ô màu. Phong bì, hoa, ảnh 3D giữ màu gốc.
- Kiểm tra bộ đọc: `node scripts/check-parsers.mjs`
