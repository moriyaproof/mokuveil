-- 適用済み（Supabaseプロジェクト moriyaproof-site / migration: tag_shop_init）。記録用の写し。
-- 内容：tag_products / tag_orders / tag_jobs / tag_stripe_events、RLS有効（tag_products のみ公開読み取り）、
--       updated_at トリガー、商品3種の初期データ、非公開バケット tag-uploads（10MB・画像のみ）
-- 詳細はダッシュボードの Database > Migrations を参照

-- 0002 適用済み（migration: tag_shop_preflight_and_customer_fix）
-- tag_orders に preflight(jsonb), fix_token(unique), fix_message, fix_requested_at, customer_fixed_at, revision(int, 既定1) を追加
-- status に 'awaiting_customer_fix'（お客様の修正待ち）を追加

-- 0003 適用済み（migration: tag_shop_operator_fix, tag_fees_checkout_url）
-- tag_orders に operator_fix(bool), operator_request, operator_fee_jpy, proof_ok_at を追加
-- status に 'operator_fixing'（オペレーター修正中）, 'awaiting_proof'（お客様の確認待ち）を追加
-- tag_fees（別払いの料金：operator_fix / extra）を新設。RLS有効・匿名不可
