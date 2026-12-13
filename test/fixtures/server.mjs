// The pages of the smoke tests: one product page, fast on 127.0.0.1 (production) and slow on localhost
// (the preview of a pull request), whose image arrives 800 ms later, far beyond the threshold of LCP.
import { createServer } from "node:http";
import { readFileSync } from "node:fs";

const png = readFileSync(new URL("./hero.png", import.meta.url));
const port = Number(process.argv[2] ?? 8080);
const page = (img) => `<!DOCTYPE html><html><head><title>Product</title></head><body><h1>Product</h1><img src="${img}" width="600" height="400" alt="Product photo"></body></html>`;

createServer((req, res) => {
  const path = req.url.split("?")[0];
  const slow = req.headers.host?.startsWith("localhost");
  if (path === "/" || path === "/product") return res.writeHead(200, { "Content-Type": "text/html" }).end(page(slow ? "/hero.png?slow" : "/hero.png"));
  if (path === "/hero.png") return setTimeout(() => res.writeHead(200, { "Content-Type": "image/png", "Cache-Control": "no-store" }).end(png), req.url.includes("slow") ? 800 : 0);
  res.writeHead(404).end();
}).listen(port, "127.0.0.1");
