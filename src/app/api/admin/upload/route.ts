// Cấp quyền cho trình duyệt tải ảnh / nhạc thẳng lên Vercel Blob (file lớn như mp3 không phải đi qua máy chủ).
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { checkPassword } from "@/lib/admin-auth";

export async function POST(req: Request) {
  const body = (await req.json()) as HandleUploadBody;
  try {
    const res = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (_pathname, clientPayload) => {
        if (!checkPassword(clientPayload)) throw new Error("Sai mật khẩu");
        return {
          allowedContentTypes: ["image/webp", "image/jpeg", "image/png", "audio/mpeg", "audio/mp3", "audio/mp4", "audio/x-m4a", "audio/aac"],
          maximumSizeInBytes: 25 * 1024 * 1024,
        };
      },
      onUploadCompleted: async () => {},
    });
    return Response.json(res);
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
