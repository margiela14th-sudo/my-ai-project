import { authConfigured } from "@/lib/auth/session";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  const configured = authConfigured();
  return (
    <div className="flex min-h-dvh items-center justify-center bg-navy-900 px-4">
      <div className="w-full max-w-sm">
        <p className="text-center text-[10px] font-bold tracking-[0.3em] text-gold-400">EIGHT SOCIAL COMMAND CENTER</p>
        <h1 className="mt-2 text-center text-2xl font-extrabold text-white">0→1LAB SNS戦略編集室</h1>
        <p className="mb-6 text-center text-xs text-navy-100">Ver.1.0 ・ 管理者専用</p>
        <div className="rounded-2xl bg-white p-5">
          {configured ? (
            <LoginForm />
          ) : (
            <div className="text-sm text-navy-800">
              <p className="font-bold">設定待ち：管理者パスワードが未設定です</p>
              <p className="mt-2 leading-relaxed">
                サーバーの <code>.env.local</code> に <code>ADMIN_PASSWORD_HASH</code> と <code>SESSION_SECRET</code> を設定してから再起動してください（README の「はじめかた」）。
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
