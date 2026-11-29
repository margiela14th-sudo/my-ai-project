"use server";
// Server Actions。すべて requireAdmin() で認証を確認し、zod で入力を検証してから保存する。
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { generateInsights } from "@/lib/ai/rules";
import { localInputToIso, normalizeYmd, todayJst } from "@/lib/dates";
import { MODE_COOKIE, getMode, requireAdmin } from "@/lib/server";
import { makeAccount, newId, nowIso } from "@/lib/store/initial";
import { mutate, resetDemo } from "@/lib/store/local";
import { uniqueKeys, upsertBy } from "@/lib/store/upsert";
import {
  ACCOUNT_METRICS,
  FUNNEL_STAGES,
  PLAN_STATUSES,
  PLATFORMS,
  POST_FORMATS,
  POST_METRICS,
  type AccountDailyMetric,
  type ContentPlan,
  type PostMetric,
} from "@/lib/types";

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

const str = (max = 200) => z.string().trim().max(max);
const optNum = z
  .string()
  .trim()
  .transform((s, ctx) => {
    if (s === "") return null; // 空欄＝未取得
    const n = Number(s.replace(/,/g, ""));
    if (!Number.isFinite(n) || n < 0) {
      ctx.addIssue({ code: "custom", message: `「${s}」は0以上の数値で入力してください` });
      return z.NEVER;
    }
    return n;
  });
const ymd = z.string().refine((s) => normalizeYmd(s) !== null, "日付が不正です").transform((s) => normalizeYmd(s)!);

function fail(e: unknown): ActionResult {
  if (e instanceof z.ZodError) return { ok: false, error: e.issues.map((i) => i.message).join(" / ") };
  if (e instanceof Error && e.message === "NEXT_REDIRECT") throw e;
  if (e && typeof e === "object" && "digest" in e) throw e; // redirect() を握りつぶさない
  return { ok: false, error: e instanceof Error ? e.message : "保存に失敗しました" };
}

function fd(form: FormData): Record<string, string> {
  const o: Record<string, string> = {};
  form.forEach((v, k) => {
    if (typeof v === "string") o[k] = v;
  });
  return o;
}

// ---------- モード ----------

export async function setModeAction(mode: "demo" | "live"): Promise<void> {
  await requireAdmin();
  const c = await cookies();
  c.set(MODE_COOKIE, mode === "demo" ? "demo" : "live", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  revalidatePath("/", "layout");
}

export async function resetDemoAction(): Promise<ActionResult> {
  await requireAdmin();
  await resetDemo();
  revalidatePath("/", "layout");
  return { ok: true, message: "デモデータを作り直しました（実データは変更していません）" };
}

// ---------- アカウント ----------

const accountSchema = z.object({
  id: z.string().optional(),
  platform: z.enum(PLATFORMS),
  display_name: str(80).min(1, "表示名は必須です"),
  handle: str(80).transform((s) => s.replace(/^@/, "")),
  category: str(80),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "色は #RRGGBB で指定してください"),
});

export async function saveAccountAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  try {
    await requireAdmin();
    const d = accountSchema.parse(fd(form));
    const mode = await getMode();
    await mutate(mode, { action: d.id ? "update" : "create", entity: "social_accounts", entity_id: d.id ?? null, detail: d.display_name }, (ds) => {
      if (d.handle && ds.social_accounts.some((a) => a.id !== d.id && a.platform === d.platform && a.handle.toLowerCase() === d.handle.toLowerCase())) {
        throw new Error("同じ媒体・アカウント名がすでに登録されています");
      }
      if (d.id) {
        const a = ds.social_accounts.find((x) => x.id === d.id);
        if (!a) throw new Error("アカウントが見つかりません");
        Object.assign(a, { platform: d.platform, display_name: d.display_name, handle: d.handle, category: d.category, color: d.color, updated_at: nowIso() });
      } else {
        ds.social_accounts.push(makeAccount({ platform: d.platform, display_name: d.display_name, handle: d.handle, category: d.category, color: d.color }, ds.social_accounts.length));
      }
    });
    revalidatePath("/", "layout");
    return { ok: true, message: "保存しました" };
  } catch (e) {
    return fail(e);
  }
}

