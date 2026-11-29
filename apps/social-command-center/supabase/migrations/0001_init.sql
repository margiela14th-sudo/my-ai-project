-- 0→1LAB SNS戦略編集室 Ver.1.0 初期スキーマ（PostgreSQL / Supabase）
-- 状態：設定待ち（Supabase プロジェクト未作成）。Ver.1 のアプリはローカル保存で動作し、
--       型（src/lib/types.ts）と一意キー（src/lib/store/upsert.ts）はこのスキーマと一致させている。
-- 方針：
--   * 未取得は NULL または行なし。0 とは区別する。
--   * デモと実データは data_mode 列で分離し、一意制約にも含める（混在させない）。
--   * 再取込で重複しないよう、取込単位ごとに一意制約を置き upsert（ON CONFLICT）で書き込む。
--   * 投稿指標は計測日ごとに履歴を残す。集計値（期間合計）は保存せず、日次値から計算する。
--   * アクセスは管理者のみ（RLS）。サーバーはサービスロールで接続し、ブラウザから直接 DB に触れない。

create extension if not exists pgcrypto;

do $$ begin
  create type data_mode as enum ('demo', 'live');
  create type data_source as enum ('demo', 'manual', 'csv', 'api');
  create type platform as enum ('instagram', 'x', 'threads', 'facebook', 'youtube', 'tiktok', 'note', 'line');
  create type connection_status as enum ('manual', 'connected', 'expired', 'error');
  create type metric_period as enum ('snapshot', 'day');
  create type post_format as enum ('reel', 'carousel', 'story', 'text', 'image', 'video');
  create type plan_status as enum ('idea', 'script', 'material', 'editing', 'review', 'scheduled', 'published');
  create type funnel_stage as enum ('link_click', 'material_download', 'line_signup', 'member_signup', 'purchase');
  create type measurement as enum ('measured', 'estimated');
exception when duplicate_object then null; end $$;

-- 管理者（Supabase Auth のユーザーIDを登録した人だけが操作できる）
create table if not exists admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid());
$$;

