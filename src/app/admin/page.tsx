import type { Metadata } from "next";
import AdminEditor from "@/components/admin/AdminEditor";

export const metadata: Metadata = { title: "Chỉnh sửa thiệp", robots: { index: false, follow: false } };

export default function AdminPage() {
  return <AdminEditor />;
}
