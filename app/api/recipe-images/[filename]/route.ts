import { uploadedFilenamePattern } from "../../../lib/recipe-images/paths";
import { readRecipeImage } from "../../../lib/recipe-images/storage";
export const runtime = "nodejs";
type Context = { params: Promise<{ filename: string }> };
export async function GET(_request: Request, { params }: Context) {
  const { filename } = await params;
  if (!uploadedFilenamePattern.test(filename)) return new Response(null, { status: 404 });
  try {
    const data = await readRecipeImage(filename);
    if (!data) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(data), { headers: {
      "Content-Type": "image/webp", "Content-Length": String(data.length),
      "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff",
    } });
  } catch { return new Response(null, { status: 500 }); }
}
