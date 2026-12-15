"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin-auth";
import { db } from "@/lib/supabase";
import { CATEGORIES, FINISH } from "@/lib/design";

function back(msg: string, edit?: string): never {
  revalidatePath("/admin/products");
  revalidatePath("/order");
  revalidatePath("/");
  redirect(`/admin/products?m=${encodeURIComponent(msg)}${edit ? `&edit=${edit}#form` : ""}`);
}
const num = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return s === "" ? null : Number(s);
};

/** 品物の登録・更新 */
export async function saveProduct(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id") ?? "").trim();
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(id)) back("IDは半角英小文字・数字・ハイフンで入力してください（例：wood-coaster-90）");
  const name = String(form.get("name") ?? "").trim().slice(0, 100);
  if (!name) back("名前を入力してください", id);
  const category = String(form.get("category"));
  const finish = String(form.get("finish"));
  const shape = String(form.get("shape"));
  const laser = String(form.get("laser"));
  if (!CATEGORIES.includes(category as never) || !(finish in FINISH) || !["dogtag", "round", "rect", "wrap"].includes(shape) || !["fiber", "diode"].includes(laser)) back("種類・素材・形・レーザーの選択が正しくありません", id);
  const width = num(form.get("width_mm"));
  const height = shape === "round" ? width : num(form.get("height_mm"));
  if (!width || !height || width < 5 || height < 3 || width > 300 || height > 300) back("大きさは 5〜300mm（高さは3mm以上）で入力してください", id);
  const price = num(form.get("price_jpy"));
  if (price !== null && (!Number.isInteger(price) || price <= 0)) back("価格は1円以上の整数で入力してください（未定なら空欄）", id);
  const active = form.get("active") === "on";
  if (active && price === null) back("公開するには価格を入れてください", id);
  const sort = num(form.get("sort")) ?? 0;
  const row = {
    id,
    name,
    category,
    finish,
    shape,
    laser,
    width_mm: width,
    height_mm: height,
    has_hole: shape !== "wrap" && form.get("has_hole") === "on",
    price_jpy: price,
    active,
    sort: Number.isInteger(sort) ? sort : 0,
    description: String(form.get("description") ?? "").trim().slice(0, 500) || null,
  };
  const { error } = await db().from("tag_products").upsert(row);
  if (error) back(`保存できませんでした：${error.message}`, id);
  back(`「${name}」を保存しました${active ? "（公開中）" : "（非公開）"}`);
}
