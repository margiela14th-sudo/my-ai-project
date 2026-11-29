// CSV取込。プレビューと本取込は同じ関数（applyImport）を使い、プレビューは複製に対して実行する。
// 空欄・「-」・「未取得」は未取得として取り込まない（0 とは区別）。
import Papa from "papaparse";
import { normalizeYmd, toJstDate, todayJst } from "./dates";
import { newId, nowIso } from "./store/initial";
import { uniqueKeys, upsertBy } from "./store/upsert";
import {
  ACCOUNT_METRICS,
  FUNNEL_STAGES,
  POST_FORMATS,
  POST_METRICS,
  type AccountDailyMetric,
  type ConversionEvent,
  type Dataset,
  type FunnelStage,
  type Post,
  type PostFormat,
  type PostMetric,
  type SocialAccount,
} from "./types";

export const IMPORT_KINDS = ["account_metrics", "posts", "conversions"] as const;
export type ImportKind = (typeof IMPORT_KINDS)[number];

export const MAX_CSV_BYTES = 2 * 1024 * 1024;
export const MAX_CSV_ROWS = 5000;

/** 列名の別名（日本語の見出しも受け付ける） */
const ALIASES: Record<string, string> = {
  日付: "date",
  アカウント: "account",
  フォロワー数: "followers",
  フォロワー: "followers",
  リーチ: "reach",
  閲覧: "views",
  再生: "views",
  "閲覧・再生": "views",
  再生数: "views",
  プロフィールアクセス: "profile_visits",
  プロフィール遷移: "profile_visits",
  リンククリック: "link_clicks",
  投稿日: "posted_at",
  投稿日時: "posted_at",
  形式: "format",
  ジャンル: "genre",
  タイトル: "title",
  投稿url: "url",
  url: "url",
  外部id: "external_id",
  計測日: "measured_on",
  いいね: "likes",
  コメント: "comments",
  保存: "saves",
  シェア: "shares",
  フォロー: "follows",
  キャンペーン: "campaign",
  段階: "stage",
  件数: "count",
  売上: "revenue_jpy",
  計測区分: "measurement",
  メモ: "note",
};

const FORMAT_ALIASES: Record<string, PostFormat> = {
  リール: "reel",
  カルーセル: "carousel",
  ストーリーズ: "story",
  ストーリー: "story",
  テキスト: "text",
  画像: "image",
  動画: "video",
};

const STAGE_ALIASES: Record<string, FunnelStage> = {
  リンククリック: "link_click",
  教材dl: "material_download",
  無料教材dl: "material_download",
  line登録: "line_signup",
  会員登録: "member_signup",
  購入: "purchase",
  売上: "purchase",
};

export const TEMPLATES: Record<ImportKind, { columns: string[]; example: string[]; note: string }> = {
  account_metrics: {
    columns: ["date", "account", ...ACCOUNT_METRICS],
    example: ["2026-11-28", "@your_account", "1520", "830", "1900", "", "12"],
    note: "1行＝1アカウントの1日分。account は @アカウント名・表示名・ID のどれか。空欄は「未取得」として取り込みません（0 なら 0 と書く）。",
  },
  posts: {
    columns: ["posted_at", "account", "format", "genre", "title", "url", "external_id", "measured_on", ...POST_METRICS],
    example: ["2026-11-27 07:00", "@your_account", "reel", "授業づくり", "板書のコツ", "https://www.instagram.com/p/xxxx/", "", "2026-11-28", "3200", "2100", "120", "8", "45", "12", "", ""],
    note: "url か external_id のどちらかが必須（重複判定に使う）。measured_on（計測日）ごとに履歴を残します。形式は reel/carousel/story/text/image/video。",
  },
  conversions: {
    columns: ["date", "campaign", "stage", "count", "revenue_jpy", "measurement", "note"],
    example: ["2026-11-28", "kansu-lp", "line_signup", "5", "", "measured", "LINE管理画面の友だち追加数"],
    note: "campaign はキャンペーン識別子（code）。stage は link_click/material_download/line_signup/member_signup/purchase。measurement は measured（実測）か estimated（推定）。",
  },
};

export type RowStatus = "insert" | "update" | "unchanged" | "error" | "skipped";

export interface RowReport {
  line: number; // CSVの行番号（見出し＝1行目）
  status: RowStatus;
  messages: string[];
  label: string;
}

