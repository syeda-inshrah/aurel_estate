import { getPropertyById } from "@/data/properties";
import { guardAdminApi } from "@/lib/auth/api";
import { getRepository } from "@/lib/db";
import { parseLeadFilter, parseViewingFilter } from "@/lib/domain/admin-filters";
import { toCsv } from "@/lib/domain/csv";
import { LEAD_SOURCE_LABELS, LEAD_STATUS_LABELS, VIEWING_STATUS_LABELS } from "@/lib/domain/lead";
import { TIER_LABELS, TIMELINE_LABELS } from "@/lib/domain/qualification";
import { TIME_WINDOWS, type TimeWindow } from "@/lib/domain/viewing";

export const runtime = "nodejs";

/** Demo-only CSV export of leads or viewing requests, honouring the current filters. Cells are formula-escaped. */
export async function GET(req: Request) {
  const g = await guardAdminApi(req, { mutation: false });
  if ("error" in g) return g.error;
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const repo = getRepository();
  let rows: unknown[][];
  let name: string;
  if (sp.type === "viewings") {
    name = "aurel-demo-viewing-requests.csv";
    rows = [
      ["Reference", "Status", "Property ID", "Property", "Name", "Email", "Phone", "Preferred date", "Time window (CT)", "Budget USD", "Created (UTC)"],
      ...repo.listViewings(parseViewingFilter(sp)).map((v) => [
        v.reference, VIEWING_STATUS_LABELS[v.status], v.propertyId, getPropertyById(v.propertyId)?.name ?? "", v.name, v.email, v.phone ?? "",
        v.preferredDate, TIME_WINDOWS[v.timeWindow as TimeWindow] ?? v.timeWindow, v.budgetUsd ?? "", v.createdAt,
      ]),
    ];
  } else {
    name = "aurel-demo-leads.csv";
    rows = [
      ["Reference", "Qualification", "Score", "Status", "Source", "Name", "Email", "Phone", "City", "Type", "Budget USD", "Min bedrooms", "Timeline", "Lifestyle", "Follow-up consent", "Created (UTC)"],
      ...repo.listLeads(parseLeadFilter(sp)).map((l) => [
        l.reference, TIER_LABELS[l.tier], l.score, LEAD_STATUS_LABELS[l.status], LEAD_SOURCE_LABELS[l.source], l.name, l.email, l.phone ?? "",
        l.city ?? "", l.propertyType ?? "", l.budgetUsd ?? "", l.minBedrooms ?? "", l.timeline ? TIMELINE_LABELS[l.timeline] : "", l.lifestyle.join("; "),
        l.marketingConsent && !l.unsubscribedAt ? "Yes" : "No", l.createdAt,
      ]),
    ];
  }
  return new Response(toCsv(rows), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store" },
  });
}
