import Link from "next/link";
import { AdminNav } from "@/components/admin/AdminNav";
import { LogoutButton } from "@/components/admin/LogoutButton";
import { Wordmark } from "@/components/Wordmark";
import { requireAdminPage } from "@/lib/auth/session";
import { getRepository } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function ProtectedAdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requireAdminPage();
  const st = getRepository().stats();
  const failures = (st.jobs.byState.failed ?? 0) + (st.jobs.byState.unknown ?? 0) + (st.emails.byState.failed ?? 0) + (st.emails.byState.unknown ?? 0);
  return (
    <>
      <header className="on-dark bg-forest text-ivory">
        <div className="container-page flex min-h-[4.5rem] flex-wrap items-center justify-between gap-4 py-3">
          <div className="flex items-center gap-5">
            <Link href="/admin">
              <Wordmark />
              <span className="sr-only">, dashboard overview</span>
            </Link>
            <span className="hidden border-l border-white/20 pl-5 text-sm text-mist sm:inline">Demo admin</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="hidden text-sm text-mist md:inline">Signed in as {session.email}</span>
            <LogoutButton />
          </div>
        </div>
      </header>
      <AdminNav failures={failures} />
      <main id="main" className="container-page py-10 md:py-14">
        {children}
      </main>
    </>
  );
}
