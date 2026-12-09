"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin-auth";
import { db } from "@/lib/supabase";
import { MoveKind, stockMove } from "@/lib/stock";

function back(msg: string): never {
  revalidatePath("/admin/materials");
  revalidatePath("/");
  redirect(`/admin/materials?m=${encodeURIComponent(msg)}`);
}
const int = (v: FormDataEntryValue | null) => {
  const n = Number(String(v ?? "").trim());
  return Number.isInteger(n) ? n : NaN;
};
const text = (v: FormDataEntryValue | null, max = 200) => String(v ?? "").trim().slice(0, max) || null;

/** 資材の登録・更新 */
export async function saveMaterial(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id") ?? "").trim();
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(id)) back("IDは半角英小文字・数字・ハイフンで入力してください（例：jetstream-black）");
  const name = text(form.get("name"), 100);
  if (!name) back("名前を入力してください");
  const kind = String(form.get("kind"));
  if (!["blank", "packaging", "consumable"].includes(kind)) back("種類が正しくありません");
  const nums = ["reorder_point", "reorder_qty", "unit_cost_jpy", "lead_days"].map((k) => [k, String(form.get(k) ?? "").trim() === "" ? null : int(form.get(k))] as const);
  if (nums.some(([, v]) => v !== null && (Number.isNaN(v) || v < 0))) back("数値は0以上の整数で入力してください");
  const row = {
    id, name, kind,
    unit: text(form.get("unit"), 10) ?? "個",
    supplier: text(form.get("supplier")),
    note: text(form.get("note"), 500),
    ...Object.fromEntries(nums.map(([k, v]) => [k, v ?? (k === "reorder_point" || k === "reorder_qty" ? 0 : null)])),
    updated_at: new Date().toISOString(),
  };
  const { error } = await db().from("tag_materials").upsert(row);
  if (error) back(`保存できませんでした：${error.message}`);
  back(`「${name}」を保存しました`);
}

/** 入荷・廃棄・棚卸 */
export async function moveStock(form: FormData) {
  await requireAdmin();
  const materialId = String(form.get("material_id"));
  const kind = String(form.get("kind")) as MoveKind;
  const qty = int(form.get("qty"));
  if (!["receive", "scrap", "adjust"].includes(kind)) back("操作が正しくありません");
  if (Number.isNaN(qty) || qty < 0 || (kind !== "adjust" && qty === 0) || qty > 100000) back("数量を正しく入力してください");
  try {
    await stockMove(materialId, kind, qty, text(form.get("note"), 200));
  } catch (e) {
    back(`在庫を更新できませんでした：${e instanceof Error ? e.message : "不明"}`);
  }
  const label = kind === "receive" ? `${qty}個を入荷` : kind === "scrap" ? `${qty}個を廃棄` : `実数${qty}個に調整`;
  back(`${materialId}：${label}しました`);
}

/** 商品の部材構成（qty=0 で外す） */
export async function setComponent(form: FormData) {
  await requireAdmin();
  const productId = String(form.get("product_id"));
  const materialId = String(form.get("material_id"));
  const qty = int(form.get("qty"));
  if (Number.isNaN(qty) || qty < 0 || qty > 100) back("数量を正しく入力してください");
  const t = db().from("tag_product_components");
  const { error } = qty === 0
    ? await t.delete().eq("product_id", productId).eq("material_id", materialId)
    : await t.upsert({ product_id: productId, material_id: materialId, qty });
  if (error) back(`保存できませんでした：${error.message}`);
  back(qty === 0 ? "部材を外しました" : "部材構成を保存しました");
}
