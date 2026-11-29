"use client";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="rounded-2xl border border-red-200 bg-red-50 p-6">
      <p className="font-bold text-red-800">読み込みに失敗しました</p>
      <p className="mt-1 text-sm text-red-700">通信やデータファイルに問題がある可能性があります。{error.digest ? `（コード: ${error.digest}）` : ""}</p>
      <button onClick={reset} className="btn-primary mt-4">もう一度読み込む</button>
    </div>
  );
}