export async function toggleAccountHiddenAction(id: string): Promise<ActionResult> {
  try {
    await requireAdmin();
    await mutate(await getMode(), { action: "toggle_hidden", entity: "social_accounts", entity_id: id, detail: "" }, (ds) => {
      const a = ds.social_accounts.find((x) => x.id === id);
      if (!a) throw new Error("アカウントが見つかりません");
      a.is_hidden = !a.is_hidden;
      a.updated_at = nowIso();
    });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function moveAccountAction(id: string, dir: -1 | 1): Promise<ActionResult> {
  try {
    await requireAdmin();
    await mutate(await getMode(), { action: "reorder", entity: "social_accounts", entity_id: id, detail: String(dir) }, (ds) => {
      const list = [...ds.social_accounts].sort((a, b) => a.sort_order - b.sort_order);
      const i = list.findIndex((a) => a.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
      list.forEach((a, k) => (a.sort_order = k));
    });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ---------- 日次KPIの手入力 ----------

export async function saveDailyMetricsAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  try {
    await requireAdmin();
    const raw = fd(form);
    const date = ymd.parse(raw.date);
    if (date > todayJst()) throw new Error("未来の日付には入力できません");
    const accountId = z.string().min(1).parse(raw.account_id);
    const values = Object.fromEntries(ACCOUNT_METRICS.map((m) => [m, optNum.parse(raw[m] ?? "")]));
    const mode = await getMode();
    const res = await mutate(mode, { action: "upsert", entity: "account_daily_metrics", entity_id: accountId, detail: date }, (ds) => {
      if (!ds.social_accounts.some((a) => a.id === accountId)) throw new Error("アカウントが見つかりません");
      const rows: AccountDailyMetric[] = ACCOUNT_METRICS.filter((m) => values[m] !== null).map((m) => ({
        id: newId(),
        account_id: accountId,
        date,
        metric: m,
        period: m === "followers" ? "snapshot" : "day",
        value: values[m],
        unit: m === "followers" ? "人" : m === "reach" ? "アカウント" : "回",
        source: "manual",
        fetched_at: nowIso(),
      }));
      return upsertBy(ds.account_daily_metrics, rows, uniqueKeys.account_daily_metrics, (a, b) => a.value === b.value);
    });
    revalidatePath("/", "layout");
    const blank = ACCOUNT_METRICS.filter((m) => values[m] === null).length;
    return { ok: true, message: `新規${res.inserted}・更新${res.updated}・変更なし${res.unchanged}${blank ? `（空欄${blank}項目は未取得のまま）` : ""}` };
  } catch (e) {
    return fail(e);
  }
}

// ---------- 投稿 ----------

export async function savePostAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  try {
    await requireAdmin();
    const raw = fd(form);
    const d = z
      .object({
        id: z.string().optional(),
        account_id: z.string().min(1, "アカウントを選んでください"),
        posted_at: z.string().min(1, "投稿日時は必須です"),
        format: z.enum(POST_FORMATS),
        genre: str(40),
        title: str(120),
        url: z.union([z.literal(""), z.string().url("URLが不正です").max(500)]),
        measured_on: z.string(),
      })
      .parse(raw);
    const postedAt = localInputToIso(d.posted_at);
    if (!postedAt) throw new Error("投稿日時が不正です");
    const measured_on = d.measured_on ? ymd.parse(d.measured_on) : todayJst();
    const values = Object.fromEntries(POST_METRICS.map((m) => [m, optNum.parse(raw[m] ?? "")]));
    const mode = await getMode();
    await mutate(mode, { action: d.id ? "update" : "create", entity: "posts", entity_id: d.id ?? null, detail: d.title }, (ds) => {
      const url = d.url || null;
      let post = d.id ? ds.posts.find((p) => p.id === d.id) : undefined;
      if (!post && url) post = ds.posts.find((p) => uniqueKeys.posts(p) === uniqueKeys.posts({ account_id: d.account_id, external_id: null, url }));
      const t = nowIso();
      if (post) {
        Object.assign(post, { account_id: d.account_id, posted_at: postedAt, format: d.format, genre: d.genre, title: d.title, url, updated_at: t });
      } else {
        post = { id: newId(), account_id: d.account_id, external_id: null, posted_at: postedAt, format: d.format, genre: d.genre, title: d.title, url, plan_id: null, source: "manual", created_at: t, updated_at: t };
        ds.posts.push(post);
      }
      const pid = post.id;
      const rows: PostMetric[] = POST_METRICS.filter((m) => values[m] !== null).map((m) => ({ id: newId(), post_id: pid, metric: m, value: values[m], measured_on, source: "manual", fetched_at: t }));
      upsertBy(ds.post_metrics, rows, uniqueKeys.post_metrics, (a, b) => a.value === b.value);
    });
    revalidatePath("/", "layout");
    return { ok: true, message: "投稿を保存しました" };
  } catch (e) {
    return fail(e);
  }
}

export async function deletePostAction(id: string): Promise<ActionResult> {
  try {
    await requireAdmin();
    await mutate(await getMode(), { action: "delete", entity: "posts", entity_id: id, detail: "" }, (ds) => {
      ds.posts = ds.posts.filter((p) => p.id !== id);
      ds.post_metrics = ds.post_metrics.filter((m) => m.post_id !== id);
      ds.content_plans.forEach((p) => p.post_id === id && (p.post_id = null));
    });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ---------- 企画（EDITORIAL） ----------

const planSchema = z.object({
  id: z.string().optional(),
  title: str(120).min(1, "タイトルは必須です"),
  account_id: z.string(),
  format: z.enum(POST_FORMATS),
  genre: str(40),
  status: z.enum(PLAN_STATUSES),
  due_date: z.string(),
  scheduled_at: z.string(),
  post_url: z.union([z.literal(""), z.string().url("投稿URLが不正です").max(500)]),
  script: str(5000),
  notes: str(2000),
});

export async function savePlanAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  try {
    await requireAdmin();
    const d = planSchema.parse(fd(form));
    const due = d.due_date ? ymd.parse(d.due_date) : null;
    const sched = d.scheduled_at ? localInputToIso(d.scheduled_at) : null;
    if (d.status === "published" && !d.post_url) throw new Error("公開済みにするときは投稿URLを入力してください");
    await mutate(await getMode(), { action: d.id ? "update" : "create", entity: "content_plans", entity_id: d.id ?? null, detail: d.title }, (ds) => {
      const t = nowIso();
      const fields = { title: d.title, account_id: d.account_id || null, format: d.format, genre: d.genre, status: d.status, due_date: due, scheduled_at: sched, post_url: d.post_url || null, script: d.script, notes: d.notes, updated_at: t };
      if (d.id) {
        const p = ds.content_plans.find((x) => x.id === d.id);
        if (!p) throw new Error("企画が見つかりません");
        Object.assign(p, fields);
      } else {
        const p: ContentPlan = { id: newId(), post_id: null, source_insight_id: null, created_at: t, ...fields };
        ds.content_plans.push(p);
      }
    });
    revalidatePath("/", "layout");
    return { ok: true, message: "企画を保存しました" };
  } catch (e) {
    return fail(e);
  }
}

export async function movePlanAction(id: string, status: string): Promise<ActionResult> {
  try {
    await requireAdmin();
    const s = z.enum(PLAN_STATUSES).parse(status);
    await mutate(await getMode(), { action: "status", entity: "content_plans", entity_id: id, detail: s }, (ds) => {
      const p = ds.content_plans.find((x) => x.id === id);
      if (!p) throw new Error("企画が見つかりません");
      if (s === "published" && !p.post_url) throw new Error("公開済みにするには、先に企画を開いて投稿URLを入力してください");
      p.status = s;
      p.updated_at = nowIso();
    });
    revalidatePath("/editorial");
    revalidatePath("/");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function deletePlanAction(id: string): Promise<ActionResult> {
  try {
    await requireAdmin();
    await mutate(await getMode(), { action: "delete", entity: "content_plans", entity_id: id, detail: "" }, (ds) => {
      ds.content_plans = ds.content_plans.filter((p) => p.id !== id);
    });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ---------- 集客（FUNNEL） ----------

export async function saveCampaignAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  try {
    await requireAdmin();
    const d = z
      .object({
        name: str(120).min(1, "名前は必須です"),
        code: z.string().trim().regex(/^[a-z0-9][a-z0-9_-]{1,40}$/i, "識別子は英数字・-・_ で2〜41文字"),
        account_id: z.string(),
        destination_url: z.string().url("リンク先URLが不正です"),
        utm_source: str(60),
        utm_medium: str(60),
        utm_content: str(60),
      })
      .parse(fd(form));
    await mutate(await getMode(), { action: "create", entity: "campaigns", entity_id: null, detail: d.code }, (ds) => {
      if (ds.campaigns.some((c) => uniqueKeys.campaigns(c) === uniqueKeys.campaigns(d))) throw new Error("同じ識別子のキャンペーンがあります");
      ds.campaigns.push({ id: newId(), name: d.name, code: d.code, account_id: d.account_id || null, post_id: null, destination_url: d.destination_url, utm_source: d.utm_source || "instagram", utm_medium: d.utm_medium || "social", utm_campaign: d.code, utm_content: d.utm_content, created_at: nowIso() });
    });
    revalidatePath("/funnel");
    return { ok: true, message: "キャンペーンを登録しました" };
  } catch (e) {
    return fail(e);
  }
}

export async function saveConversionAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  try {
    await requireAdmin();
    const raw = fd(form);
    const d = z
      .object({
        date: ymd,
        campaign_id: z.string().min(1, "キャンペーンを選んでください"),
        stage: z.enum(FUNNEL_STAGES),
        count: z.coerce.number().int("件数は整数").min(0, "件数は0以上"),
        measurement: z.enum(["measured", "estimated"]),
        note: str(200),
      })
      .parse(raw);
    const revenue = optNum.parse(raw.revenue_jpy ?? "");
    await mutate(await getMode(), { action: "upsert", entity: "conversion_events", entity_id: d.campaign_id, detail: `${d.date} ${d.stage}` }, (ds) => {
      if (!ds.campaigns.some((c) => c.id === d.campaign_id)) throw new Error("キャンペーンが見つかりません");
      upsertBy(ds.conversion_events, [{ id: newId(), ...d, revenue_jpy: revenue, source: "manual", created_at: nowIso() }], uniqueKeys.conversion_events, (a, b) => a.count === b.count && a.revenue_jpy === b.revenue_jpy);
    });
    revalidatePath("/funnel");
    return { ok: true, message: "記録しました（同じ日・段階・区分の手入力は上書き）" };
  } catch (e) {
    return fail(e);
  }
}

// ---------- 目標 ----------

export async function saveTargetAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  try {
    await requireAdmin();
    const d = z
      .object({
        account_id: z.string(),
        metric: z.enum(["followers", "posts", "line_signup", "material_download", "member_signup", "revenue_jpy"]),
        month: z.string().regex(/^\d{4}-\d{2}$/, "月は YYYY-MM"),
        value: z.coerce.number().min(0),
      })
      .parse(fd(form));
    await mutate(await getMode(), { action: "upsert", entity: "targets", entity_id: null, detail: `${d.metric} ${d.month}` }, (ds) => {
      upsertBy(ds.targets, [{ id: newId(), ...d, account_id: d.account_id || null }], uniqueKeys.targets, (a, b) => a.value === b.value);
    });
    revalidatePath("/", "layout");
    return { ok: true, message: "目標を保存しました" };
  } catch (e) {
    return fail(e);
  }
}

// ---------- AI編集長 ----------

export async function generateInsightsAction(accountId: string | null): Promise<ActionResult> {
  try {
    await requireAdmin();
    const mode = await getMode();
    const n = await mutate(mode, { action: "generate", entity: "ai_insights", entity_id: accountId, detail: "rules" }, (ds) => {
      const list = generateInsights(ds, { accountId });
      // 承認していない古い提案は置き換える（承認済み・却下済みの履歴は残す）
      ds.ai_insights = ds.ai_insights.filter((i) => i.status !== "proposed").concat(list);
      return list.length;
    });
    revalidatePath("/ai-editor");
    revalidatePath("/");
    return { ok: true, message: `${n}件の分析を作成しました` };
  } catch (e) {
    return fail(e);
  }
}

export async function decideInsightAction(id: string, decision: "approved" | "dismissed"): Promise<ActionResult> {
  try {
    await requireAdmin();
    await mutate(await getMode(), { action: decision, entity: "ai_insights", entity_id: id, detail: "" }, (ds) => {
      const ins = ds.ai_insights.find((i) => i.id === id);
      if (!ins) throw new Error("提案が見つかりません");
      if (ins.status !== "proposed") throw new Error("この提案はすでに処理済みです");
      ins.status = decision;
      if (decision === "approved") {
        const t = nowIso();
        const plan: ContentPlan = {
          id: newId(),
          title: ins.title.replace(/^次回の投稿テーマ候補：/, ""),
          account_id: null,
          format: "reel",
          genre: "",
          status: "idea",
          due_date: null,
          scheduled_at: null,
          post_url: null,
          post_id: null,
          script: "",
          notes: `AI編集長の提案から作成（${ins.evidence.period.from}〜${ins.evidence.period.to}）\n\n${ins.body}`,
          source_insight_id: ins.id,
          created_at: t,
          updated_at: t,
        };
        ds.content_plans.push(plan);
        ins.plan_id = plan.id;
      }
    });
    revalidatePath("/ai-editor");
    revalidatePath("/editorial");
    return { ok: true, message: decision === "approved" ? "企画管理室（EDITORIAL）の「企画中」に追加しました" : "却下しました" };
  } catch (e) {
    return fail(e);
  }
}
