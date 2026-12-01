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

// POST /api/google-login (Google and Wix are stubbed; the key is a fake server setting)
const GID = "299467968136-ttr1i3rtkc15dvjohh0r9mib1u8n9p10.apps.googleusercontent.com";
const gl = (body, env, google, members = []) => {
  const calls = [];
  const f = async (u, o = {}) => {
    calls.push({ u, o });
    const j = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "Content-Type": "application/json" } });
    if (u.startsWith("https://oauth2.googleapis.com/tokeninfo")) return j(google, google.aud ? 200 : 400);
    if (u.startsWith("https://openidconnect.googleapis.com")) return j({ given_name: "Asha", family_name: "Rao" });
    if (u.endsWith("/members/v1/members/query")) return j({ members });
    if (u.endsWith("/members/v1/members")) return j({ member: { id: "new-member" } });
    if (u.endsWith("/oauth2/token")) return JSON.parse(o.body).grantType === "anonymous" ? j({ access_token: "VIS" }) : j({ access_token: "MEM", refresh_token: "REF", expires_in: 14400 });
    return j({}, 404);
  };
  const req = new Request("https://example.test/api/google-login", { method: "POST", body: JSON.stringify(body) });
  return worker.fetch(req, env, {}, f).then(async (res) => ({ res, data: await res.json(), calls }));
};
const KEY = { SS_WIX_MEMBERS_KEY: "test-key" };
for (const [env, want] of [[{}, false], [KEY, true]]) {
  const res = await worker.fetch(new Request("https://example.test/api/google-login"), env, {}, async () => new Response("{}"));
  const d = await res.json();
  ok = res.status === 200 && d.ready === want && Object.keys(d).length === 1;
  console.log((ok ? "ok  - " : "FAIL: ") + "GET /api/google-login says ready=" + want + " (and nothing else)"); if (!ok) failed++;
}
const good = { aud: GID, email: "Asha@Example.com", email_verified: "true" };
let g = await gl({ accessToken: "t" }, {}, good);
ok = g.res.status === 503;
console.log((ok ? "ok  - " : "FAIL: ") + "google-login says 'not set up' without the server key"); if (!ok) failed++;
g = await gl({ accessToken: "t" }, KEY, Object.assign({}, good, { aud: "someone-elses-app" }));
ok = g.res.status === 401 && !g.calls.some((c) => c.u.includes("wixapis"));
console.log((ok ? "ok  - " : "FAIL: ") + "google-login refuses tokens made for another Google app"); if (!ok) failed++;
g = await gl({ accessToken: "t" }, KEY, Object.assign({}, good, { email_verified: "false" }));
ok = g.res.status === 401;
console.log((ok ? "ok  - " : "FAIL: ") + "google-login refuses unverified Google emails"); if (!ok) failed++;
g = await gl({ accessToken: "t" }, KEY, good, [{ id: "m1", status: "APPROVED" }]);
const tok = g.calls.find((c) => c.u.endsWith("/oauth2/token") && JSON.parse(c.o.body).member_id);
ok = g.res.status === 200 && g.data.access_token === "MEM" && tok && JSON.parse(tok.o.body).member_id === "m1" && tok.o.headers.Authorization === "VIS,test-key"
  && JSON.parse(g.calls.find((c) => c.u.endsWith("/members/query")).o.body).query.filter.loginEmail === "asha@example.com" && !JSON.stringify(g.data).includes("test-key");
console.log((ok ? "ok  - " : "FAIL: ") + "google-login logs in the existing member with that email"); if (!ok) failed++;
g = await gl({ accessToken: "t" }, KEY, good, []);
const made = g.calls.find((c) => c.u.endsWith("/members/v1/members"));
ok = g.res.status === 200 && made && JSON.parse(made.o.body).member.contact.firstName === "Asha";
console.log((ok ? "ok  - " : "FAIL: ") + "google-login creates a member for a new customer"); if (!ok) failed++;
if (failed) process.exitCode = 1;
