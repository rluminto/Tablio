const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const includeDeps = process.argv.includes("--deps");

const targets = [
  "apps/api/dist",
  "apps/web/dist",
  "apps/worker/dist",
  "packages/shared/dist",
  "apps/web/playwright-report",
  "apps/web/test-results",
  "apps/api/dev-server.log",
  "apps/web/vite-dev.log",
  "apps/web/vite-dev.err.log",
  "apps/worker/dev-server.log",
  "current_api_test.txt",
];

if (includeDeps) {
  targets.push(
    "node_modules",
    "apps/api/node_modules",
    "apps/web/node_modules",
    "apps/worker/node_modules",
    "packages/shared/node_modules",
  );
}

function removeTarget(relativePath) {
  const absolutePath = path.resolve(root, relativePath);
  const relativeToRoot = path.relative(root, absolutePath);
  if (relativeToRoot.startsWith("..") || path.isAbsolute(relativeToRoot)) {
    throw new Error(`Refusing to clean outside project root: ${relativePath}`);
  }

  if (!fs.existsSync(absolutePath)) return;
  fs.rmSync(absolutePath, { recursive: true, force: true });
  console.log(`removed ${relativePath}`);
}

for (const target of targets) {
  removeTarget(target);
}
