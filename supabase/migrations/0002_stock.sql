-- 資材在庫と注文の連動（完成品在庫は持たない。商品＝名入れ前の品＋付属資材の組み合わせ）
-- 適用済み（migration: tag_stock）

-- 資材：名入れ前の本体（ペン・タグ）、箱・袋などの付属資材、消耗品
create table public.tag_materials (
  id text primary key,
  name text not null,
  kind text not null default 'blank' check (kind in ('blank', 'packaging', 'consumable')),
  unit text not null default '個',
  on_hand integer not null default 0,            -- 実在庫
  reserved integer not null default 0 check (reserved >= 0), -- 注文で引き当て済み（まだ棚にある）
  reorder_point integer not null default 0,      -- 売れる数がこれを下回ったら発注
  reorder_qty integer not null default 0,
  unit_cost_jpy integer,
  supplier text,
  lead_days integer,
  active boolean not null default true,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 商品の部材構成（1個つくるのに何をいくつ使うか）。構成が未登録の商品は在庫管理の対象外（無制限）
create table public.tag_product_components (
  product_id text not null references public.tag_products(id) on delete cascade,
  material_id text not null references public.tag_materials(id),
  qty integer not null check (qty > 0),
  primary key (product_id, material_id)
);

-- 在庫の動きの履歴（すべての増減をここに残す）
create table public.tag_stock_moves (
  id bigint generated always as identity primary key,
  material_id text not null references public.tag_materials(id),
  kind text not null check (kind in ('receive', 'reserve', 'release', 'consume', 'scrap', 'adjust')),
  qty integer not null,          -- 実在庫の増減（reserve/release は 0）
  reserved_delta integer not null default 0,
  order_id uuid references public.tag_orders(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);
create index on public.tag_stock_moves (material_id, created_at desc);
create index on public.tag_stock_moves (order_id);

alter table public.tag_orders
  add column quantity integer not null default 1 check (quantity between 1 and 1000),
  add column stock_state text not null default 'none' check (stock_state in ('none', 'reserved', 'consumed', 'released'));

alter table public.tag_products
  add column laser text not null default 'fiber' check (laser in ('fiber', 'diode')),
  add column same_day boolean not null default false,  -- 即日発送の対象にできる商品
  add column description text;

alter table public.tag_materials enable row level security;
alter table public.tag_product_components enable row level security;
alter table public.tag_stock_moves enable row level security;

-- 商品ごとの「今売れる数」。構成未登録なら null（無制限）
create view public.tag_product_stock with (security_invoker = true) as
select p.id as product_id,
       min(floor((m.on_hand - m.reserved)::numeric / c.qty))::integer as available
from public.tag_products p
left join public.tag_product_components c on c.product_id = p.id
left join public.tag_materials m on m.id = c.material_id
group by p.id;

-- 注文の部材を引き当てる。足りなければ例外 out_of_stock:<資材ID>（何もしない）
create or replace function public.tag_reserve_order(p_order uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare o record; c record;
begin
  select * into o from tag_orders where id = p_order for update;
  if not found then raise exception 'order_not_found'; end if;
  if o.stock_state in ('reserved', 'consumed') then return; end if; -- 二重に呼ばれても1回だけ（期限切れ後の再与信では引き当て直す）
  -- 資材は ID 順にロック（同時注文でのデッドロック防止）
  for c in
    select pc.material_id, pc.qty * o.quantity as need
    from tag_product_components pc
    join tag_materials m on m.id = pc.material_id
    where pc.product_id = o.product_id
    order by pc.material_id
    for update of m
  loop
    if (select on_hand - reserved from tag_materials where id = c.material_id) < c.need then
      raise exception 'out_of_stock:%', c.material_id;
    end if;
    update tag_materials set reserved = reserved + c.need, updated_at = now() where id = c.material_id;
    insert into tag_stock_moves (material_id, kind, qty, reserved_delta, order_id) values (c.material_id, 'reserve', 0, c.need, p_order);
  end loop;
  update tag_orders set stock_state = 'reserved' where id = p_order;
end $$;

-- 引き当てを戻す（キャンセル・期限切れ・却下）
create or replace function public.tag_release_order(p_order uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare o record; c record;
begin
  select * into o from tag_orders where id = p_order for update;
  if not found or o.stock_state <> 'reserved' then return; end if;
  for c in
    select material_id, sum(reserved_delta)::integer as need from tag_stock_moves
    where order_id = p_order group by material_id having sum(reserved_delta) > 0 order by material_id
  loop
    update tag_materials set reserved = greatest(reserved - c.need, 0), updated_at = now() where id = c.material_id;
    insert into tag_stock_moves (material_id, kind, qty, reserved_delta, order_id) values (c.material_id, 'release', 0, -c.need, p_order);
  end loop;
  update tag_orders set stock_state = 'released' where id = p_order;
end $$;

-- 製作に入ったら実在庫から引く（引き当てた分を消費）
create or replace function public.tag_consume_order(p_order uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare o record; c record;
begin
  select * into o from tag_orders where id = p_order for update;
  if not found or o.stock_state = 'consumed' then return; end if;
  if o.stock_state = 'reserved' then
    for c in
      select material_id, sum(reserved_delta)::integer as need from tag_stock_moves
      where order_id = p_order group by material_id having sum(reserved_delta) > 0 order by material_id
    loop
      update tag_materials set on_hand = on_hand - c.need, reserved = greatest(reserved - c.need, 0), updated_at = now() where id = c.material_id;
      insert into tag_stock_moves (material_id, kind, qty, reserved_delta, order_id) values (c.material_id, 'consume', -c.need, -c.need, p_order);
    end loop;
  end if;
  update tag_orders set stock_state = 'consumed' where id = p_order;
end $$;

-- 入庫・廃棄（彫り損じなど）・棚卸の調整
create or replace function public.tag_stock_move(p_material text, p_kind text, p_qty integer, p_order uuid default null, p_note text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare delta integer;
begin
  if p_kind = 'receive' then delta := abs(p_qty);
  elsif p_kind = 'scrap' then delta := -abs(p_qty);
  elsif p_kind = 'adjust' then -- p_qty は数え直した実数
    select p_qty - on_hand into delta from tag_materials where id = p_material for update;
  else raise exception 'bad_kind'; end if;
  if delta is null then raise exception 'material_not_found'; end if;
  update tag_materials set on_hand = on_hand + delta, updated_at = now() where id = p_material;
  insert into tag_stock_moves (material_id, kind, qty, order_id, note) values (p_material, p_kind, delta, p_order, p_note);
end $$;

-- サーバー（secret key）からのみ呼べるようにする
revoke all on function public.tag_reserve_order(uuid), public.tag_release_order(uuid), public.tag_consume_order(uuid),
  public.tag_stock_move(text, text, integer, uuid, text) from public, anon, authenticated;
grant execute on function public.tag_reserve_order(uuid), public.tag_release_order(uuid), public.tag_consume_order(uuid),
  public.tag_stock_move(text, text, integer, uuid, text) to service_role;
revoke all on public.tag_product_stock from anon, authenticated;
