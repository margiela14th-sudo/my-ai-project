// デモデータ生成。架空の数値であり実績ではない。すべて source="demo"、保存先も demo.json に分離する。
// 乱数は固定シードなので、同じ基準日なら同じデータになる。
import { addDays, dateRange } from "../dates";
import { INITIAL_ACCOUNTS, emptyDataset, makeAccount, newId } from "../store/initial";
import type {
  AccountDailyMetric,
  Campaign,
  ContentPlan,
  ConversionEvent,
  Dataset,
  FunnelStage,
  Post,
  PostFormat,
  PostMetric,
  PlanStatus,
} from "../types";

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GENRES: Record<number, string[]> = {
  0: ["授業づくり", "学級経営", "時短術", "生成AI活用", "保護者対応"],
  1: ["起業準備", "副業", "発信術", "マインド", "集客"],
  2: ["脳トレ", "運動習慣", "親子運動", "姿勢", "睡眠"],
};

const TITLES: Record<number, string[]> = {
  0: ["板書が変わる3つのコツ", "AIで小テストを作る手順", "月曜の朝の学級会", "提出物チェックの時短", "関数のつまずき対策"],
  1: ["会社員のうちに準備すること", "最初の10人の集め方", "プロフィールの直し方", "週5時間で始める副業", "失敗した話"],
  2: ["1分でできる脳トレ", "朝のストレッチ", "親子でできるバランス運動", "座りっぱなし対策", "寝る前の3分"],
};

