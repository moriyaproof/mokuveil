import "server-only";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { env } from "./env";
import type { Product } from "./design";

export const BUCKET = "tag-uploads";

let client: SupabaseClient | null = null;
/** サーバー専用クライアント（secret key）。tag_ テーブルはRLSで匿名アクセス不可 */
export function db() {
  client ??= createClient(env.supabaseUrl(), env.supabaseSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

const PRODUCT_COLS = "id,name,shape,width_mm,height_mm,price_jpy,category,finish,laser,has_hole,description";

/** 公開中の品物（注文画面用） */
export async function listProducts(): Promise<Product[]> {
  const { data, error } = await db()
    .from("tag_products")
    .select(PRODUCT_COLS)
    .eq("active", true)
    .order("sort");
  if (error) throw error;
  const { data: stock, error: e2 } = await db().from("tag_product_stock").select("product_id,available");
  if (e2) throw e2;
  const avail = new Map((stock ?? []).map((r) => [r.product_id as string, r.available as number | null]));
  return (data ?? []).map((p) => ({ ...p, width_mm: Number(p.width_mm), height_mm: Number(p.height_mm), available: avail.get(p.id) ?? null })) as Product[];
}

export type AdminProduct = Omit<Product, "price_jpy"> & { price_jpy: number | null; active: boolean; sort: number };

/** 下書きも含めた全品物（管理画面・過去の注文の表示用） */
export async function listAllProducts(): Promise<AdminProduct[]> {
  const { data, error } = await db().from("tag_products").select(`${PRODUCT_COLS},active,sort`).order("sort");
  if (error) throw error;
  return (data ?? []).map((p) => ({ ...p, width_mm: Number(p.width_mm), height_mm: Number(p.height_mm) })) as AdminProduct[];
}

export type OrderStatus =
  | "awaiting_payment"
  | "authorized"
  | "awaiting_customer_fix"
  | "operator_fixing"
  | "awaiting_proof"
  | "approved"
  | "in_production"
  | "shipped"
  | "canceled"
  | "expired";

export const STATUS_LABEL: Record<OrderStatus, string> = {
  awaiting_payment: "支払い待ち",
  authorized: "要確認（与信済み）",
  awaiting_customer_fix: "お客様の修正待ち",
  operator_fixing: "オペレーター修正中",
  awaiting_proof: "お客様の確認待ち",
  approved: "確定・製作待ち",
  in_production: "製作中",
  shipped: "発送済み",
  canceled: "キャンセル",
  expired: "期限切れ",
};

export type Order = {
  id: string;
  order_no: string;
  status: OrderStatus;
  product_id: string;
  design: import("./design").Design;
  engrave_path: string;
  source_image_path: string | null;
  amount_jpy: number;
  shipping_jpy: number;
  customer_email: string | null;
  customer_name: string | null;
  shipping_address: Record<string, string | null> | null;
  phone: string | null;
  stripe_checkout_session_id: string | null;
  stripe_payment_intent_id: string | null;
  admin_note: string | null;
  authorized_at: string | null;
  approved_at: string | null;
  shipped_at: string | null;
  canceled_at: string | null;
  created_at: string;
  preflight: import("./intake").StoredPreflight | null;
  fix_token: string | null;
  fix_message: string | null;
  fix_requested_at: string | null;
  customer_fixed_at: string | null;
  revision: number;
  operator_fix: boolean;
  operator_request: string | null;
  operator_fee_jpy: number;
  proof_ok_at: string | null;
  quantity: number;
  stock_state: "none" | "reserved" | "consumed" | "released";
};

export type Fee = {
  id: string;
  order_id: string;
  kind: "operator_fix" | "extra";
  amount_jpy: number;
  status: "pending" | "paid" | "canceled" | "refunded";
  note: string | null;
  stripe_checkout_session_id: string | null;
  stripe_payment_intent_id: string | null;
  checkout_url: string | null;
  created_at: string;
  paid_at: string | null;
};
