import type { Dataset, Mode, SocialAccount } from "../types";

export function newId(): string {
  return crypto.randomUUID();
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function emptyDataset(mode: Mode): Dataset {
  return {
    schema_version: 1,
    mode,
    generated_at: nowIso(),
    social_accounts: [],
    account_daily_metrics: [],
    posts: [],
    post_metrics: [],
    content_plans: [],
    campaigns: [],
    conversion_events: [],
    targets: [],
    sync_jobs: [],
    ai_insights: [],
    audit_logs: [],
  };
}

export const INITIAL_ACCOUNTS: Pick<SocialAccount, "platform" | "display_name" | "category" | "color" | "handle">[] = [
  { platform: "instagram", display_name: "Instagram 教育・先生向け", category: "教育・先生向け", color: "#3B82F6", handle: "" },
  { platform: "instagram", display_name: "Instagram 起業・独立", category: "起業・独立", color: "#D4A72C", handle: "" },
  {
    platform: "instagram",
    display_name: "Instagram フォロワーシップコーチ",
    category: "フォロワーシップコーチ（運動・脳トレ）",
    color: "#10B981",
    handle: "",
  },
];

export function makeAccount(p: Partial<SocialAccount> & Pick<SocialAccount, "platform" | "display_name">, order: number): SocialAccount {
  const t = nowIso();
  return {
    id: newId(),
    handle: "",
    category: "",
    color: "#64748B",
    external_id: null,
    is_hidden: false,
    sort_order: order,
    connection_status: "manual",
    last_synced_at: null,
    last_sync_error: null,
    token_expires_at: null,
    created_at: t,
    updated_at: t,
    ...p,
  };
}

/** 実データ用の初期状態：初期アカウント3件のみ、数値は空（＝未取得） */
export function initialLiveDataset(): Dataset {
  const ds = emptyDataset("live");
  ds.social_accounts = INITIAL_ACCOUNTS.map((a, i) => makeAccount(a, i));
  return ds;
}
