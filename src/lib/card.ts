// Mã thiệp = phần sau tên miền: /nha-gai → "nha-gai". Chuỗi rỗng = thiệp chính ở "/".
export const isCard = (v: string) => /^[a-z0-9-]{1,40}$/.test(v) && v !== "admin" && v !== "api";

/** ?card=... của một request: "" = thiệp chính, null = mã sai (đừng ghi nhầm vào thiệp chính) */
export function cardParam(req: Request) {
  const v = new URL(req.url).searchParams.get("card") ?? "";
  return v === "" || isCard(v) ? v : null;
}

/** Mã thiệp đang mở trên trình duyệt (/admin dùng ?card=) */
export function currentCard() {
  const v = location.pathname === "/admin" ? new URLSearchParams(location.search).get("card") ?? "" : location.pathname.replace(/^\/|\/$/g, "");
  return isCard(v) ? v : "";
}
