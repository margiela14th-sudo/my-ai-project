import { UNOBTAINED } from "./definitions";
import type { Num } from "./metrics";

const intFmt = new Intl.NumberFormat("ja-JP");
const dec1 = new Intl.NumberFormat("ja-JP", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const jpy = new Intl.NumberFormat("ja-JP", { style: "currency", currency: "JPY" });

/** null は「未取得」、0 は「0」と表示する */
export function fmtNum(v: Num, fallback = UNOBTAINED): string {
  return v === null || Number.isNaN(v) ? fallback : intFmt.format(Math.round(v));
}

export function fmtPct(v: Num, fallback = "算出不可"): string {
  return v === null || !Number.isFinite(v) ? fallback : `${dec1.format(v)}%`;
}

export function fmtJpy(v: Num, fallback = UNOBTAINED): string {
  return v === null ? fallback : jpy.format(v);
}

export function fmtSigned(v: Num): string {
  if (v === null) return "—";
  const s = intFmt.format(Math.round(v));
  return v > 0 ? `+${s}` : s;
}

export function fmtSignedPct(v: Num): string {
  if (v === null || !Number.isFinite(v)) return "";
  const s = dec1.format(v);
  return v > 0 ? `+${s}%` : `${s}%`;
}

export function fmtDec1(v: Num): string {
  return v === null ? UNOBTAINED : dec1.format(v);
}
