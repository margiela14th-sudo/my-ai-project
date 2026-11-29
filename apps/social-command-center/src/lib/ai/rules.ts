// AI編集長（ルールベース版）。外部AIにデータを送らず、存在するデータだけから傾向を述べる。
// すべての提案に根拠（期間・投稿・KPI）を付け、データが足りないときは不足を明示する。
// 生成AI（LLM）版は Phase 5 で追加し、同じ InsightEvidence を必須にする（docs/SPEC.md §8）。
import { addDays, toJstDate, todayJst } from "../dates";
import { FORMAT_LABELS } from "../definitions";
import { fmtPct } from "../format";
import {
  accountPeriodSummary,
  buildPostRows,
  comparePeriods,
  indexDaily,
  latestDataDate,
  type PostRow,
} from "../metrics";
import { newId, nowIso } from "../store/initial";
import type { AiInsight, Dataset } from "../types";

export const MIN_POSTS_FOR_ANALYSIS = 8;

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function share<T extends string>(rows: PostRow[], get: (r: PostRow) => T): Map<T, number> {
  const m = new Map<T, number>();
  for (const r of rows) m.set(get(r), (m.get(get(r)) ?? 0) + 1);
  for (const [k, v] of m) m.set(k, v / rows.length);
  return m;
}

/** 上位群で全体より割合が高い属性（10ポイント以上） */
function overRepresented<T extends string>(group: PostRow[], all: PostRow[], get: (r: PostRow) => T): { key: T; group: number; all: number }[] {
  const g = share(group, get);
  const a = share(all, get);
  return [...g.entries()]
    .map(([key, v]) => ({ key, group: v, all: a.get(key) ?? 0 }))
    .filter((x) => x.group - x.all >= 0.1)
    .sort((x, y) => y.group - y.all - (x.group - x.all));
}

function mk(kind: AiInsight["kind"], title: string, body: string, evidence: AiInsight["evidence"]): AiInsight {
  return { id: newId(), kind, title, body, evidence, status: "proposed", plan_id: null, engine: "rules", created_at: nowIso() };
}

