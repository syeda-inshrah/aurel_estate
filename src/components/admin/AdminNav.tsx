"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/leads", label: "Leads" },
  { href: "/admin/viewings", label: "Viewings" },
  { href: "/admin/emails", label: "Emails" },
  { href: "/admin/automation", label: "Automation" },
];

export function AdminNav({ failures }: { failures: number }) {
  const path = usePathname();
  const active = (href: string) => (href === "/admin" ? path === "/admin" : path === href || path.startsWith(href + "/"));
  return (
    <nav aria-label="Dashboard" className="border-b border-line bg-white">
      <ul className="container-page flex gap-1 overflow-x-auto">
        {ITEMS.map((i) => (
          <li key={i.href}>
            <Link
              href={i.href}
              aria-current={active(i.href) ? "page" : undefined}
              className={`flex min-h-12 items-center gap-2 whitespace-nowrap border-b-2 px-3 text-[0.95rem] ${active(i.href) ? "border-forest font-semibold text-forest" : "border-transparent text-stone hover:text-forest"}`}
            >
              {i.label}
              {i.href === "/admin/automation" && failures > 0 && (
                <span className="bg-error px-1.5 text-xs font-semibold text-white">
                  {failures}
                  <span className="sr-only"> failed</span>
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