export function generateDemoDataset(endDate: string, seed = 20261129): Dataset {
  const rnd = mulberry32(seed);
  const r = (a: number, b: number) => a + rnd() * (b - a);
  const ds = emptyDataset("demo");
  const fetched = new Date().toISOString();

  ds.social_accounts = INITIAL_ACCOUNTS.map((a, i) =>
    makeAccount({ ...a, display_name: `${a.display_name}（DEMO）`, handle: `demo_account_${i + 1}` }, i),
  );
  // 4つ目：非表示・未連携の例（X）
  ds.social_accounts.push(
    makeAccount({ platform: "x", display_name: "X 教育・先生向け（DEMO・非表示）", category: "教育・先生向け", color: "#94A3B8", handle: "demo_x", is_hidden: true }, 3),
  );

  const days = dateRange(addDays(endDate, -89), endDate);
  const base = [1850, 920, 540];
  const metrics: AccountDailyMetric[] = [];
  const push = (account_id: string, date: string, metric: AccountDailyMetric["metric"], value: number | null, unit: string) =>
    metrics.push({
      id: newId(),
      account_id,
      date,
      metric,
      period: metric === "followers" ? "snapshot" : "day",
      value,
      unit,
      source: "demo",
      fetched_at: fetched,
    });

  ds.social_accounts.slice(0, 3).forEach((acc, ai) => {
    let f = base[ai];
    days.forEach((date, di) => {
      f += Math.round(r(-2, 9) * (1 + ai * 0.2) + (di > 60 ? 2 : 0));
      push(acc.id, date, "followers", f, "人");
      const reach = Math.round(f * r(0.25, 0.9));
      push(acc.id, date, "reach", reach, "アカウント");
      push(acc.id, date, "views", Math.round(reach * r(1.4, 2.6)), "回");
      // 一部の日は未取得（欠損の表示確認用）
      if (rnd() > 0.06) push(acc.id, date, "profile_visits", Math.round(reach * r(0.02, 0.07)), "回");
      // 3つ目のアカウントはリンククリックを記録していない＝未取得
      if (ai < 2) push(acc.id, date, "link_clicks", Math.round(reach * r(0.003, 0.012)), "回");
    });
  });
  ds.account_daily_metrics = metrics;

  // 投稿
  const formats: PostFormat[] = ["reel", "reel", "carousel", "carousel", "story", "image"];
  const posts: Post[] = [];
  const postMetrics: PostMetric[] = [];
  ds.social_accounts.slice(0, 3).forEach((acc, ai) => {
    days.forEach((date, di) => {
      if (rnd() > 0.38) return;
      const format = formats[Math.floor(rnd() * formats.length)];
      const genre = GENRES[ai][Math.floor(rnd() * GENRES[ai].length)];
      const hour = 6 + Math.floor(rnd() * 15);
      const id = newId();
      posts.push({
        id,
        account_id: acc.id,
        external_id: `demo_${ai}_${di}`,
        posted_at: `${date}T${String(hour).padStart(2, "0")}:00:00+09:00`,
        format,
        genre,
        title: `${TITLES[ai][Math.floor(rnd() * 5)]}`,
        url: `https://www.instagram.com/p/DEMO${ai}${di}/`,
        plan_id: null,
        source: "demo",
        created_at: fetched,
        updated_at: fetched,
      });
      const age = days.length - 1 - di;
      const measured_on = addDays(date, Math.min(7, age));
      const boost = (format === "reel" ? 2.2 : format === "carousel" ? 1.3 : 0.6) * (genre === GENRES[ai][0] ? 1.5 : 1);
      const reach = Math.round(base[ai] * r(0.3, 1.4) * boost);
      const vals: Partial<Record<PostMetric["metric"], number | null>> = {
        reach,
        views: Math.round(reach * r(1.2, 2.2)),
        likes: Math.round(reach * r(0.02, 0.08)),
        comments: Math.round(reach * r(0.001, 0.008)),
        saves: format === "story" ? null : Math.round(reach * r(0.005, 0.05) * (format === "carousel" ? 1.8 : 1)),
        shares: Math.round(reach * r(0.001, 0.015)),
        profile_visits: rnd() > 0.2 ? Math.round(reach * r(0.01, 0.04)) : null,
        follows: rnd() > 0.5 ? Math.round(reach * r(0.0, 0.006)) : null,
      };
      for (const [metric, value] of Object.entries(vals)) {
        if (value === null || value === undefined) continue; // 未取得はレコードを作らない
        postMetrics.push({ id: newId(), post_id: id, metric: metric as PostMetric["metric"], value, measured_on, source: "demo", fetched_at: fetched });
      }
    });
  });
  ds.posts = posts;
  ds.post_metrics = postMetrics;

  // 企画
  const statuses: PlanStatus[] = ["idea", "idea", "script", "material", "editing", "review", "scheduled", "scheduled", "published"];
  const plans: ContentPlan[] = [];
  for (let i = 0; i < 14; i++) {
    const ai = i % 3;
    const status = statuses[i % statuses.length];
    const due = addDays(endDate, Math.round(r(-2, 14)));
    plans.push({
      id: newId(),
      title: `【DEMO】${TITLES[ai][i % 5]} ${i + 1}`,
      account_id: ds.social_accounts[ai].id,
      format: formats[i % 4],
      genre: GENRES[ai][i % 5],
      status,
      due_date: due,
      scheduled_at: status === "scheduled" || status === "published" ? `${addDays(due, 1)}T07:00:00+09:00` : null,
      post_url: status === "published" ? `https://www.instagram.com/p/DEMOPLAN${i}/` : null,
      post_id: null,
      script: "",
      notes: "デモ用の企画です。",
      source_insight_id: null,
      created_at: fetched,
      updated_at: fetched,
    });
  }
  ds.content_plans = plans;

  // キャンペーンとコンバージョン
  const camps: Campaign[] = [
    { name: "無料教材「関数のつまずき診断」", code: "demo-kansu", ai: 0 },
    { name: "起業準備チェックリスト", code: "demo-kigyo", ai: 1 },
    { name: "親子脳トレ7日間", code: "demo-notore", ai: 2 },
  ].map((c) => ({
    id: newId(),
    name: `【DEMO】${c.name}`,
    code: c.code,
    account_id: ds.social_accounts[c.ai].id,
    post_id: null,
    destination_url: "https://example.com/lp",
    utm_source: "instagram",
    utm_medium: "social",
    utm_campaign: c.code,
    utm_content: "profile_link",
    created_at: fetched,
  }));
  ds.campaigns = camps;

  const conv: ConversionEvent[] = [];
  const add = (date: string, campaign_id: string, stage: FunnelStage, count: number, measurement: "measured" | "estimated", revenue: number | null = null) =>
    conv.push({ id: newId(), date, campaign_id, stage, count, revenue_jpy: revenue, measurement, source: "demo", note: "", created_at: fetched });
  for (const date of days.slice(-60)) {
    camps.forEach((c, ci) => {
      const clicks = Math.round(r(3, 25) / (ci + 1));
      add(date, c.id, "link_click", clicks, "measured");
      const dl = Math.round(clicks * r(0.2, 0.5));
      add(date, c.id, "material_download", dl, "measured");
      add(date, c.id, "line_signup", Math.round(dl * r(0.3, 0.7)), ci === 2 ? "estimated" : "measured");
      if (rnd() > 0.85) {
        const n = 1;
        add(date, c.id, "member_signup", n, "measured");
        add(date, c.id, "purchase", n, "measured", 2980 * n);
      }
    });
  }
  ds.conversion_events = conv;

  const month = endDate.slice(0, 7);
  ds.targets = ds.social_accounts.slice(0, 3).map((a, i) => ({
    id: newId(),
    account_id: a.id,
    metric: "followers" as const,
    month,
    value: [2400, 1300, 800][i],
  }));
  ds.generated_at = fetched;
  return ds;
}
