import { Shell } from "@/components/Shell";
import { getMode, requireAdmin } from "@/lib/server";

export const dynamic = "force-dynamic";

export default async function MainLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const mode = await getMode();
  return <Shell mode={mode}>{children}</Shell>;
}