export interface ImportReport {
  kind: ImportKind;
  totalRows: number;
  counts: Record<RowStatus, number>;
  rows: RowReport[];
  fatal: string | null;
  unobtainedCells: number;
}

type RawRow = Record<string, string>;

function normHeader(h: string): string {
  const t = h.replace(/^﻿/, "").trim();
  return ALIASES[t] ?? ALIASES[t.toLowerCase()] ?? t.toLowerCase();
}

export function parseCsv(text: string): { headers: string[]; rows: RawRow[]; error: string | null } {
  if (text.length > MAX_CSV_BYTES) return { headers: [], rows: [], error: "ファイルが大きすぎます（2MBまで）" };
  const res = Papa.parse<RawRow>(text.replace(/^﻿/, ""), {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: normHeader,
  });
  const headers = res.meta.fields ?? [];
  if (res.data.length > MAX_CSV_ROWS) return { headers, rows: [], error: `行数が多すぎます（${MAX_CSV_ROWS}行まで）` };
  const bad = res.errors.find((e) => e.type === "Quotes" || e.type === "Delimiter");
  if (bad) return { headers, rows: [], error: `CSVの形式が正しくありません（${(bad.row ?? 0) + 2}行目）: ${bad.message}` };
  return { headers, rows: res.data, error: null };
}

const EMPTY = new Set(["", "-", "—", "未取得", "n/a", "na", "null"]);

/** 数値セル。未取得なら null、不正なら Error を返す */
export function parseCount(raw: string | undefined, label: string, allowNegative = false): number | null | Error {
  const s = (raw ?? "").trim();
  if (EMPTY.has(s.toLowerCase())) return null;
  const cleaned = s.replace(/[,，\s円¥]/g, "").replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return new Error(`${label}「${s}」は数値ではありません`);
  const n = Number(cleaned);
  if (!allowNegative && n < 0) return new Error(`${label}が負の値です`);
  return n;
}

function findAccount(accounts: SocialAccount[], key: string): SocialAccount | undefined {
  const k = key.trim().replace(/^@/, "").toLowerCase();
  if (!k) return undefined;
  return (
    accounts.find((a) => a.id === key.trim()) ??
    accounts.find((a) => a.handle && a.handle.toLowerCase() === k) ??
    accounts.find((a) => a.display_name.toLowerCase() === key.trim().toLowerCase())
  );
}