export function generateInsights(ds: Dataset, opts: { accountId?: string | null; days?: number } = {}): AiInsight[] {
  const days = opts.days ?? 28;
  const end = latestDataDate(ds.account_daily_metrics) ?? addDays(todayJst(), -1);
  const from = addDays(end, -(days - 1));
  const period = { from, to: end };
  const accounts = ds.social_accounts.filter((a) => !a.is_hidden && (!opts.accountId || a.id === opts.accountId));
  const accIds = new Set(accounts.map((a) => a.id));
  const out: AiInsight[] = [];

  const rows = buildPostRows(ds).filter((r) => {
    const d = toJstDate(r.post.posted_at);
    return accIds.has(r.post.account_id) && d >= from && d <= end;
  });
  const scored = rows.filter((r) => r.engagement_rate !== null);
  const saveScored = rows.filter((r) => r.save_rate !== null);

  if (scored.length < MIN_POSTS_FOR_ANALYSIS) {
    out.push(
      mk(
        "data_gap",
        "データが不足しています",
        `期間内（${from}〜${end}）にエンゲージメント率を計算できる投稿が ${scored.length} 件しかありません（分析には ${MIN_POSTS_FOR_ANALYSIS} 件以上が必要）。` +
          `投稿ごとのリーチ・いいね・コメント・保存・シェアを CSV か手入力で登録すると、伸びた投稿の共通点を分析できます。`,
        { period, post_ids: rows.map((r) => r.post.id), kpis: ["engagement_rate"], note: `投稿 ${rows.length} 件中、算出可能 ${scored.length} 件` },
      ),
    );
  } else {
    const sorted = [...scored].sort((a, b) => (b.engagement_rate as number) - (a.engagement_rate as number));
    const q = Math.max(2, Math.floor(sorted.length / 4));
    const top = sorted.slice(0, q);
    const bottom = sorted.slice(-q);
    const med = median(sorted.map((r) => r.engagement_rate as number));

    const fmtTop = overRepresented(top, sorted, (r) => r.post.format);
    const genreTop = overRepresented(top, sorted, (r) => r.post.genre || "（ジャンル未設定）");
    const traits = [
      ...fmtTop.map((x) => `形式「${FORMAT_LABELS[x.key]}」が上位の ${Math.round(x.group * 100)}%（全体では ${Math.round(x.all * 100)}%）`),
      ...genreTop.map((x) => `ジャンル「${x.key}」が上位の ${Math.round(x.group * 100)}%（全体では ${Math.round(x.all * 100)}%）`),
    ];
    out.push(
      mk(
        "top_common",
        "伸びた投稿の共通点",
        `エンゲージメント率の上位 ${top.length} 件（中央値 ${fmtPct(med)} に対し、上位は ${fmtPct(top[top.length - 1].engagement_rate)} 以上）を全体と比べました。` +
          (traits.length ? `\n・${traits.join("\n・")}` : "\n・形式・ジャンルに目立った偏りはありません。投稿内容（フック・構成）を個別に確認してください。") +
          `\n※ 件数が少ないため傾向の目安です。因果関係は示していません。`,
        { period, post_ids: top.map((r) => r.post.id), kpis: ["engagement_rate"], note: "エンゲージメント率＝（いいね＋コメント＋保存＋シェア）÷リーチ" },
      ),
    );

    const fmtBottom = overRepresented(bottom, sorted, (r) => r.post.format);
    const lowSave = bottom.filter((r) => r.save_rate !== null && saveScored.length > 0);
    const medSave = saveScored.length ? median(saveScored.map((r) => r.save_rate as number)) : null;
    out.push(
      mk(
        "improve",
        "伸びなかった投稿の改善案（仮説）",
        `エンゲージメント率の下位 ${bottom.length} 件を確認しました。` +
          (fmtBottom.length ? `\n・形式「${FORMAT_LABELS[fmtBottom[0].key]}」が下位に多い（${Math.round(fmtBottom[0].group * 100)}%）。` : "") +
          (medSave !== null && lowSave.length ? `\n・下位の投稿の保存率は全体の中央値 ${fmtPct(medSave)} を下回るものが ${lowSave.filter((r) => (r.save_rate as number) < medSave).length} 件。` : "") +
          `\n改善の仮説：上位の投稿の構成（冒頭のひと言・手順やチェックリスト形式など）を下位のテーマで試し、次の2週間で同じ指標を比べて検証する。`,
        { period, post_ids: bottom.map((r) => r.post.id), kpis: ["engagement_rate", "save_rate"], note: "仮説であり、効果は未検証" },
      ),
    );

    // 次のテーマ：投稿3件以上のジャンルで中央値が最も高いもの
    const byGenre = new Map<string, PostRow[]>();
    for (const r of sorted) {
      const g = r.post.genre || "（ジャンル未設定）";
      byGenre.set(g, [...(byGenre.get(g) ?? []), r]);
    }
    const genreStats = [...byGenre.entries()]
      .filter(([, rs]) => rs.length >= 3)
      .map(([g, rs]) => ({ g, n: rs.length, med: median(rs.map((r) => r.engagement_rate as number)), rs }))
      .sort((a, b) => b.med - a.med);
    if (genreStats.length) {
      const best = genreStats[0];
      const bestFmt = [...share(best.rs, (r) => r.post.format).entries()].sort((a, b) => b[1] - a[1])[0][0];
      out.push(
        mk(
          "next_theme",
          `次回の投稿テーマ候補：「${best.g}」`,
          `投稿が3件以上あるジャンルのうち、「${best.g}」のエンゲージメント率の中央値が最も高い（${fmtPct(best.med)}、${best.n}件）。` +
            `このジャンルで最も多い形式は「${FORMAT_LABELS[bestFmt]}」。次回は「${best.g}」×「${FORMAT_LABELS[bestFmt]}」で、まだ扱っていない切り口を企画する。`,
          { period, post_ids: best.rs.map((r) => r.post.id), kpis: ["engagement_rate"], note: genreStats.map((s) => `${s.g}: ${fmtPct(s.med)}（${s.n}件）`).join(" / ") },
        ),
      );
    } else {
      out.push(mk("data_gap", "テーマ比較にはジャンル別の件数が不足", "投稿が3件以上あるジャンルがありません。投稿にジャンルを設定すると比較できます。", { period, post_ids: [], kpis: ["engagement_rate"], note: "" }));
    }
  }

  // 制作優先度：期限が近い・過ぎた企画
  const today = todayJst();
  const open = ds.content_plans
    .filter((p) => p.status !== "published" && (!opts.accountId || p.account_id === opts.accountId))
    .sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"));
  if (open.length) {
    const overdue = open.filter((p) => p.due_date && p.due_date < today);
    const soon = open.filter((p) => p.due_date && p.due_date >= today && p.due_date <= addDays(today, 3));
    out.push(
      mk(
        "priority",
        "制作の優先度",
        (overdue.length ? `期限を過ぎた企画が ${overdue.length} 件：${overdue.slice(0, 3).map((p) => `「${p.title}」`).join("、")}。\n` : "") +
          (soon.length ? `3日以内が期限の企画が ${soon.length} 件：${soon.slice(0, 3).map((p) => `「${p.title}」`).join("、")}。\n` : "") +
          `期限順に上から進める。${overdue.length ? "期限切れは、予定日を見直すか企画中に戻す。" : ""}`,
        { period: { from: today, to: addDays(today, 3) }, post_ids: [], kpis: ["due_date"], note: `未公開の企画 ${open.length} 件` },
      ),
    );
  }

  // 週次レビュー：アカウント別に直近7日とその前の7日（比較可能なものだけ）
  const idx = indexDaily(ds.account_daily_metrics);
  const wFrom = addDays(end, -6);
  const lines: string[] = [];
  for (const a of accounts) {
    const cur = accountPeriodSummary(ds, idx, a.id, wFrom, end);
    const prev = accountPeriodSummary(ds, idx, a.id, addDays(wFrom, -7), addDays(end, -7));
    const cmp = comparePeriods(cur, prev);
    const parts: string[] = [];
    parts.push(cur.followers.growth === null ? "フォロワー増減は未取得" : `フォロワー ${cur.followers.growth >= 0 ? "+" : ""}${cur.followers.growth}人`);
    if (cmp.daily.reach.comparable) parts.push(`リーチ合計は前週比 ${cmp.daily.reach.pct !== null ? (cmp.daily.reach.pct >= 0 ? "+" : "") + cmp.daily.reach.pct.toFixed(1) + "%" : "算出不可"}`);
    else parts.push(`リーチの前週比は${cmp.daily.reach.reason}`);
    parts.push(`投稿 ${cur.postCount}本（前週 ${prev.postCount}本）`);
    lines.push(`・${a.display_name}：${parts.join("、")}`);
  }
  out.push(
    mk(
      "weekly_review",
      `週次レビュー（${wFrom}〜${end}）`,
      lines.length ? lines.join("\n") + "\n※ リーチは日次値の合計で、ユニーク人数ではありません。媒体をまたいで合算していません。" : "表示中のアカウントがありません。",
      { period: { from: wFrom, to: end }, post_ids: [], kpis: ["followers", "reach", "posts"], note: "比較は両方の週に全日のデータがある場合のみ" },
    ),
  );

  return out;
}
