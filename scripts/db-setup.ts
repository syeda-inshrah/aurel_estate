/** Create/migrate the local SQLite database and upsert the six seed homes. */
import { createRepository, openDatabase, resolveDbPath } from "../src/lib/db/sqlite";
import "./load-env";

const file = resolveDbPath();
const repo = createRepository(openDatabase(file));
const n = (repo.db.prepare("SELECT COUNT(*) AS n FROM properties").get() as { n: number }).n;
const v = (repo.db.prepare("SELECT MAX(version) AS v FROM schema_migrations").get() as { v: number }).v;
console.log(`Database ready: ${file}\nSchema version: ${v}\nSeeded properties: ${n}\nStored leads: ${repo.stats().leads.total}, viewing requests: ${repo.stats().viewings.total}`);
repo.db.close();
