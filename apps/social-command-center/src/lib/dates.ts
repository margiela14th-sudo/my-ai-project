// 日付はすべて Asia/Tokyo の暦日（YYYY-MM-DD 文字列）で扱う。
export const TZ = "Asia/Tokyo";

const ymdFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** 日時を東京の暦日に変換 */
export function toJstDate(d: Date | string): string {
  return ymdFmt.format(typeof d === "string" ? new Date(d) : d);
}

export function todayJst(now: Date = new Date()): string {
  return toJstDate(now);
}

/** 暦日の加減算（タイムゾーンに依存しないよう UTC 正午で計算） */
export function addDays(ymd: string, n: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d, 12));
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

export function diffDays(from: string, to: string): number {
  const a = Date.parse(from + "T12:00:00Z");
  const b = Date.parse(to + "T12:00:00Z");
  return Math.round((b - a) / 86400000);
}

/** from〜to（両端を含む）の暦日の配列 */
export function dateRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function isValidYmd(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/** "2026/11/3" や "2026-11-03" を YYYY-MM-DD に正規化。不正なら null */
export function normalizeYmd(s: string): string | null {
  const m = s.trim().match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (!m) return null;
  const ymd = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  return isValidYmd(ymd) ? ymd : null;
}

/** 曜日（0=日）。暦日から計算 */
export function weekday(ymd: string): number {
  return new Date(ymd + "T12:00:00Z").getUTCDay();
}

/** その日を含む週の月曜日 */
export function weekStart(ymd: string): string {
  const wd = weekday(ymd);
  return addDays(ymd, wd === 0 ? -6 : 1 - wd);
}

export function monthStart(ymd: string): string {
  return ymd.slice(0, 8) + "01";
}

export function monthEnd(ymd: string): string {
  const [y, m] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0, 12)).toISOString().slice(0, 10);
}

export interface Period {
  from: string;
  to: string;
  label: string;
}

/** 基準日（通常は昨日）までの期間と、その直前の同じ長さの比較期間 */
export function periodPair(kind: "day" | "week" | "month", end: string): { current: Period; previous: Period } {
  if (kind === "day") {
    return {
      current: { from: end, to: end, label: "前日" },
      previous: { from: addDays(end, -1), to: addDays(end, -1), label: "前々日" },
    };
  }
  if (kind === "week") {
    const from = addDays(end, -6);
    return {
      current: { from, to: end, label: "直近7日" },
      previous: { from: addDays(from, -7), to: addDays(end, -7), label: "その前の7日" },
    };
  }
  const from = addDays(end, -27);
  return {
    current: { from, to: end, label: "直近28日" },
    previous: { from: addDays(from, -28), to: addDays(end, -28), label: "その前の28日" },
  };
}

const jpFmt = new Intl.DateTimeFormat("ja-JP", {
  timeZone: TZ,
  month: "numeric",
  day: "numeric",
  weekday: "short",
});
const jpDateTimeFmt = new Intl.DateTimeFormat("ja-JP", {
  timeZone: TZ,
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function fmtYmdJp(ymd: string): string {
  return jpFmt.format(new Date(ymd + "T12:00:00+09:00"));
}

export function fmtDateTimeJp(iso: string | null): string {
  if (!iso) return "—";
  return jpDateTimeFmt.format(new Date(iso));
}

/** datetime-local 入力値（東京時間）を ISO（+09:00）に */
export function localInputToIso(v: string): string | null {
  if (!v) return null;
  const m = v.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
  if (!m) return null;
  return `${m[1]}T${m[2]}:00+09:00`;
}

/** ISO を datetime-local 入力値（東京時間）に */
export function isoToLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const hh = g("hour") === "24" ? "00" : g("hour");
  return `${g("year")}-${g("month")}-${g("day")}T${hh}:${g("minute")}`;
}