create table if not exists social_accounts (
  id uuid primary key default gen_random_uuid(),
  data_mode data_mode not null default 'live',
  platform platform not null,
  handle text not null default '',
  display_name text not null,
  category text not null default '',
  color text not null default '#64748B' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  external_id text,                         -- SNS側のID
  is_hidden boolean not null default false,
  sort_order int not null default 0,
  connection_status connection_status not null default 'manual',
  last_synced_at timestamptz,
  last_sync_error text,
  token_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists social_accounts_handle_uq on social_accounts (data_mode, platform, lower(handle)) where handle <> '';
create unique index if not exists social_accounts_external_uq on social_accounts (data_mode, platform, external_id) where external_id is not null;

-- アクセストークンは別テーブルに暗号化して保存（アプリ側で AES-GCM。平文は保存しない）
create table if not exists account_credentials (
  account_id uuid primary key references social_accounts (id) on delete cascade,
  provider text not null,                   -- instagram_graph など
  token_ciphertext text not null,
  scopes text[] not null default '{}',
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);

-- アカウントの日次指標（縦持ち：1行＝1アカウント×1日×1指標）
create table if not exists account_daily_metrics (
  id uuid primary key default gen_random_uuid(),
  data_mode data_mode not null default 'live',
  account_id uuid not null references social_accounts (id) on delete cascade,
  date date not null,                       -- Asia/Tokyo の暦日
  metric text not null check (metric in ('followers', 'reach', 'views', 'profile_visits', 'link_clicks')),
  period metric_period not null,            -- followers は snapshot、その他は day
  value numeric check (value is null or value >= 0),  -- NULL＝未取得
  unit text not null,
  source data_source not null,
  fetched_at timestamptz not null default now(),
  unique (data_mode, account_id, date, metric, period)
);
create index if not exists adm_account_date on account_daily_metrics (account_id, date);

create table if not exists posts (
  id uuid primary key default gen_random_uuid(),
  data_mode data_mode not null default 'live',
  account_id uuid not null references social_accounts (id) on delete cascade,
  external_id text,
  url text,
  -- 重複判定用：クエリ・#・末尾の / を除く（パスは大文字・小文字を区別するので小文字化しない）
  url_key text generated always as (regexp_replace(regexp_replace(split_part(split_part(coalesce(url, ''), '?', 1), '#', 1), '/+$', ''), '^https?://', '')) stored,
  posted_at timestamptz not null,
  format post_format not null,
  genre text not null default '',
  title text not null default '',
  plan_id uuid,
  source data_source not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (external_id is not null or url is not null or source = 'manual')
);
create unique index if not exists posts_external_uq on posts (data_mode, account_id, external_id) where external_id is not null;
create unique index if not exists posts_url_uq on posts (data_mode, account_id, url_key) where external_id is null and url is not null;
create index if not exists posts_account_posted on posts (account_id, posted_at);

-- 投稿の指標（計測日ごとの履歴。同じ計測日の再取込は上書き）
create table if not exists post_metrics (
  id uuid primary key default gen_random_uuid(),
  data_mode data_mode not null default 'live',
  post_id uuid not null references posts (id) on delete cascade,
  metric text not null check (metric in ('views', 'reach', 'likes', 'comments', 'saves', 'shares', 'profile_visits', 'follows')),
  value numeric check (value is null or value >= 0),
  measured_on date not null,
  source data_source not null,
  fetched_at timestamptz not null default now(),
  unique (data_mode, post_id, metric, measured_on)
);

create table if not exists ai_insights (
  id uuid primary key default gen_random_uuid(),
  data_mode data_mode not null default 'live',
  kind text not null check (kind in ('top_common', 'improve', 'next_theme', 'priority', 'weekly_review', 'data_gap')),
  title text not null,
  body text not null,
  evidence jsonb not null check (evidence ? 'period' and evidence ? 'kpis'),  -- 根拠は必須
  status text not null default 'proposed' check (status in ('proposed', 'approved', 'dismissed')),
  plan_id uuid,
  engine text not null check (engine in ('rules', 'llm')),
  model text,
  cost_jpy numeric,
  created_at timestamptz not null default now()
);

create table if not exists content_plans (
  id uuid primary key default gen_random_uuid(),
  data_mode data_mode not null default 'live',
  title text not null,
  account_id uuid references social_accounts (id) on delete set null,
  format post_format not null,
  genre text not null default '',
  status plan_status not null default 'idea',
  due_date date,
  scheduled_at timestamptz,
  post_url text,
  post_id uuid references posts (id) on delete set null,
  script text not null default '',
  notes text not null default '',
  source_insight_id uuid references ai_insights (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'published' or post_url is not null)
);
alter table posts drop constraint if exists posts_plan_fk;
alter table posts add constraint posts_plan_fk foreign key (plan_id) references content_plans (id) on delete set null;
alter table ai_insights drop constraint if exists ai_insights_plan_fk;
alter table ai_insights add constraint ai_insights_plan_fk foreign key (plan_id) references content_plans (id) on delete set null;

create table if not exists campaigns (
  id uuid primary key default gen_random_uuid(),
  data_mode data_mode not null default 'live',
  name text not null,
  code text not null check (code ~ '^[A-Za-z0-9][A-Za-z0-9_-]{1,40}$'),
  account_id uuid references social_accounts (id) on delete set null,
  post_id uuid references posts (id) on delete set null,
  destination_url text not null,
  utm_source text not null default '',
  utm_medium text not null default '',
  utm_campaign text not null default '',
  utm_content text not null default '',
  created_at timestamptz not null default now()
);
create unique index if not exists campaigns_code_uq on campaigns (data_mode, lower(code));

-- 集客・収益（日別・段階別の件数。個人は追跡しない）
create table if not exists conversion_events (
  id uuid primary key default gen_random_uuid(),
  data_mode data_mode not null default 'live',
  date date not null,
  campaign_id uuid references campaigns (id) on delete cascade,
  stage funnel_stage not null,
  count int not null check (count >= 0),
  revenue_jpy numeric check (revenue_jpy is null or revenue_jpy >= 0),
  measurement measurement not null,         -- 実測と推定は別の行。合算しない
  source data_source not null,
  note text not null default '',
  created_at timestamptz not null default now()
);
create unique index if not exists conversion_events_uq on conversion_events (data_mode, date, coalesce(campaign_id, '00000000-0000-0000-0000-000000000000'::uuid), stage, measurement, source);

create table if not exists targets (
  id uuid primary key default gen_random_uuid(),
  data_mode data_mode not null default 'live',
  account_id uuid references social_accounts (id) on delete cascade,
  metric text not null check (metric in ('followers', 'posts', 'line_signup', 'material_download', 'member_signup', 'revenue_jpy')),
  month char(7) not null check (month ~ '^\d{4}-\d{2}$'),
  value numeric not null check (value >= 0)
);
create unique index if not exists targets_uq on targets (data_mode, coalesce(account_id, '00000000-0000-0000-0000-000000000000'::uuid), metric, month);

create table if not exists sync_jobs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references social_accounts (id) on delete cascade,
  provider text not null,
  status text not null check (status in ('queued', 'running', 'succeeded', 'failed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  error text,
  items int not null default 0
);

create table if not exists audit_logs (
  id bigint generated always as identity primary key,
  data_mode data_mode not null default 'live',
  at timestamptz not null default now(),
  actor text not null,
  action text not null,
  entity text not null,
  entity_id text,
  detail text not null default ''
);

-- AI の利用回数・費用の上限管理
create table if not exists ai_usage (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  model text not null,
  input_tokens int not null,
  output_tokens int not null,
  cost_jpy numeric not null
);

-- ===== 行レベルセキュリティ：管理者だけが読み書きできる =====
do $$
declare t text;
begin
  foreach t in array array['admins','social_accounts','account_credentials','account_daily_metrics','posts','post_metrics','ai_insights','content_plans','campaigns','conversion_events','targets','sync_jobs','audit_logs','ai_usage']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists admin_all on %I', t);
    if t = 'account_credentials' then
      -- トークンはサーバー（サービスロール）からのみ。管理者のブラウザからも読めない
      execute format('create policy admin_all on %I for all using (false) with check (false)', t);
    else
      execute format('create policy admin_all on %I for all using (is_admin()) with check (is_admin())', t);
    end if;
  end loop;
end $$;

-- 監査ログは追記のみ
revoke update, delete on audit_logs from anon, authenticated;
