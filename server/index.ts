import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import { attachHub } from "./hub.js";

const root = resolve(import.meta.dirname, "../dist");
const types: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".wasm": "application/wasm", ".png": "image/png", ".webp": "image/webp", ".json": "application/json", ".svg": "image/svg+xml",
};
const server = createServer((req, res) => {
  let path = "/";
  try { path = decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname); } catch { /* use the home page */ }
  let file = normalize(join(root, path));
  if (!file.startsWith(root) || !existsSync(file) || statSync(file).isDirectory()) file = join(root, "index.html");
  if (!existsSync(file)) { res.writeHead(404).end("Run npm run build first."); return; }
  res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" });
  createReadStream(file).pipe(res);
});
attachHub(server, "/api/ws");
const port = Number(process.env.PORT ?? 8787);
server.listen(port, () => console.log(`Server ready on http://localhost:${port}`));
