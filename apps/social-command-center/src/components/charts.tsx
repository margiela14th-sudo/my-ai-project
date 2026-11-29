// 軽量のSVGグラフ。未取得（null）の日は線を切り、0として描かない。
import type { SeriesPoint } from "@/lib/metrics";

export interface LineSeries {
  name: string;
  color: string;
  points: SeriesPoint[];
}

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

const nf = new Intl.NumberFormat("ja-JP", { notation: "compact", maximumFractionDigits: 1 });

export function LineChart({ series, height = 200, title, zeroBased = true }: { series: LineSeries[]; height?: number; title: string; zeroBased?: boolean }) {
  const W = 640;
  const H = height;
  const pad = { l: 44, r: 10, t: 10, b: 24 };
  const all = series.flatMap((s) => s.points.map((p) => p.value)).filter((v): v is number => v !== null);
  const dates = series[0]?.points.map((p) => p.date) ?? [];
  if (!all.length || dates.length < 2) {
    return <div className="flex h-40 items-center justify-center rounded-lg bg-navy-50 text-sm text-gray-500">グラフに表示できるデータがありません（未取得）</div>;
  }
  const rawMin = Math.min(...all);
  const rawMax = Math.max(...all);
  // 0起点でないグラフ（フォロワー数など）は、実際の値の範囲に余白を付けて表示する
  const padV = Math.max((rawMax - rawMin) * 0.15, 1);
  const max = zeroBased ? niceMax(rawMax) : Math.ceil(rawMax + padV);
  const min = zeroBased ? 0 : Math.max(0, Math.floor(rawMin - padV));
  const x = (i: number) => pad.l + (i / (dates.length - 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - min) / (max - min || 1)) * (H - pad.t - pad.b);
  const ticks = [0, 0.5, 1].map((t) => (max - min > 10 ? Math.round(min + (max - min) * t) : min + (max - min) * t));
  const labelIdx = [0, Math.floor((dates.length - 1) / 2), dates.length - 1];
  const missing = series.reduce((n, s) => n + s.points.filter((p) => p.value === null).length, 0);

  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto h-auto max-h-80 w-full" role="img" aria-label={title}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#e3e9f4" />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#6b7280">
              {nf.format(t)}
            </text>
          </g>
        ))}
        {labelIdx.map((i) => (
          <text key={i} x={x(i)} y={H - 6} textAnchor={i === 0 ? "start" : i === dates.length - 1 ? "end" : "middle"} fontSize="11" fill="#6b7280">
            {dates[i].slice(5).replace("-", "/")}
          </text>
        ))}
        {series.map((s) => {
          const segs: string[] = [];
          let cur = "";
          s.points.forEach((p, i) => {
            if (p.value === null) {
              if (cur) segs.push(cur);
              cur = "";
            } else cur += `${cur ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`;
          });
          if (cur) segs.push(cur);
          return (
            <g key={s.name}>
              {segs.map((d, i) => (
                <path key={i} d={d} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
              ))}
              {s.points.map((p, i) =>
                p.value !== null && (i === 0 || s.points[i - 1].value === null) && (i === s.points.length - 1 || s.points[i + 1].value === null) ? (
                  <circle key={i} cx={x(i)} cy={y(p.value)} r="2.5" fill={s.color} />
                ) : null,
              )}
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-gray-600">
        {series.map((s) => (
          <span key={s.name} className="inline-flex items-center gap-1">
            <span className="inline-block h-0.5 w-4" style={{ background: s.color }} />
            {s.name}
          </span>
        ))}
        {missing > 0 && <span className="text-gray-500">線が途切れている日＝未取得（{missing}点）</span>}
      </figcaption>
    </figure>
  );
}

export function HBar({ items, unit = "" }: { items: { label: string; value: number | null; color?: string; sub?: string }[]; unit?: string }) {
  const max = Math.max(1, ...items.map((i) => i.value ?? 0));
  return (
    <ul className="space-y-2">
      {items.map((it) => (
        <li key={it.label}>
          <div className="flex justify-between text-xs">
            <span className="font-bold text-navy-800">{it.label}</span>
            <span className="num">
              {it.value === null ? <span className="unobtained">未取得</span> : `${it.value.toLocaleString("ja-JP")}${unit}`}
              {it.sub && <span className="ml-1 text-gray-500">{it.sub}</span>}
            </span>
          </div>
          <div className="mt-1 h-2.5 rounded-full bg-navy-50">
            {it.value !== null && <div className="h-2.5 rounded-full" style={{ width: `${(it.value / max) * 100}%`, background: it.color ?? "#1b3766" }} />}
          </div>
        </li>
      ))}
    </ul>
  );
}
