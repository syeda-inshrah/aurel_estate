const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const num = new Intl.NumberFormat("en-US");

export const formatUsd = (n: number) => usd.format(n);
export const formatNumber = (n: number) => num.format(n);

/** Compact price, e.g. $1.15M / $875K, used only where space is tight. */
export function formatUsdShort(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 2).replace(/\.?0+$/, "")}M`;
  if (n >= 1_000) return `$${Math.round(n / 1_000)}K`;
  return usd.format(n);
}

export const TEXAS_TZ = "America/Chicago";

/** Today's calendar date (YYYY-MM-DD) in Texas / Central time. */
export function todayInTexas(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TEXAS_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/** Long human date for a YYYY-MM-DD string, independent of the viewer's timezone. */
export function formatIsoDateLong(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long", year: "numeric", month: "long", day: "numeric" }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}

export function formatTimestamp(iso: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: TEXAS_TZ, dateStyle: "medium", timeStyle: "short" }).format(new Date(iso)) + " CT";
}
