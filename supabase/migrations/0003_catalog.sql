-- 0003 品物の種類を広げる（金属・木・革・筒形）＋お問い合わせ（持ち込み・まとめ注文の相談）
-- migration: tag_catalog_and_inquiries

alter table public.tag_products
  add column if not exists category text not null default 'metal'
    check (category in ('metal','wood','leather','cylinder')),
  add column if not exists finish text not null default 'stainless'
    check (finish in ('stainless','brass','aluminum_black','wood','bamboo','cork','leather')),
  add column if not exists has_hole boolean not null default true;

alter table public.tag_products drop constraint if exists tag_products_shape_check;
alter table public.tag_products add constraint tag_products_shape_check
  check (shape in ('dogtag','round','rect','wrap'));

-- 下書き（未公開）の品物は価格未設定を許す。公開するには価格が必要
alter table public.tag_products alter column price_jpy drop not null;
alter table public.tag_products drop constraint if exists tag_products_price_jpy_check;
alter table public.tag_products add constraint tag_products_price_jpy_check
  check (price_jpy is null or price_jpy > 0);
alter table public.tag_products add constraint tag_products_active_needs_price
  check (not active or price_jpy is not null);

-- 下書きの品物（未公開・価格未設定）。サイズと価格を管理画面で確かめてから公開する
insert into public.tag_products (id,name,shape,width_mm,height_mm,price_jpy,active,sort,laser,category,finish,has_hole,description) values
  ('brass-rect-40x20','真鍮プレート 40×20mm','rect',40,20,null,false,20,'fiber','metal','brass',true,'下書き：サイズ・価格を確認して公開'),
  ('alu-black-50x28','アルミ（黒）タグ 50×28mm','dogtag',50,28,null,false,21,'fiber','metal','aluminum_black',true,'下書き：サイズ・価格を確認して公開'),
  ('wood-coaster-90','木製コースター 丸 Φ90mm','round',90,90,null,false,30,'diode','wood','wood',false,'下書き：サイズ・価格を確認して公開'),
  ('wood-key-50x30','木製キーホルダー 50×30mm','rect',50,30,null,false,31,'diode','wood','wood',true,'下書き：サイズ・価格を確認して公開'),
  ('bamboo-coaster-90','竹のコースター 角 90×90mm','rect',90,90,null,false,32,'diode','wood','bamboo',false,'下書き：サイズ・価格を確認して公開'),
  ('cork-coaster-95','コルクコースター 丸 Φ95mm','round',95,95,null,false,33,'diode','wood','cork',false,'下書き：サイズ・価格を確認して公開'),
  ('leather-key-60x25','革キーホルダー 60×25mm','rect',60,25,null,false,40,'diode','leather','leather',true,'下書き：サイズ・価格を確認して公開'),
  ('leather-tag-70x40','革タグ 70×40mm','rect',70,40,null,false,41,'diode','leather','leather',true,'下書き：サイズ・価格を確認して公開'),
  ('tumbler-wrap-60x40','ステンレスタンブラー（刻印範囲 60×40mm）','wrap',60,40,null,false,50,'fiber','cylinder','stainless',false,'下書き：サイズ・価格を確認して公開。回転治具で加工'),
  ('pen-wrap-40x6','金属ボールペン（刻印範囲 40×6mm）','wrap',40,6,null,false,51,'fiber','cylinder','stainless',false,'下書き：サイズ・価格を確認して公開。回転治具で加工')
on conflict (id) do nothing;

-- お問い合わせ（持ち込み・まとめ注文・その他）。サーバーの secret key からのみ読み書き
create table if not exists public.tag_inquiries (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('mochikomi','matome','other')),
  name text not null check (char_length(name) between 1 and 100),
  email text not null check (char_length(email) between 3 and 200),
  phone text check (phone is null or char_length(phone) <= 40),
  quantity integer check (quantity is null or quantity between 1 and 100000),
  item text check (item is null or char_length(item) <= 200),
  message text not null check (char_length(message) between 1 and 4000),
  status text not null default 'new' check (status in ('new','replied','closed')),
  admin_note text,
  created_at timestamptz not null default now()
);
alter table public.tag_inquiries enable row level security;
create index if not exists tag_inquiries_created_idx on public.tag_inquiries (created_at desc);
