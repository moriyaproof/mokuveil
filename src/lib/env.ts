import "server-only";

function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`環境変数 ${name} が未設定です（.env.example を参照）`);
  return v;
}

export const env = {
  supabaseUrl: () => req("SUPABASE_URL"),
  supabaseSecretKey: () => req("SUPABASE_SECRET_KEY"),
  stripeSecretKey: () => req("STRIPE_SECRET_KEY"),
  stripeWebhookSecret: () => req("STRIPE_WEBHOOK_SECRET"),
  adminPassword: () => req("ADMIN_PASSWORD"),
  /** 製作に使う機器（tag_machines.id） */
  machineId: () => process.env.MACHINE_ID || "lp5-ab5d7e",
  shippingJpy: () => Number(process.env.SHIPPING_JPY ?? 370),
  siteUrl: (fallback: string) => (process.env.SITE_URL || fallback).replace(/\/$/, ""),
};
