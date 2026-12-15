import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/supabase";

const schema = z.object({
  kind: z.enum(["mochikomi", "matome", "other"]),
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(200),
  phone: z.string().trim().max(40).optional().transform((v) => v || null),
  quantity: z.coerce.number().int().min(1).max(100000).optional().or(z.literal("").transform(() => undefined)),
  item: z.string().trim().max(200).optional().transform((v) => v || null),
  message: z.string().trim().min(1).max(4000),
  /** ボット避け（人には見えない欄）。値が入っていたら受け付けたふりをして捨てる */
  website: z.string().optional(),
});

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "送信内容を読み取れませんでした" }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "入力内容をご確認ください（お名前・メールアドレス・ご相談内容は必須です）" }, { status: 400 });
  }
  const { website, quantity, ...v } = parsed.data;
  if (website) return NextResponse.json({ ok: true });
  const { error } = await db().from("tag_inquiries").insert({ ...v, quantity: quantity ?? null });
  if (error) {
    console.error("inquiry insert failed", error);
    return NextResponse.json({ error: "送信に失敗しました。時間をおいてもう一度お試しください" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
