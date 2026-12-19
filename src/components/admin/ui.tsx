import Link from "next/link";
import type { ModeLine } from "@/lib/automation/describe";

export function PageHeader({ title, intro, actions }: { title: string; intro?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-5xl">{title}</h1>
        {intro && <p className="mt-2 max-w-2xl text-stone">{intro}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </div>
  );
}

export function StatTiles({ label, tiles }: { label: string; tiles: { label: string; value: number; href?: string; tone?: "alert" }[] }) {
  return (
    <ul className={`grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-3 ${tiles.length >= 5 ? "lg:grid-cols-5" : tiles.length === 4 ? "lg:grid-cols-4" : ""}`} aria-label={label}>
      {tiles.map((t) => {
        const body = (
          <>
            <span className="block text-sm text-stone">{t.label}</span>
            <span className={`mt-1 block font-display text-5xl leading-none ${t.tone === "alert" && t.value > 0 ? "text-error" : "text-forest"}`}>{t.value}</span>
          </>
        );
        return (
          <li key={t.label} className="bg-white">
            {t.href ? (
              <Link href={t.href} className="block p-5 hover:bg-ivory">
                {body}
              </Link>
            ) : (
              <div className="p-5">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export interface FilterField {
  name: string;
  label: string;
  options?: { value: string; label: string }[];
  value: string;
}

/** A plain GET form: filters live in the URL, so they are shareable and work without JavaScript. */
export function FilterForm({ action, fields, search, label }: { action: string; fields: FilterField[]; search?: { value: string; label: string }; label: string }) {
  const active = fields.some((f) => f.value) || Boolean(search?.value);
  return (
    <form method="get" action={action} role="search" aria-label={label} className="mt-8 flex flex-col gap-4 border-y border-line py-5 lg:flex-row lg:items-end">
      {fields.map((f) => (
        <div key={f.name} className="lg:w-48">
          <label htmlFor={`f-${f.name}`} className="field-label">
            {f.label}
          </label>
          <select id={`f-${f.name}`} name={f.name} defaultValue={f.value} className="field">
            <option value="">All</option>
            {f.options!.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      ))}
      {search && (
        <div className="flex-1">
          <label htmlFor="f-q" className="field-label">
            {search.label}
          </label>
          <input id="f-q" name="q" type="search" defaultValue={search.value} maxLength={80} className="field" />
        </div>
      )}
      <div className="flex gap-3">
        <button type="submit" className="btn btn-primary">
          Apply
        </button>
        {active && (
          <Link href={action} className="btn btn-outline">
            Clear
          </Link>
        )}
      </div>
    </form>
  );
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mt-4 border border-line bg-white p-8">
      <p className="font-display text-3xl">{title}</p>
      {children && <p className="mt-2 text-stone">{children}</p>}
    </div>
  );
}

export function ModeBanner({ lines }: { lines: ModeLine[] }) {
  return (
    <ul className="grid gap-3 md:grid-cols-2" aria-label="What is live and what is simulated">
      {lines.map((l) => (
        <li key={l.area} className={`border-l-2 bg-white px-5 py-4 ${l.status === "misconfigured" ? "border-error" : l.status === "live" ? "border-forest" : "border-bronze"}`}>
          <p className="font-semibold">
            {l.title}
            <span className="ml-2 text-sm font-normal text-stone">{l.status === "live" ? "Live" : l.status === "simulated" ? "Simulated" : "Needs setup"}</span>
          </p>
          <p className="text-sm text-stone">{l.detail}</p>
        </li>
      ))}
    </ul>
  );
}

export function Section({ id, title, children, actions }: { id: string; title: string; children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-12 min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id={id} className="text-3xl">
          {title}
        </h2>
        {actions}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export const tableWrap = "overflow-x-auto border border-line bg-white";
export const th = "px-4 py-3 font-semibold";
export const td = "px-4 py-3";
