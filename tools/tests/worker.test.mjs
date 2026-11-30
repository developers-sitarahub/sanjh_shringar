// Checks the clean-URL worker (server/entry.mjs) routes each address to the right page.
import { pathToFileURL } from "node:url";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const worker = (await import(pathToFileURL(resolve(here, "../../server/entry.mjs")).href)).default;
const title = (html) => (html.match(/<title>([^<]*)/) || [])[1] || "";
let failed = 0;
const check = async (path, status, titlePart, msg) => {
  const res = await worker.fetch(new Request("https://example.test" + path));
  const ok = res.status === status && title(await res.text()).includes(titlePart);
  console.log((ok ? "ok  - " : "FAIL: ") + msg);
  if (!ok) failed++;
};
await check("/shop", 200, "Shop", "/shop serves the shop page");
await check("/shop?c=under-3k", 200, "Shop", "query strings are kept on /shop");
await check("/shop/", 200, "Shop", "trailing slash is tolerated");
await check("/product?p=maroon-floral-lehenga", 200, "Product", "/product serves the product page");
await check("/about", 200, "Our Story", "/about serves Our Story");
await check("/contact", 200, "Contact", "/contact serves Contact");
await check("/policies", 200, "Shipping", "/policies serves Policies");
await check("/no-such-page", 404, "not found", "unknown addresses get a 404 page");
// /reel-cover/<id> passes the cover through from Instagram (fetch is stubbed here)
const img = new Uint8Array([255, 216, 255]);
let asked = "";
const fakeFetch = async (u) => { asked = u; return new Response(img, { status: 200, headers: { "Content-Type": "image/jpeg" } }); };
let r = await worker.fetch(new Request("https://example.test/reel-cover/DeG7mGTqC60"), {}, {}, fakeFetch);
let ok = r.status === 200 && r.headers.get("content-type") === "image/jpeg" && asked === "https://www.instagram.com/p/DeG7mGTqC60/media/?size=l" && (await r.arrayBuffer()).byteLength === 3;
console.log((ok ? "ok  - " : "FAIL: ") + "/reel-cover/<id> passes the reel's cover through from Instagram"); if (!ok) failed++;
r = await worker.fetch(new Request("https://example.test/reel-cover/DeG7mGTqC60"), {}, {}, async () => new Response("<html>", { status: 200, headers: { "Content-Type": "text/html" } }));
ok = r.status === 404;
console.log((ok ? "ok  - " : "FAIL: ") + "a reel with no cover gives 404, so the card shows its plain background"); if (!ok) failed++;
r = await worker.fetch(new Request("https://example.test/reel-cover/../etc"), {}, {}, fakeFetch);
ok = r.status === 404;
console.log((ok ? "ok  - " : "FAIL: ") + "only real reel ids are fetched"); if (!ok) failed++;
if (failed) process.exitCode = 1;
