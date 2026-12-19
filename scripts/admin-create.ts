/**
 * Create or update the local demo admin (bcrypt-hashed). There is no default
 * password and no public registration.
 *
 *   npm run admin:create                       # interactive, password hidden
 *   ADMIN_EMAIL=.. ADMIN_PASSWORD=.. npm run admin:create   # non-interactive (CI/tests)
 */
import "./load-env";
import readline from "node:readline";
import { hashPassword, validatePasswordStrength } from "../src/lib/auth/password";
import { createRepository, openDatabase, resolveDbPath } from "../src/lib/db/sqlite";

function ask(question: string, hidden = false): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      const out = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
      out._writeToOutput = (s: string) => {
        if (s.includes(question)) out.output.write(s);
        else if (s === "\r\n" || s === "\n") out.output.write(s);
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer);
    });
  });
}

async function main() {
  let email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  let password = process.env.ADMIN_PASSWORD;
  if (!email) email = (await ask("Admin email: ")).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("That email address is not valid.");
  if (!password) {
    password = await ask("Password (min 12 characters, hidden): ", true);
    const again = await ask("Repeat password: ", true);
    if (password !== again) throw new Error("Passwords do not match.");
  }
  const problem = validatePasswordStrength(password);
  if (problem) throw new Error(problem);

  const repo = createRepository(openDatabase(resolveDbPath()));
  repo.upsertAdmin(email, await hashPassword(password));
  repo.db.close();
  console.log(`Admin ready: ${email}. Sign in at /admin/login. Existing sessions for this admin were revoked.`);
}

main().catch((e) => {
  console.error(`Could not create admin: ${(e as Error).message}`);
  process.exit(1);
});