/** "2026-11-27 07:00" / "2026/11/27" / ISO を JST の ISO に */
export function parseDateTimeJst(raw: string): string | null {
  const s = raw.trim();
  const m = s.match(/^(\d{4}[-/.]\d{1,2}[-/.]\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?$/);
  if (m) {
    const d = normalizeYmd(m[1]);
    if (!d) return null;
    const hh = m[2] ? m[2].padStart(2, "0") : "00";
    const mm = m[3] ?? "00";
    if (Number(hh) > 23 || Number(mm) > 59) return null;
    return `${d}T${hh}:${mm}:00+09:00`;
  }
  const t = Date.parse(s);
  if (Number.isNaN(t) || !/[zZ]|[+-]\d{2}:?\d{2}$/.test(s)) return null; // タイムゾーン無しのISOは曖昧なので不可
  return new Date(t).toISOString();
}

function emptyCounts(): Record<RowStatus, number> {
  return { insert: 0, update: 0, unchanged: 0, error: 0, skipped: 0 };
}

function statusOf(r: { inserted: number; updated: number; unchanged: number }): RowStatus {
  if (r.inserted > 0) return "insert";
  if (r.updated > 0) return "update";
  return "unchanged";
}

function merge(a: { inserted: number; updated: number; unchanged: number }, b: typeof a) {
  return { inserted: a.inserted + b.inserted, updated: a.updated + b.updated, unchanged: a.unchanged + b.unchanged };
}

/**
 * CSVを ds に取り込む（ds を直接変更する）。プレビュー時は structuredClone(ds) を渡す。
 * エラー行は取り込まず、他の行は取り込む。
 */
export function applyImport(ds: Dataset, kind: ImportKind, text: string, opts: { measuredDefault?: string } = {}): ImportReport {
  const report: ImportReport = { kind, totalRows: 0, counts: emptyCounts(), rows: [], fatal: null, unobtainedCells: 0 };
  const parsed = parseCsv(text);
  if (parsed.error) {
    report.fatal = parsed.error;
    return report;
  }
  const required = { account_metrics: ["date", "account"], posts: ["posted_at", "account"], conversions: ["date", "campaign", "stage", "count"] }[kind];
  const missing = required.filter((c) => !parsed.headers.includes(c));
  if (missing.length) {
    report.fatal = `必須の列がありません: ${missing.join(", ")}（テンプレートを確認してください）`;
    return report;
  }
  report.totalRows = parsed.rows.length;
  const seen = new Map<string, number>();
  const fetched = nowIso();
  const measuredDefault = opts.measuredDefault ?? todayJst();

  parsed.rows.forEach((row, i) => {
    const line = i + 2;
    const errors: string[] = [];
    const add = (rep: RowReport) => {
      report.rows.push(rep);
      report.counts[rep.status]++;
    };

    if (kind === "account_metrics") {
      const date = normalizeYmd(row.date ?? "");
      if (!date) errors.push(`日付「${row.date ?? ""}」が不正です（YYYY-MM-DD）`);
      const acc = findAccount(ds.social_accounts, row.account ?? "");
      if (!acc) errors.push(`アカウント「${row.account ?? ""}」が見つかりません（先にACCOUNTSで登録）`);
      const records: AccountDailyMetric[] = [];
      for (const metric of ACCOUNT_METRICS) {
        if (!(metric in row)) continue;
        const v = parseCount(row[metric], metric);
        if (v instanceof Error) errors.push(v.message);
        else if (v === null) report.unobtainedCells++;
        else if (acc && date)
          records.push({ id: newId(), account_id: acc.id, date, metric, period: metric === "followers" ? "snapshot" : "day", value: v, unit: metric === "followers" ? "人" : metric === "reach" ? "アカウント" : "回", source: "csv", fetched_at: fetched });
      }
      const label = `${date ?? row.date} ${acc?.display_name ?? row.account}`;
      const dupKey = acc && date ? `${acc.id}|${date}` : null;
      if (dupKey && seen.has(dupKey)) errors.push(`ファイル内で重複しています（${seen.get(dupKey)}行目と同じアカウント・日付）`);
      if (errors.length) return add({ line, status: "error", messages: errors, label });
      if (dupKey) seen.set(dupKey, line);
      if (!records.length) return add({ line, status: "skipped", messages: ["取り込む数値がありません（すべて未取得）"], label });
      const r = upsertBy(ds.account_daily_metrics, records, uniqueKeys.account_daily_metrics, (a, b) => a.value === b.value);
      return add({ line, status: statusOf(r), messages: [`${records.length}指標`], label });
    }

    if (kind === "posts") {
      const postedAt = parseDateTimeJst(row.posted_at ?? "");
      if (!postedAt) errors.push(`投稿日時「${row.posted_at ?? ""}」が不正です（例: 2026-11-27 07:00、東京時間）`);
      const acc = findAccount(ds.social_accounts, row.account ?? "");
      if (!acc) errors.push(`アカウント「${row.account ?? ""}」が見つかりません`);
      const rawFmt = (row.format ?? "").trim();
      const format = (POST_FORMATS as readonly string[]).includes(rawFmt.toLowerCase()) ? (rawFmt.toLowerCase() as PostFormat) : FORMAT_ALIASES[rawFmt];
      if (!format) errors.push(`形式「${rawFmt}」が不正です（reel/carousel/story/text/image/video）`);
      const url = (row.url ?? "").trim() || null;
      if (url && !/^https?:\/\//.test(url)) errors.push("url は http(s):// で始めてください");
      const external_id = (row.external_id ?? "").trim() || null;
      if (!url && !external_id) errors.push("url か external_id のどちらかが必要です（重複判定に使う）");
      const measured_on = row.measured_on?.trim() ? normalizeYmd(row.measured_on) : measuredDefault;
      if (!measured_on) errors.push(`計測日「${row.measured_on}」が不正です`);
      if (postedAt && measured_on && measured_on < toJstDate(postedAt)) errors.push("計測日が投稿日より前です");
      const values: { metric: PostMetric["metric"]; value: number }[] = [];
      for (const metric of POST_METRICS) {
        if (!(metric in row)) continue;
        const v = parseCount(row[metric], metric);
        if (v instanceof Error) errors.push(v.message);
        else if (v === null) report.unobtainedCells++;
        else values.push({ metric, value: v });
      }
      const label = `${row.posted_at ?? ""} ${(row.title ?? url ?? "").slice(0, 30)}`;
      const key = acc ? uniqueKeys.posts({ account_id: acc.id, external_id, url }) : null;
      const dupKey = key ? `${key}|${measured_on}` : null;
      if (dupKey && seen.has(dupKey)) errors.push(`ファイル内で重複しています（${seen.get(dupKey)}行目と同じ投稿・計測日）`);
      if (errors.length || !acc || !postedAt || !format || !measured_on) return add({ line, status: "error", messages: errors, label });
      if (dupKey) seen.set(dupKey, line);

      const existing = ds.posts.find((p) => uniqueKeys.posts(p) === key);
      const post: Post = {
        id: existing?.id ?? newId(),
        account_id: acc.id,
        external_id: external_id ?? existing?.external_id ?? null,
        url: url ?? existing?.url ?? null,
        posted_at: postedAt,
        format,
        genre: (row.genre ?? "").trim() || existing?.genre || "",
        title: (row.title ?? "").trim() || existing?.title || "",
        plan_id: existing?.plan_id ?? null,
        source: "csv",
        created_at: existing?.created_at ?? fetched,
        updated_at: fetched,
      };
      const rp = upsertBy(ds.posts, [post], uniqueKeys.posts, (a, b) => a.posted_at === b.posted_at && a.format === b.format && a.genre === b.genre && a.title === b.title && a.url === b.url && a.external_id === b.external_id);
      const postId = existing?.id ?? post.id;
      const pm: PostMetric[] = values.map((v) => ({ id: newId(), post_id: postId, metric: v.metric, value: v.value, measured_on, source: "csv", fetched_at: fetched }));
      const rm = upsertBy(ds.post_metrics, pm, uniqueKeys.post_metrics, (a, b) => a.value === b.value);
      return add({ line, status: statusOf(merge(rp, rm)), messages: [`指標${values.length}件（計測日 ${measured_on}）`], label });
    }

    // conversions
    const date = normalizeYmd(row.date ?? "");
    if (!date) errors.push(`日付「${row.date ?? ""}」が不正です`);
    const code = (row.campaign ?? "").trim().toLowerCase();
    const camp = ds.campaigns.find((c) => c.code.toLowerCase() === code);
    if (!camp) errors.push(`キャンペーン「${row.campaign ?? ""}」が見つかりません（先にFUNNELで登録）`);
    const rawStage = (row.stage ?? "").trim();
    const stage = (FUNNEL_STAGES as readonly string[]).includes(rawStage) ? (rawStage as FunnelStage) : STAGE_ALIASES[rawStage.toLowerCase()];
    if (!stage) errors.push(`段階「${rawStage}」が不正です`);
    const count = parseCount(row.count, "count");
    if (count instanceof Error) errors.push(count.message);
    else if (count === null) errors.push("count が空です（0件なら 0 と書く）");
    else if (!Number.isInteger(count)) errors.push("count は整数で入力してください");
    const revenue = parseCount(row.revenue_jpy, "revenue_jpy");
    if (revenue instanceof Error) errors.push(revenue.message);
    const ms = (row.measurement ?? "measured").trim().toLowerCase() || "measured";
    const measurement = ms === "measured" || ms === "実測" ? "measured" : ms === "estimated" || ms === "推定" ? "estimated" : null;
    if (!measurement) errors.push(`measurement「${ms}」は measured か estimated にしてください`);
    const label = `${date ?? row.date} ${row.campaign ?? ""} ${rawStage}`;
    const ev: ConversionEvent | null =
      date && camp && stage && typeof count === "number" && measurement && !(revenue instanceof Error)
        ? { id: newId(), date, campaign_id: camp.id, stage, count, revenue_jpy: revenue, measurement, source: "csv", note: (row.note ?? "").trim(), created_at: fetched }
        : null;
    const dupKey = ev ? uniqueKeys.conversion_events(ev) : null;
    if (dupKey && seen.has(dupKey)) errors.push(`ファイル内で重複しています（${seen.get(dupKey)}行目）`);
    if (errors.length || !ev) return add({ line, status: "error", messages: errors, label });
    seen.set(dupKey!, line);
    const r = upsertBy(ds.conversion_events, [ev], uniqueKeys.conversion_events, (a, b) => a.count === b.count && a.revenue_jpy === b.revenue_jpy && a.note === b.note);
    return add({ line, status: statusOf(r), messages: [], label });
  });
  return report;
}

export function templateCsv(kind: ImportKind): string {
  const t = TEMPLATES[kind];
  return Papa.unparse({ fields: t.columns, data: [t.example] });
}
