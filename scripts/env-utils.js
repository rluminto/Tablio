const { existsSync, readFileSync } = require("node:fs");
const { resolve } = require("node:path");

function loadEnvFile(path) {
  if (!existsSync(path)) return;

  const text = readFileSync(path, "utf8");
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const match = /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(trimmed);
    if (!match) continue;

    const [, key, rawValue] = match;
    if (process.env[key]) continue;

    process.env[key] = rawValue.replace(/^(['"])(.*)\1$/, "$2");
  }
}

function loadApiEnv() {
  loadEnvFile(resolve("apps/api/.env"));
  loadEnvFile(resolve(".env"));
}

module.exports = { loadApiEnv };
