import { describe } from "vitest";

const databaseTestsEnabled =
  process.env.RUN_DB_TESTS === "true" ||
  process.env.npm_lifecycle_event === "test:db";

export function describeWithDatabase(name: string, factory: () => void): void {
  const runner = databaseTestsEnabled ? describe : describe.skip;
  runner(name, factory);
}
