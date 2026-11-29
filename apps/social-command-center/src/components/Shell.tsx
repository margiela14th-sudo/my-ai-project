"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setModeAction } from "@/app/actions";
import type { Mode } from "@/lib/types";

const NAV = [
  { href: "/", en: "HOME", ja: "統合ダッシュボード", icon: "◆" },
  { href: "/accounts", en: "ACCOUNTS", ja: "アカウント管理", icon: "◎" },
  { href: "/analytics", en: "ANALYTICS", ja: "KPI・推移", icon: "▤" },
  { href: "/posts", en: "POSTS", ja: "投稿分析", icon: "▦" },
  { href: "/editorial", en: "EDITORIAL", ja: "企画・制作", icon: "✎" },
  { href: "/funnel", en: "FUNNEL", ja: "集客・収益", icon: "▼" },
  { href: "/ai-editor", en: "AI EDITOR", ja: "AI編集長", icon: "✦" },
  { href: "/reports", en: "REPORTS", ja: "レポート", icon: "▣" },
  { href: "/settings", en: "SETTINGS", ja: "設定・取込", icon: "⚙" },
];
const MOBILE = ["/", "/posts", "/editorial", "/funnel"];

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path.startsWith(href);
}

export function Shell({ mode, children }: { mode: Mode; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const [pending, start] = useTransition();

  const switchMode = (m: Mode) => start(async () => {
    await setModeAction(m);
    // デモと実データが画面上で混ざらないよう、全体を読み込み直す
    window.location.reload();
  });
  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
  };

  return (
    <div className="min-h-dvh pb-20 lg:flex lg:pb-0">
      {/* PC：サイドバー */}
      <aside className="no-print sticky top-0 hidden h-dvh w-60 shrink-0 flex-col bg-navy-900 text-white lg:flex">
        <div className="border-b border-navy-700 px-5 py-5">
          <p className="text-[9px] font-bold tracking-[0.18em] text-gold-400">EIGHT SOCIAL COMMAND CENTER</p>
          <p className="mt-1 text-base font-extrabold">0→1LAB SNS戦略編集室</p>
          <p className="text-[10px] text-navy-100/70">Ver.1.0</p>
        </div>
        <nav className="flex-1 overflow-y-auto py-3">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={`flex items-center gap-3 px-5 py-2.5 text-sm ${isActive(path, n.href) ? "border-l-4 border-gold-400 bg-navy-800 font-bold text-gold-300" : "border-l-4 border-transparent text-navy-100 hover:bg-navy-800"}`}>
              <span className="w-4 text-center text-gold-400" aria-hidden>{n.icon}</span>
              <span>
                <span className="block text-[10px] tracking-widest opacity-70">{n.en}</span>
                {n.ja}
              </span>
            </Link>
          ))}
        </nav>
        <button onClick={logout} className="m-4 rounded-lg border border-navy-700 py-2 text-xs text-navy-100 hover:bg-navy-800">ログアウト</button>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-2 bg-navy-900 px-4 py-3 text-white lg:bg-navy-900/95">
          <Link href="/" className="lg:hidden">
            <p className="text-[9px] font-bold tracking-[0.2em] text-gold-400">EIGHT SOCIAL COMMAND CENTER</p>
            <p className="text-base font-extrabold leading-tight">0→1LAB SNS戦略編集室</p>
          </Link>
          <p className="hidden text-xs text-navy-100 lg:block">管理者専用 ・ 日時は東京時間（Asia/Tokyo）・ 通貨は円</p>
          <div role="group" aria-label="データの切り替え" className="flex rounded-full bg-navy-800 p-0.5 text-[11px] font-bold">
            <button disabled={pending} onClick={() => switchMode("live")} aria-pressed={mode === "live"} className={`min-h-9 rounded-full px-3 ${mode === "live" ? "bg-gold-500 text-navy-950" : "text-navy-100"}`}>実データ</button>
            <button disabled={pending} onClick={() => switchMode("demo")} aria-pressed={mode === "demo"} className={`min-h-9 rounded-full px-3 ${mode === "demo" ? "bg-orange-500 text-white" : "text-navy-100"}`}>DEMO</button>
          </div>
        </header>
        {mode === "demo" && (
          <div role="status" className="sticky top-[60px] z-20 bg-orange-500 px-4 py-1.5 text-center text-xs font-bold text-white lg:top-[52px]">
            DEMO 表示中：架空のデモデータです。実績ではありません（実データとは別に保存）
          </div>
        )}
        <main className="mx-auto max-w-7xl px-4 py-5">{children}</main>
      </div>

      {/* スマホ：下部ナビ */}
      <nav className="no-print fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-navy-700 bg-navy-900 pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="メインメニュー">
        {NAV.filter((n) => MOBILE.includes(n.href)).map((n) => (
          <Link key={n.href} href={n.href} className={`flex min-h-14 flex-col items-center justify-center text-[10px] font-bold ${isActive(path, n.href) ? "text-gold-400" : "text-navy-100"}`}>
            <span className="text-base" aria-hidden>{n.icon}</span>
            {n.en}
          </Link>
        ))}
        <button onClick={() => setMenu(true)} className="flex min-h-14 flex-col items-center justify-center text-[10px] font-bold text-navy-100" aria-expanded={menu}>
          <span className="text-base" aria-hidden>☰</span>MENU
        </button>
      </nav>
      {menu && (
        <div className="fixed inset-0 z-50 bg-navy-950/60 lg:hidden" onClick={() => setMenu(false)}>
          <div className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-navy-900 p-4 pb-8 text-white" onClick={(e) => e.stopPropagation()}>
            <div className="grid grid-cols-3 gap-2">
              {NAV.map((n) => (
                <Link key={n.href} href={n.href} onClick={() => setMenu(false)} className={`rounded-xl p-3 text-center ${isActive(path, n.href) ? "bg-gold-500 text-navy-950" : "bg-navy-800"}`}>
                  <span className="block text-lg" aria-hidden>{n.icon}</span>
                  <span className="block text-[10px] font-bold tracking-wider">{n.en}</span>
                  <span className="block text-[11px]">{n.ja}</span>
                </Link>
              ))}
            </div>
            <button onClick={logout} className="mt-4 w-full rounded-lg border border-navy-700 py-3 text-sm">ログアウト</button>
          </div>
        </div>
      )}
    </div>
  );
}
