import type { ReactNode } from "react";
import { UNOBTAINED } from "@/lib/definitions";
import { fmtSigned, fmtSignedPct } from "@/lib/format";
import type { Delta, Num } from "@/lib/metrics";

export function PageHeader({ en, title, children }: { en: string; title: string; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="text-[11px] font-bold tracking-[0.2em] text-gold-600">{en}</p>
        <h1 className="text-xl font-extrabold text-navy-900 sm:text-2xl">{title}</h1>
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function Card({ title, children, right, className = "" }: { title?: ReactNode; children: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-navy-100 bg-white p-4 shadow-sm ${className}`}>
      {(title || right) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h2 className="text-sm font-extrabold text-navy-800">{title}</h2>}
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

/** 数値の表示。null は「未取得」として 0 と区別 */
export function Val({ v, text, className = "" }: { v: Num; text: string; className?: string }) {
  if (v === null) return <span className={`unobtained ${className}`} title="データが登録されていません（0ではありません）">{UNOBTAINED}</span>;
  return <span className={`num ${className}`}>{text}</span>;
}

export function DeltaBadge({ d, label }: { d: Delta; label: string }) {
  if (!d.comparable) {
    return <span className="text-[11px] text-gray-500" title={d.reason ?? ""}>{label}：比較不可</span>;
  }
  const up = (d.diff ?? 0) > 0;
  const down = (d.diff ?? 0) < 0;
  return (
    <span className={`num text-[11px] font-bold ${up ? "text-up" : down ? "text-down" : "text-gray-600"}`}>
      {label} {up ? "▲" : down ? "▼" : "±"}
      {fmtSigned(d.diff)} {fmtSignedPct(d.pct)}
    </span>
  );
}

export function Kpi({ label, value, display, sub, deltas = [], def }: { label: string; value: Num; display: string; sub?: ReactNode; deltas?: { d: Delta; label: string }[]; def?: string }) {
  return (
    <div className="rounded-xl border border-navy-100 bg-white p-3">
      <div className="flex items-start justify-between gap-1">
        <p className="text-[11px] font-bold text-navy-600">{label}</p>
        {def && (
          <details className="relative">
            <summary className="cursor-pointer list-none text-[11px] text-gold-600" aria-label={`${label}の定義`}>定義</summary>
            <div className="absolute right-0 z-20 mt-1 w-60 rounded-lg border border-navy-100 bg-white p-2 text-[11px] leading-relaxed text-navy-700 shadow-lg">{def}</div>
          </details>
        )}
      </div>
      <p className="mt-1 text-xl font-extrabold text-navy-900 sm:text-2xl">
        <Val v={value} text={display} />
      </p>
      {sub && <div className="mt-0.5 text-[11px] text-gray-500">{sub}</div>}
      {deltas.length > 0 && (
        <div className="mt-1 flex flex-col gap-0.5">
          {deltas.map((x) => (
            <DeltaBadge key={x.label} {...x} />
          ))}
        </div>
      )}
    </div>
  );
}

export function Badge({ children, tone = "navy" }: { children: ReactNode; tone?: "navy" | "gold" | "gray" | "red" | "green" }) {
  const c = {
    navy: "bg-navy-100 text-navy-800",
    gold: "bg-gold-100 text-gold-600",
    gray: "bg-gray-100 text-gray-600",
    red: "bg-red-50 text-red-700",
    green: "bg-emerald-50 text-emerald-700",
  }[tone];
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold ${c}`}>{children}</span>;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-navy-100 bg-navy-50/50 p-6 text-center">
      <p className="font-bold text-navy-700">{title}</p>
      {children && <div className="mt-2 text-sm text-gray-600">{children}</div>}
    </div>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="mt-2 text-[11px] leading-relaxed text-gray-500">{children}</p>;
}

export function AccountDot({ color }: { color: string }) {
  return <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} aria-hidden />;
}
