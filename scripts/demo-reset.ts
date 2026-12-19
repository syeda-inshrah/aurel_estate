/** Owner-only: delete every lead, viewing request, email, automation event and admin session. Homes and admin accounts are kept. */
import "./load-env";
import readline from "node:readline";
import { createRepository, openDatabase, resolveDbPath } from "../src/lib/db/sqlite";

async function main() {
  const file = resolveDbPath();
  if (!process.argv.includes("--yes")) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const a = await new Promise<string>((r) => rl.question(`Delete all demo leads, viewings and emails in ${file}? Type "reset" to confirm: `, r));
    rl.close();
    if (a.trim() !== "reset") return console.log("Cancelled. Nothing was deleted.");
  }
  const repo = createRepository(openDatabase(file));
  const { leads, viewings } = repo.resetDemoData();
  repo.db.exec("VACUUM");
  repo.db.close();
  console.log(`Deleted ${leads} leads and ${viewings} viewing requests, with their emails, automation history and all admin sessions.`);
}
main();
