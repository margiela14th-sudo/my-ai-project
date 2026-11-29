// 指標の定義・分母・測定期間・単位。画面の「定義」表示とレポートはすべてここを参照する。
import type {
  AccountMetricKey,
  FunnelStage,
  MetricPeriod,
  PlanStatus,
  Platform,
  PostFormat,
  PostMetricKey,
} from "./types";

export interface MetricDef {
  label: string;
  unit: string;
  period: MetricPeriod | "post" | "calc";
  definition: string;
  denominator?: string;
  caution?: string;
}

export const ACCOUNT_METRIC_DEFS: Record<AccountMetricKey, MetricDef> = {
  followers: {
    label: "フォロワー数",
    unit: "人",
    period: "snapshot",
    definition: "その日の終わり時点のフォロワー数（スナップショット）。日をまたいで合計しない。",
  },
  reach: {
    label: "リーチ",
    unit: "アカウント",
    period: "day",
    definition: "その日にコンテンツを見たユニークアカウント数（媒体の定義による）。",
    caution:
      "日ごとのリーチを足した値は期間のユニーク人数ではない。媒体ごとに定義が異なるため、媒体をまたいで合算しない。",
  },
  views: {
    label: "閲覧・再生",
    unit: "回",
    period: "day",
    definition: "その日の閲覧数・再生数（同じ人の複数回を含む）。",
    caution: "Instagramの「ビュー」、YouTubeの「視聴回数」などは数え方が異なる。媒体ごとに比較する。",
  },
  profile_visits: {
    label: "プロフィールアクセス",
    unit: "回",
    period: "day",
    definition: "その日のプロフィール表示回数。",
  },
  link_clicks: {
    label: "リンククリック",
    unit: "回",
    period: "day",
    definition: "その日のプロフィールリンク等のタップ数（媒体の集計値）。",
    caution: "UTM付きリンクの計測（集客ページ側）とは数え方が異なる場合がある。",
  },
};

export const POST_METRIC_DEFS: Record<PostMetricKey, MetricDef> = {
  views: { label: "再生・閲覧", unit: "回", period: "post", definition: "投稿の閲覧・再生回数（計測日時点の累計）。" },
  reach: { label: "リーチ", unit: "アカウント", period: "post", definition: "投稿を見たユニークアカウント数（計測日時点の累計）。" },
  likes: { label: "いいね", unit: "件", period: "post", definition: "計測日時点の累計。" },
  comments: { label: "コメント", unit: "件", period: "post", definition: "計測日時点の累計。" },
  saves: { label: "保存", unit: "件", period: "post", definition: "計測日時点の累計。" },
  shares: { label: "シェア", unit: "件", period: "post", definition: "計測日時点の累計。" },
  profile_visits: { label: "プロフィール遷移", unit: "回", period: "post", definition: "この投稿からのプロフィール表示（取得できる媒体のみ）。" },
  follows: { label: "フォロー", unit: "人", period: "post", definition: "この投稿経由のフォロー（取得できる媒体のみ）。" },
};

export const CALC_DEFS = {
  save_rate: {
    label: "保存率",
    unit: "%",
    period: "calc",
    definition: "保存 ÷ リーチ × 100",
    denominator: "その投稿のリーチ（計測日時点の累計）",
    caution: "リーチが未取得または0のときは算出しない。",
  },
  engagement_rate: {
    label: "エンゲージメント率",
    unit: "%",
    period: "calc",
    definition: "（いいね＋コメント＋保存＋シェア）÷ リーチ × 100",
    denominator: "その投稿のリーチ（計測日時点の累計）",
    caution: "4項目のうち1つでも未取得なら算出しない（過小評価を防ぐ）。",
  },
  follower_growth: {
    label: "フォロワー増減",
    unit: "人",
    period: "calc",
    definition: "期間の最終日のフォロワー数 − 期間開始前日のフォロワー数",
    denominator: "—",
    caution: "どちらかの日が未取得なら算出しない。",
  },
  follower_growth_rate: {
    label: "フォロワー増加率",
    unit: "%",
    period: "calc",
    definition: "フォロワー増減 ÷ 期間開始前日のフォロワー数 × 100",
    denominator: "期間開始前日のフォロワー数",
  },
  post_frequency: {
    label: "投稿頻度",
    unit: "本/週",
    period: "calc",
    definition: "期間内の投稿数 ÷（期間の日数 ÷ 7）",
    denominator: "期間の週数（日数÷7）",
    caution: "ストーリーズを含むかは画面の表示に従う（既定は含む）。",
  },
} satisfies Record<string, MetricDef>;

export const PLATFORM_LABELS: Record<Platform, string> = {
  instagram: "Instagram",
  x: "X",
  threads: "Threads",
  facebook: "Facebook",
  youtube: "YouTube",
  tiktok: "TikTok",
  note: "note",
  line: "公式LINE",
};

export const FORMAT_LABELS: Record<PostFormat, string> = {
  reel: "リール",
  carousel: "カルーセル",
  story: "ストーリーズ",
  text: "テキスト",
  image: "画像",
  video: "動画",
};

export const STATUS_LABELS: Record<PlanStatus, string> = {
  idea: "企画中",
  script: "台本作成",
  material: "素材制作",
  editing: "編集",
  review: "確認待ち",
  scheduled: "投稿予定",
  published: "公開済み",
};

export const STAGE_LABELS: Record<FunnelStage, string> = {
  link_click: "リンククリック",
  material_download: "無料教材DL",
  line_signup: "LINE登録",
  member_signup: "会員登録（オンライン副担任）",
  purchase: "購入・売上",
};

export const UNOBTAINED = "未取得";
