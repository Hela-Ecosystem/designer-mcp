import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = new URL("../../", import.meta.url);
// A fixed allowlist, no directory listing or general-purpose filesystem serving.
const files = new Map([
  ["/", ["examples/pointer-intent/index.html", "text/html"]],
  ["/examples/pointer-intent/index.html", ["examples/pointer-intent/index.html", "text/html"]],
  ["/examples/pointer-intent/style.css", ["examples/pointer-intent/style.css", "text/css"]],
  ["/examples/pointer-intent/dist/demo.js", ["examples/pointer-intent/dist/demo.js", "text/javascript"]],
  ["/examples/pointer-intent/dist/intent.js", ["examples/pointer-intent/dist/intent.js", "text/javascript"]],
  ["/node_modules/react/umd/react.development.js", ["node_modules/react/umd/react.development.js", "text/javascript"]],
  ["/node_modules/react-dom/umd/react-dom.development.js", ["node_modules/react-dom/umd/react-dom.development.js", "text/javascript"]],
]);

export function demoServer() {
  return createServer(async (req, res) => {
    let pathname;
    try { pathname = new URL(req.url ?? "/", "http://localhost").pathname; }
    catch { res.writeHead(400).end(); return; }
    const entry = files.get(pathname);
    // Root-relative redirect preserves relative module and CSS paths.
    if (req.url === "/") { res.writeHead(302, { location: "/examples/pointer-intent/index.html" }).end(); return; }
    if (req.method !== "GET" || !entry) { res.writeHead(404).end(); return; }
    try {
      const data = await readFile(new URL(entry[0], root));
      res.writeHead(200, { "content-type": entry[1], "cache-control": "no-store" }).end(data);
    } catch { res.writeHead(404).end(); }
  });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  demoServer().listen(4173, "127.0.0.1", () => console.log("Demo: http://127.0.0.1:4173"));
}
