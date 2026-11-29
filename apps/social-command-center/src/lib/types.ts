// ドメイン型。supabase/migrations/0001_init.sql のテーブルと 1対1 で対応させる。
// 数値の「未取得」は null（またはレコードが存在しない）で表し、0 とは区別する。

export type Mode = "demo" | "live";

export const PLATFORMS = [
  "instagram",
  "x",
  "threads",
  "facebook",
  "youtube",
  "tiktok",
  "note",
  "line",
] as const;
export type Platform = (typeof PLATFORMS)[number];

export type DataSource = "demo" | "manual" | "csv" | "api";

export type ConnectionStatus = "manual" | "connected" | "expired" | "error";

export interface SocialAccount {
  id: string;
  platform: Platform;
  handle: string; // @なしのアカウント名
  display_name: string;
  category: string; // 例: 教育・先生向け
  color: string; // 識別色（#RRGGBB）
  external_id: string | null; // SNS側のID（API連携時）
  is_hidden: boolean;
  sort_order: number;
  connection_status: ConnectionStatus;
  last_synced_at: string | null; // ISO8601
  last_sync_error: string | null;
  token_expires_at: string | null;
  created_at: string;
  updated_at: string;
}

/** アカウント日次指標のキー */
export const ACCOUNT_METRICS = [
  "followers",
  "reach",
  "views",
  "profile_visits",
  "link_clicks",
] as const;
export type AccountMetricKey = (typeof ACCOUNT_METRICS)[number];

/** 集計期間の種類。snapshot＝その日時点の値（フォロワー数）、day＝その日1日の値 */
export type MetricPeriod = "snapshot" | "day";

export interface AccountDailyMetric {
  id: string;
  account_id: string;
  date: string; // YYYY-MM-DD（Asia/Tokyo）
  metric: AccountMetricKey;
  period: MetricPeriod;
  value: number | null; // null＝未取得
  unit: string;
  source: DataSource;
  fetched_at: string; // 取得日時（ISO）
}

export const POST_FORMATS = ["reel", "carousel", "story", "text", "image", "video"] as const;
export type PostFormat = (typeof POST_FORMATS)[number];

export interface Post {
  id: string;
  account_id: string;
  external_id: string | null;
  posted_at: string; // ISO（JSTのオフセット付き）
  format: PostFormat;
  genre: string;
  title: string;
  url: string | null;
  plan_id: string | null;
  source: DataSource;
  created_at: string;
  updated_at: string;
}

export const POST_METRICS = [
  "views",
  "reach",
  "likes",
  "comments",
  "saves",
  "shares",
  "profile_visits",
  "follows",
] as const;
export type PostMetricKey = (typeof POST_METRICS)[number];

/** 投稿の指標。measured_on ごとに履歴として残す（同じ日の再取込は上書き） */
export interface PostMetric {
  id: string;
  post_id: string;
  metric: PostMetricKey;
  value: number | null;
  measured_on: string; // YYYY-MM-DD 計測日
  source: DataSource;
  fetched_at: string;
}

export const PLAN_STATUSES = [
  "idea",
  "script",
  "material",
  "editing",
  "review",
  "scheduled",
  "published",
] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];

export interface ContentPlan {
  id: string;
  title: string;
  account_id: string | null;
  format: PostFormat;
  genre: string;
  status: PlanStatus;
  due_date: string | null; // 制作期限 YYYY-MM-DD
  scheduled_at: string | null; // 投稿予定日時 ISO
  post_url: string | null;
  post_id: string | null;
  script: string;
  notes: string;
  source_insight_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Campaign {
  id: string;
  name: string;
  code: string; // キャンペーン識別子（一意）
  account_id: string | null;
  post_id: string | null;
  destination_url: string;
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_content: string;
  created_at: string;
}

export const FUNNEL_STAGES = [
  "link_click",
  "material_download",
  "line_signup",
  "member_signup",
  "purchase",
] as const;
export type FunnelStage = (typeof FUNNEL_STAGES)[number];

/** measured＝計測の根拠がある実測値、estimated＝推定値 */
export type Measurement = "measured" | "estimated";

export interface ConversionEvent {
  id: string;
  date: string; // YYYY-MM-DD
  campaign_id: string | null;
  stage: FunnelStage;
  count: number;
  revenue_jpy: number | null; // purchase のときの売上（円）
  measurement: Measurement;
  source: DataSource;
  note: string;
  created_at: string;
}

export interface Target {
  id: string;
  account_id: string | null; // null＝全体
  metric: "followers" | "posts" | "line_signup" | "material_download" | "member_signup" | "revenue_jpy";
  month: string; // YYYY-MM
  value: number;
}

export interface SyncJob {
  id: string;
  account_id: string;
  provider: "instagram_graph";
  status: "queued" | "running" | "succeeded" | "failed";
  started_at: string;
  finished_at: string | null;
  error: string | null;
  items: number;
}

export interface InsightEvidence {
  period: { from: string; to: string };
  post_ids: string[];
  kpis: string[];
  note: string;
}

export interface AiInsight {
  id: string;
  kind: "top_common" | "improve" | "next_theme" | "priority" | "weekly_review" | "data_gap";
  title: string;
  body: string;
  evidence: InsightEvidence;
  status: "proposed" | "approved" | "dismissed";
  plan_id: string | null;
  engine: "rules" | "llm";
  created_at: string;
}

export interface AuditLog {
  id: string;
  at: string;
  actor: string;
  action: string;
  entity: string;
  entity_id: string | null;
  detail: string;
}

export interface Dataset {
  schema_version: 1;
  mode: Mode;
  generated_at: string;
  social_accounts: SocialAccount[];
  account_daily_metrics: AccountDailyMetric[];
  posts: Post[];
  post_metrics: PostMetric[];
  content_plans: ContentPlan[];
  campaigns: Campaign[];
  conversion_events: ConversionEvent[];
  targets: Target[];
  sync_jobs: SyncJob[];
  ai_insights: AiInsight[];
  audit_logs: AuditLog[];
}
