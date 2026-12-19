import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/LoginForm";
import { BrandLogo } from "@/components/BrandLogo";
import { getAdminSession } from "@/lib/auth/session";
import { getRepository } from "@/lib/db";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function AdminLoginPage() {
  if (await getAdminSession()) redirect("/admin");
  const hasAdmin = getRepository().adminCount() > 0;

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="on-dark hidden flex-col justify-between bg-forest p-12 text-ivory lg:flex">
        <span className="inline-block self-start bg-ivory px-7 py-6">
          <BrandLogo height={110} priority />
        </span>
        <p className="max-w-sm font-display text-4xl leading-tight">Inquiries from the demo, managed in one place.</p>
        <p className="text-sm text-mist">Fictional demo by Axonvia. Admin access is for the site owner only.</p>
      </div>
      <main className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-sm">
          <div className="mb-10 lg:hidden">
            <BrandLogo height={84} />
          </div>
          <h1 className="text-5xl">Admin sign-in</h1>
          {hasAdmin ? (
            <div className="mt-8">
              <LoginForm />
            </div>
          ) : (
            <div className="mt-6 space-y-3 border-l-2 border-bronze bg-white p-5 text-[0.95rem]">
              <p className="font-semibold">No admin account exists yet.</p>
              <p className="text-stone">There is no default password. In the project folder, run:</p>
              <pre className="overflow-x-auto bg-ivory-deep p-3 text-sm">npm run admin:create</pre>
              <p className="text-stone">then reload this page.</p>
            </div>
          )}
          <Link href="/" className="link-quiet mt-10 inline-block text-sm font-semibold text-bronze">
            Back to the public site
          </Link>
        </div>
      </main>
    </div>
  );
}
