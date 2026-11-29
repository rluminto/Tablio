import { createReadStream, existsSync, readdirSync, readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const contentTypes: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

export function productionWebApp() {
  const directory = fileURLToPath(new URL("../../web/dist/", import.meta.url));
  const index = readFileSync(join(directory, "index.html"));
  const assetsDirectory = join(directory, "assets");
  const assets = new Set(existsSync(assetsDirectory) ? readdirSync(assetsDirectory) : []);

  return (pathname: string, req: IncomingMessage, res: ServerResponse) => {
    if (req.method !== "GET" && req.method !== "HEAD") return false;
    if (pathname === "/graphql" || pathname === "/health") return false;

    if (pathname.startsWith("/assets/")) {
      const filename = pathname.slice("/assets/".length);
      if (!assets.has(filename)) {
        res.writeHead(404).end();
        return true;
      }
      res.setHeader("Content-Type", contentTypes[extname(filename)] ?? "application/octet-stream");
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      if (req.method === "HEAD") res.end();
      else {
        const stream = createReadStream(join(assetsDirectory, filename));
        stream.on("error", () => res.destroy());
        res.on("close", () => stream.destroy());
        stream.pipe(res);
      }
      return true;
    }

    if (extname(pathname)) {
      res.writeHead(404).end();
      return true;
    }
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(req.method === "HEAD" ? undefined : index);
    return true;
  };
}
