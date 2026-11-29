"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ImportKind, ImportReport, RowStatus } from "@/lib/csv";

const KINDS: { k: ImportKind; label: string }[] = [
  { k: "account_metrics", label: "アカウント日次KPI" },
  { k: "posts", label: "投稿と投稿指標" },
  { k: "conversions", label: "コンバージョン（集客・売上）" },
];

const ST: Record<RowStatus, { t: string; c: string }> = {
  insert: { t: "新規", c: "bg-emerald-50 text-emerald-700" },
  update: { t: "更新", c: "bg-gold-100 text-gold-600" },
  unchanged: { t: "変更なし（重複）", c: "bg-gray-100 text-gray-600" },
  error: { t: "エラー", c: "bg-red-50 text-red-700" },
  skipped: { t: "スキップ", c: "bg-gray-100 text-gray-600" },
};

export function ImportPanel({ notes, modeLabel }: { notes: Record<ImportKind, string>; modeLabel: string }) {
  const router = useRouter();
  const [kind, setKind] = useState<ImportKind>("account_metrics");
  const [csv, setCsv] = useState<string | null>(null);
  const [filename, setFilename] = useState("");
  const [report, setReport] = useState<ImportReport | null>(null);
  const [committed, setCommitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function call(commit: boolean, text = csv) {
    if (!text) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, csv: text, commit, filename }) });
      const j = await res.json();
      if (!res.ok) throw new Error(j.message ?? "取込に失敗しました");
      setReport(j.report);
      setCommitted(commit);
      if (commit) router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "通信に失敗しました");
    } finally {
      setBusy(false);
    }
  }

  async function onFile(f: File | undefined) {
    setReport(null);
    setCommitted(false);
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) return setError("ファイルが大きすぎます（2MBまで）");
    const buf = await f.arrayBuffer();
    // UTF-8 として読めなければ Shift_JIS（Excelの既定）として読む
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(buf);
    } catch {
      text = new TextDecoder("shift_jis").decode(buf);
    }
    setCsv(text);
    setFilename(f.name);
    await call(false, text);
  }

  const canCommit = report && !report.fatal && !committed && report.counts.insert + report.counts.update > 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {KINDS.map((x) => (
          <button key={x.k} type="button" onClick={() => { setKind(x.k); setReport(null); setCsv(null); }} className={`rounded-full px-3 py-1.5 text-xs font-bold ${kind === x.k ? "bg-navy-800 text-gold-300" : "border border-navy-100 bg-white text-navy-700"}`}>{x.label}</button>
        ))}
      </div>
      <p className="text-xs leading-relaxed text-gray-600">{notes[kind]}</p>
      <div className="flex flex-wrap items-center gap-2">
        <a href={`/api/v1/import/template?kind=${kind}`} className="btn-ghost">テンプレートCSV</a>
        <label className="btn-primary cursor-pointer">
          CSVを選ぶ
          <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
        <span className="text-xs text-gray-500">{filename}</span>
      </div>
      <p className="text-[11px] text-gray-500">取込先：{modeLabel}。まずプレビュー（保存しない）を表示し、確認後に「取り込む」で保存します。</p>
      {busy && <p className="text-sm" aria-busy="true">確認中…</p>}
      {error && <p role="alert" className="rounded bg-red-50 p-2 text-sm font-bold text-red-700">{error}</p>}
      {report && (
        <div className="rounded-xl border border-navy-100 p-3">
          {report.fatal ? (
            <p role="alert" className="font-bold text-red-700">{report.fatal}</p>
          ) : (
            <>
              <p className="text-sm font-bold">
                {committed ? "取込結果" : "プレビュー（まだ保存していません）"}：全{report.totalRows}行
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(Object.keys(ST) as RowStatus[]).map((s) => <span key={s} className={`rounded px-2 py-0.5 text-xs font-bold ${ST[s].c}`}>{ST[s].t} {report.counts[s]}</span>)}
                {report.unobtainedCells > 0 && <span className="rounded bg-gray-100 px-2 py-0.5 text-xs">空欄＝未取得 {report.unobtainedCells}セル</span>}
              </div>
              <div className="table-wrap mt-3 max-h-80 overflow-y-auto">
                <table className="tbl">
                  <thead><tr><th>行</th><th>判定</th><th>内容</th><th>詳細</th></tr></thead>
                  <tbody>
                    {report.rows.map((r) => (
                      <tr key={r.line}>
                        <td className="num">{r.line}</td>
                        <td><span className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${ST[r.status].c}`}>{ST[r.status].t}</span></td>
                        <td className="max-w-48 truncate text-xs">{r.label}</td>
                        <td className={`whitespace-normal text-xs ${r.status === "error" ? "text-red-700" : "text-gray-600"}`}>{r.messages.join(" / ")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!committed && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button type="button" disabled={!canCommit || busy} onClick={() => call(true)} className="btn-gold">取り込む（新規{report.counts.insert}・更新{report.counts.update}）</button>
                  {report.counts.error > 0 && <span className="text-xs text-red-700">エラーの{report.counts.error}行は取り込みません</span>}
                </div>
              )}
              {committed && <p role="status" className="mt-2 text-sm font-bold text-up">取込が完了しました。同じファイルをもう一度取り込んでも重複しません。</p>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
