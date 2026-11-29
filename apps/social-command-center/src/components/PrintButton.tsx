"use client";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="btn-gold no-print">
      PDF保存・印刷
    </button>
  );
}
