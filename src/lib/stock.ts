import "server-only";
import { db } from "./supabase";

/** 部材が足りず引き当てできなかった */
export class OutOfStock extends Error {
  constructor(public materialId: string) {
    super(`out_of_stock:${materialId}`);
  }
}

async function rpc(fn: string, args: Record<string, unknown>) {
  const { error } = await db().rpc(fn, args);
  if (!error) return;
  const m = error.message.match(/out_of_stock:(\S+)/);
  if (m) throw new OutOfStock(m[1]);
  throw new Error(`${fn}: ${error.message}`);
}

/** 注文の部材を引き当てる（何度呼んでも1回分だけ） */
export const reserveOrder = (orderId: string) => rpc("tag_reserve_order", { p_order: orderId });
/** 引き当てを戻す（キャンセル・期限切れ・却下） */
export const releaseOrder = (orderId: string) => rpc("tag_release_order", { p_order: orderId });
/** 製作に入ったら実在庫から引く */
export const consumeOrder = (orderId: string) => rpc("tag_consume_order", { p_order: orderId });

export type MoveKind = "receive" | "scrap" | "adjust";
/** 入荷・廃棄（彫り損じなど）・棚卸（qty は数え直した実数） */
export const stockMove = (materialId: string, kind: MoveKind, qty: number, note: string | null, orderId: string | null = null) =>
  rpc("tag_stock_move", { p_material: materialId, p_kind: kind, p_qty: qty, p_order: orderId, p_note: note });

/** 商品ごとの今売れる数（部材構成が未登録の商品は null＝在庫管理なし） */
export async function productAvailability(): Promise<Map<string, number | null>> {
  const { data, error } = await db().from("tag_product_stock").select("product_id,available");
  if (error) throw error;
  return new Map((data ?? []).map((r) => [r.product_id as string, r.available as number | null]));
}

export type Material = {
  id: string;
  name: string;
  kind: "blank" | "packaging" | "consumable";
  unit: string;
  on_hand: number;
  reserved: number;
  reorder_point: number;
  reorder_qty: number;
  unit_cost_jpy: number | null;
  supplier: string | null;
  lead_days: number | null;
  active: boolean;
  note: string | null;
};

export const MATERIAL_KIND_LABEL: Record<Material["kind"], string> = { blank: "本体（名入れ前）", packaging: "梱包・付属", consumable: "消耗品" };
export const MOVE_LABEL: Record<string, string> = {
  receive: "入荷", reserve: "引き当て", release: "引き当て戻し", consume: "製作で使用", scrap: "廃棄", adjust: "棚卸の調整",
};
