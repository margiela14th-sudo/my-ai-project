// 集客・収益の集計。実測（measured）と推定（estimated）は混ぜずに別々に集計する。
import { pct, type Num } from "./metrics";
import { FUNNEL_STAGES, type Campaign, type ConversionEvent, type FunnelStage } from "./types";

export interface StageTotals {
  measured: Num; // 実測の合計（記録が無ければ null＝未取得）
  estimated: Num;
}

export interface FunnelSummary {
  campaign: Campaign | null; // null＝全キャンペーン合計
  stages: Record<FunnelStage, StageTotals>;
  revenueMeasured: Num;
  revenueEstimated: Num;
  /** 前の段階からの移行率（両段階とも実測があるときだけ） */
  stepRates: Record<FunnelStage, Num>;
}

export function summarizeFunnel(events: ConversionEvent[], campaign: Campaign | null, from: string, to: string): FunnelSummary {
  const evs = events.filter((e) => e.date >= from && e.date <= to && (!campaign || e.campaign_id === campaign.id));
  const stages = Object.fromEntries(FUNNEL_STAGES.map((s) => [s, { measured: null, estimated: null }])) as Record<FunnelStage, StageTotals>;
  let revM: Num = null;
  let revE: Num = null;
  for (const e of evs) {
    const t = stages[e.stage];
    t[e.measurement] = (t[e.measurement] ?? 0) + e.count;
    if (e.revenue_jpy !== null) {
      if (e.measurement === "measured") revM = (revM ?? 0) + e.revenue_jpy;
      else revE = (revE ?? 0) + e.revenue_jpy;
    }
  }
  const stepRates = Object.fromEntries(FUNNEL_STAGES.map((s) => [s, null])) as Record<FunnelStage, Num>;
  FUNNEL_STAGES.forEach((s, i) => {
    if (i === 0) return;
    stepRates[s] = pct(stages[s].measured, stages[FUNNEL_STAGES[i - 1]].measured);
  });
  return { campaign, stages, revenueMeasured: revM, revenueEstimated: revE, stepRates };
}

/** UTM付きURLを作る。既存のクエリは残す */
export function buildUtmUrl(c: Pick<Campaign, "destination_url" | "utm_source" | "utm_medium" | "utm_campaign" | "utm_content" | "code">): string | null {
  try {
    const u = new URL(c.destination_url);
    const set = (k: string, v: string) => v && u.searchParams.set(k, v);
    set("utm_source", c.utm_source);
    set("utm_medium", c.utm_medium);
    set("utm_campaign", c.utm_campaign || c.code);
    set("utm_content", c.utm_content);
    return u.toString();
  } catch {
    return null;
  }
}
