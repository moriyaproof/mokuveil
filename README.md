# 刻印ステンレスタグ オーダーサイト（第1段階）

お客様がデザイン → Stripeで**与信のみ** → 管理画面で入稿データを確認 → **承認で決済確定**＋製作キュー登録 → 発送。

## 構成
- Next.js 16（App Router）/ Vercel想定
- Supabase：プロジェクト `moriyaproof-site` に `tag_` 接頭辞のテーブルで同居
  - `tag_products` 商品（価格はここが正。サーバー側で再計算）
  - `tag_orders` 注文 / `tag_jobs` 製作ジョブ / `tag_stripe_events` Webhook重複防止
  - Storage `tag-uploads`（非公開）：`orders/{id}/engrave.png`（20px/mm、白地に黒）と元画像
- Stripe Checkout（`capture_method: manual`）

## セットアップ
1. `cp .env.example .env.local` して値を入れる
   - `SUPABASE_SECRET_KEY`：Supabaseダッシュボード > Project Settings > API Keys の secret key
   - `STRIPE_SECRET_KEY`：Stripeダッシュボード（テストモード）> 開発者 > APIキー
   - `ADMIN_PASSWORD`：管理画面用（16文字以上推奨）
2. `npm install && npm run dev`
3. Webhook（ローカル）：Stripe CLIで
   `stripe listen --forward-to localhost:3000/api/stripe/webhook`
   表示される `whsec_...` を `STRIPE_WEBHOOK_SECRET` に設定
4. テストカード `4242 4242 4242 4242`（有効期限は未来の日付、CVCは任意）で注文 → `/admin` で承認

### 本番（Vercel）
- 環境変数を同じく設定し、`SITE_URL` を本番URLに
- Stripeダッシュボード > Webhook に `https://<ドメイン>/api/stripe/webhook` を登録
  イベント：`checkout.session.completed` `checkout.session.expired` `payment_intent.canceled`（別払いの料金も同じWebhookで処理）

## 運用上の注意
- カードの与信は**約7日で失効**。一覧で5日超を赤字表示。失効すると Webhook で自動キャンセル
- 公開前に `/legal/tokushoho`（【要記入】箇所）と `/legal/terms`（雛形）を整備すること
- 商品・価格は `tag_products` を直接編集（価格は仮：ドッグタグ¥2,980／丸型¥2,480／プレート¥2,780、送料¥370）

## データチェックとお客様による修正
- 画像・文字を入れるとブラウザ内で自動チェック（ルールベース、`src/lib/preflight.ts`）
  - 解像度／ピンボケ（写真のみ）／コントラスト／写真の白黒化／画像が消えている／ゴミ点／細すぎる線（0.1mm以下、プレビューで赤表示）／黒の面積／文字の小ささ
  - 各指摘に「直すボタン」（写真風にする・線を太くする・細かい点を消す・明るさ自動補正・画像を小さくする など）
  - NG：送信不可／注意：了承チェックで送信可／結果は注文に記録され管理画面に表示
  - 基準値は `RULES` に集約。実機で彫り比べて調整すること
- 注文後の修正：管理画面「修正依頼のリンクを発行」→ リンクをお客様に送る → お客様が同じ画面で直して再送（無料・与信はそのまま）→「要確認」に戻る
  - 版ごとにファイルを残す（`engrave-r1.png`, `engrave-r2.png` …）
  - メール送信は未実装。リンクは管理画面からコピーして送る

## オペレーター修正（1件 ¥3,000〜）
- 注文時：チェックが「注意」「製作できない」のとき、お客様が「オペレーターに修正を依頼（+¥3,000〜）」を選べる
  - 基本料金は本体と同じ与信に含む → 支払い後は「オペレーター修正」タブへ
- 注文後：修正依頼リンクの画面で「オペレーターに修正を依頼」→ ¥3,000を別途お支払い（即時決済）
  - この時点で本体の与信も確定（7日の失効を防ぐ）→「オペレーター修正」タブへ
- オペレーター：PNG（または元画像）をダウンロード → 修正 → 管理画面から登録（サイズは自動検査）→ 確認リンクをお客様へ
- お客様：仕上がりを見て「OK」→「要確認」に戻り、店が承認して製作／「もう一度直してほしい」→ 再びオペレーター修正へ
- 「〜」の部分：管理画面で金額を入れて追加料金の支払いリンクを発行（24時間有効）。支払い状況は注文詳細に表示
- 料金は `OPERATOR_FIX_BASE_JPY`（`src/lib/design.ts`）
- 決済確定後のキャンセルは管理画面からは取り消せない。返金はStripeダッシュボードから行う

## 次の段階
- 第2段階：AIによる入稿チェック（権利侵害の疑い・不鮮明・細線）と、画像の線画化・背景除去
- 出力：工房のPCで純正ソフト LDS を使い、人が操作して彫刻する（機器 lp5-ab5d7e）。外部からの自動送信は行わない
  - 管理画面からPNG/SVGをダウンロード → PC版LDSに読み込み → 寸法・位置を確認して開始
  - スマホ（LDSアプリ）での出力は当面使わない
