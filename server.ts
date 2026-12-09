// Tiny static server for Pixel Cat. Run: bun server.ts  (http://localhost:5173)
import { join, normalize, sep } from "node:path";

const ROOT = import.meta.dir;
const PORT = Number(process.env.PORT) || 5173;

const server = Bun.serve({
  port: PORT,
  hostname: "127.0.0.1",
  async fetch(req) {
    let path: string;
    try {
      path = decodeURIComponent(new URL(req.url).pathname);
    } catch {
      return new Response("Bad request", { status: 400 });
    }
    if (path.endsWith("/")) path += "index.html";
    const rel = normalize(path).replace(/^[\\/]+/, "");
    const parts = rel.split(sep);
    const low = rel.toLowerCase(); // Windows paths are case-insensitive: whitelist on the lowercased path
    if (rel.includes("..") || rel.includes("\0") || parts.some((p) => p.startsWith(".")) ||
        !(low === "index.html" || low.startsWith("src" + sep) || low.startsWith("assets" + sep))) {
      return new Response("Not found", { status: 404 });
    }
    const file = Bun.file(join(ROOT, rel));
    if (!(await file.exists())) return new Response("Not found", { status: 404 });
    return new Response(file, { headers: { "Cache-Control": "no-cache" } });
  },
});

console.log("Pixel Cat running at http://localhost:" + server.port);
