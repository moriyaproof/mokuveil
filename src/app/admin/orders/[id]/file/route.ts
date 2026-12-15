// 管理者向け：入稿ファイルの表示・ダウンロード（PNG / 元画像 / 寸法つきSVG）
import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin-auth";
import { BUCKET, db, listAllProducts, Order } from "@/lib/supabase";
import { outlineSvgPath } from "@/lib/design";

export const runtime = "nodejs";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return new NextResponse("unauthorized", { status: 401 });
  const { id } = await params;
  const kind = req.nextUrl.searchParams.get("kind") ?? "engrave";
  const download = req.nextUrl.searchParams.has("dl");

  const { data: o } = await db().from("tag_orders").select("*").eq("id", id).single<Order>();
  if (!o) return new NextResponse("not found", { status: 404 });

  const path = kind === "source" ? o.source_image_path : o.engrave_path;
  if (!path) return new NextResponse("not found", { status: 404 });
  const { data: blob, error } = await db().storage.from(BUCKET).download(path);
  if (error || !blob) return new NextResponse("not found", { status: 404 });
  const buf = Buffer.from(await blob.arrayBuffer());

  const headers: Record<string, string> = { "Cache-Control": "private, no-store" };
  if (kind === "svg") {
    // 実寸（mm）のSVG。外形線は「刻印しない」レイヤーとして別グループに入れている
    const product = (await listAllProducts()).find((p) => p.id === o.product_id) as import("@/lib/design").Product | undefined;
    if (!product) return new NextResponse("product not found", { status: 404 });
    const { width_mm: w, height_mm: h } = product;
    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}">
  <title>${o.order_no} ${product.name}</title>
  <g id="engrave">
    <image x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" xlink:href="data:image/png;base64,${buf.toString("base64")}"/>
  </g>
  <g id="outline_DO_NOT_ENGRAVE" fill="none" stroke="#ff0000" stroke-width="0.05">
    <path d="${outlineSvgPath(product)}"/>
  </g>
</svg>`;
    headers["Content-Type"] = "image/svg+xml";
    headers["Content-Disposition"] = `attachment; filename="${o.order_no}.svg"`;
    return new NextResponse(svg, { headers });
  }

  headers["Content-Type"] = blob.type || "application/octet-stream";
  const ext = path.split(".").pop();
  if (download) headers["Content-Disposition"] = `attachment; filename="${o.order_no}-${kind}.${ext}"`;
  return new NextResponse(buf, { headers });
}
