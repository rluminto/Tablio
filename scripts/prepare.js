const { execSync } = require("node:child_process");
const { existsSync } = require("node:fs");

const schemaPath = "apps/api/prisma/schema.prisma";

if (existsSync(schemaPath)) {
  execSync("pnpm db:generate", { stdio: "inherit" });
} else {
  console.log(`Skipping db:generate (missing ${schemaPath})`);
}
