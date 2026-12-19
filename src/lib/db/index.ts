import "server-only";
import { createRepository, openDatabase, resolveDbPath, type Repository } from "./sqlite";

/**
 * Server-only access to the configured data adapter. Only the local SQLite
 * adapter ("local-sqlite", the LOCAL_DEMO path) is implemented in this build.
 */
const g = globalThis as unknown as { __aurelRepo?: Repository };

export class DataAdapterError extends Error {}

export function getRepository(): Repository {
  const adapter = process.env.DATA_ADAPTER || "local-sqlite";
  if (adapter !== "local-sqlite") {
    throw new DataAdapterError(`DATA_ADAPTER "${adapter}" is not implemented in this build; use "local-sqlite".`);
  }
  if (!g.__aurelRepo) {
    g.__aurelRepo = createRepository(openDatabase(resolveDbPath()));
    // A dispatch interrupted by a previous shutdown is reported honestly as unknown.
    g.__aurelRepo.recoverStaleProcessing(60_000);
  }
  return g.__aurelRepo;
}
