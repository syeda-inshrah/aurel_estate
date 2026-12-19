/** Run the buyer follow-up check once from the command line (same logic as the n8n schedule and the dashboard button). */
import "./load-env";
import { createRepository, openDatabase, resolveDbPath } from "../src/lib/db/sqlite";
import { runFollowUps } from "../src/lib/leads/follow-ups";

async function main() {
  const repo = createRepository(openDatabase(resolveDbPath()));
  const r = await runFollowUps(repo, "cli");
  console.log(`${r.queued} follow-up reminder${r.queued === 1 ? "" : "s"} queued and dispatched with the configured transport.`);
  repo.db.close();
}
main();
