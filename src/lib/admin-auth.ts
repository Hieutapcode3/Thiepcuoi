import { createHash, timingSafeEqual } from "node:crypto";

/** So mật khẩu với ADMIN_PASSWORD (biến môi trường). Chưa đặt mật khẩu → luôn từ chối. */
export function checkPassword(given: string | null | undefined) {
  const want = process.env.ADMIN_PASSWORD;
  if (!want || !given) return false;
  const h = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(h(given), h(want));
}
export const isAdmin = (req: Request) => checkPassword(req.headers.get("x-admin-password"));
