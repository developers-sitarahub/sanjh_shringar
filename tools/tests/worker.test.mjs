// Checks the clean-URL worker (server/entry.mjs) routes each address to the right page.
import { pathToFileURL } from "node:url";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const worker = (await import(pathToFileURL(resolve(here, "../../server/entry.mjs")).href)).default;
const title = (html) => (html.match(/<title>([^<]*)/) || [])[1] || "";
let failed = 0;
// Stands in for Wix: every product lookup says "not found" (the SEO tests below give real answers)
const noWix = async (u) => new Response(JSON.stringify(u.endsWith("/oauth2/token") ? { access_token: "VIS", expires_in: 14400 } : {}), { status: u.endsWith("/oauth2/token") ? 200 : 404 });
const check = async (path, status, titlePart, msg) => {
  const res = await worker.fetch(new Request("https://example.test" + path), {}, {}, noWix);
  const ok = res.status === status && title(await res.text()).includes(titlePart);
  console.log((ok ? "ok  - " : "FAIL: ") + msg);
  if (!ok) failed++;
};
await check("/shop", 200, "Shop", "/shop serves the shop page");
await check("/shop?c=no-such-collection", 200, "Shop", "query strings are kept on /shop");
await check("/shop/", 200, "Shop", "trailing slash is tolerated");
await check("/product", 200, "Product", "/product serves the product page");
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

// ---------- SEO: per-product tags written from Wix Stores (Wix is stubbed) ----------
const say = (cond, msg) => { console.log((cond ? "ok  - " : "FAIL: ") + msg); if (!cond) failed++; };
const tag = (html, re) => ((html.match(re) || [])[1] || "").replace(/&amp;/g, "&");   // attribute text, decoded
const ldOf = (html) => [...html.matchAll(/<script type="application\/ld\+json">([^<]*)<\/script>/g)].map((m) => JSON.parse(m[1]));
const PRODUCT = {
  id: "p1", slug: "black-embroidery-cocktail-fit", name: "Black Embroidery Cocktail Fit", visible: true, currency: "INR",
  updatedDate: "2026-12-02T07:15:35.935Z",
  plainDescription: "<p>Black, embroidered &amp; effortlessly glamorous: the cocktail-night look.</p><p><span style=\"font-weight: 700\">Care</span><br>Dry clean only.</p>",
  actualPriceRange: { minValue: { amount: "13995.00" } }, inventory: { availabilityStatus: "IN_STOCK" }, brand: { name: "Sanjh Shringar" },
  media: { main: { id: "a36d79_main~mv2.png" }, itemsInfo: { items: [{ id: "a36d79_main~mv2.png" }, { id: "a36d79_back~mv2.jpg" }] } },
};
const wixStub = (products, opts = {}) => {
  const calls = [];
  const f = async (u, o = {}) => {
    calls.push(u);
    const j = (d, st = 200) => new Response(JSON.stringify(d), { status: st, headers: { "Content-Type": "application/json" } });
    if (u.endsWith("/oauth2/token")) return j({ access_token: "VIS", expires_in: 14400 });
    if (opts.down) return j({}, 500);
    const slug = (u.match(/\/products\/slug\/([^?]+)/) || [])[1];
    if (slug) { const p = products.find((x) => x.slug === decodeURIComponent(slug)); return p ? j({ product: p }) : j({}, 404); }
    if (u.endsWith("/products/search")) return j({ products, pagingMetadata: { hasNext: false } });
    return j({}, 404);
  };
  return { f, calls };
};
const get = async (path, f) => { const r = await worker.fetch(new Request("https://example.test" + path), {}, {}, f); return { status: r.status, type: r.headers.get("content-type"), html: await r.text() }; };

let w = wixStub([PRODUCT]);
let pg = await get("/product?p=black-embroidery-cocktail-fit", w.f);
const PURL = "https://www.sanjhshringar.com/product?p=black-embroidery-cocktail-fit";
say(pg.status === 200 && title(pg.html) === "Black Embroidery Cocktail Fit | Sanjh Shringar", "a product page gets the product's own title");
const desc = tag(pg.html, /<meta name="description" content="([^"]*)"/) || "";
say(desc.startsWith("Black, embroidered & effortlessly glamorous") && desc.includes("₹13,995, made to your measurements") && !desc.includes("Dry clean") && desc.length <= 175,
  "its description comes from the product's intro, with the price (not the Care notes)");
say(tag(pg.html, /<meta name="robots" content="([^"]*)"/).startsWith("index, follow"), "a live product is indexable");
say(tag(pg.html, /<link rel="canonical" href="([^"]*)"/) === PURL && tag(pg.html, /<meta property="og:url" content="([^"]*)"/) === PURL, "canonical and share address are the product's clean address");
say(tag(pg.html, /<meta property="og:image" content="([^"]*)"/) === "https://static.wixstatic.com/media/a36d79_main~mv2.png/v1/fill/w_1200,h_1600,al_t,q_85/a36d79_main~mv2.jpg", "the share picture is the product's main photo");
let ld = ldOf(pg.html)[0];
const prod = ld && ld["@graph"].find((x) => x["@type"] === "Product");
say(prod && prod.offers.price === "13995.00" && prod.offers.priceCurrency === "INR" && prod.offers.availability === "https://schema.org/InStock" && prod.image.length === 2 && prod.brand.name === "Sanjh Shringar",
  "Google product data has price, stock, photos and brand");
say(ld["@graph"].some((x) => x["@type"] === "BreadcrumbList"), "Google gets the breadcrumb trail");
say((pg.html.match(/<title>/g) || []).length === 1 && !pg.html.includes("{{"), "the page keeps exactly one title and no template gaps");
const before = w.calls.length;
await get("/product?p=black-embroidery-cocktail-fit", w.f);
say(w.calls.length === before, "the product's tags are reused for a few minutes (Wix isn't asked again)");

w = wixStub([Object.assign({}, PRODUCT, { slug: "sold-out-one", inventory: { availabilityStatus: "OUT_OF_STOCK" }, name: "Price $& <Test>" })]);
pg = await get("/product?p=sold-out-one", w.f);
ld = ldOf(pg.html)[0];
say(pg.status === 200 && ld["@graph"][0].offers.availability === "https://schema.org/OutOfStock", "a sold-out product says OutOfStock");
say(title(pg.html) === "Price $&amp; &lt;Test&gt; | Sanjh Shringar" && !/<Test>/.test(pg.html.split("</head>")[0].replace(/<script[\s\S]*?<\/script>/g, "")), "product names are escaped in the page head");

pg = await get("/product?p=deleted-piece", wixStub([PRODUCT]).f);
say(pg.status === 404 && tag(pg.html, /<meta name="robots" content="([^"]*)"/).startsWith("noindex"), "a removed product answers 404 and noindex");
pg = await get("/product?p=hidden-one", wixStub([Object.assign({}, PRODUCT, { slug: "hidden-one", visible: false })]).f);
say(pg.status === 404, "a hidden product answers 404");
pg = await get("/product?p=wix-is-down", wixStub([], { down: true }).f);
say(pg.status === 200 && tag(pg.html, /<meta name="robots" content="([^"]*)"/).startsWith("index") && tag(pg.html, /<link rel="canonical" href="([^"]*)"/) === "https://www.sanjhshringar.com/product?p=wix-is-down",
  "if Wix doesn't answer, the product stays indexable at its own address");
pg = await get("/product", wixStub([PRODUCT]).f);
say(tag(pg.html, /<meta name="robots" content="([^"]*)"/).startsWith("noindex"), "/product with no product stays noindex");

pg = await get("/shop?c=bridal", noWix);
say(title(pg.html) === "Bridal Lehengas, Made to Measure | Sanjh Shringar" && tag(pg.html, /<link rel="canonical" href="([^"]*)"/) === "https://www.sanjhshringar.com/shop?c=bridal", "collection pages get a search title and their own canonical");
pg = await get("/shop?c=under-3k", noWix);
say(title(pg.html) === "Lehengas Under ₹3,000 | Sanjh Shringar" && (tag(pg.html, /<meta name="description" content="([^"]*)"/) || "").startsWith("Embroidered lehengas"), "collection descriptions come from the collection's intro");
pg = await get("/shop", noWix);
say(tag(pg.html, /<link rel="canonical" href="([^"]*)"/) === "https://www.sanjhshringar.com/shop", "plain /shop keeps its own canonical");
pg = await get("/", noWix);
say(ldOf(pg.html).some((d) => JSON.stringify(d).includes('"Organization"')) && tag(pg.html, /<link rel="canonical" href="([^"]*)"/) === "https://www.sanjhshringar.com/", "the homepage names the shop for Google");
pg = await get("/account", noWix);
say(tag(pg.html, /<meta name="robots" content="([^"]*)"/).startsWith("noindex"), "account pages stay out of search");

// A product sold in colours: Google gets a ProductGroup with one variant per colour + size
const COLOURED = Object.assign({}, PRODUCT, { id: "pc", slug: "coloured-lehenga", name: "Coloured Lehenga",
  options: [
    { id: "sz", name: "Size", optionRenderType: "TEXT_CHOICES", choicesSettings: { choices: [{ choiceId: "m", name: "M" }, { choiceId: "l", name: "L" }] } },
    { id: "co", name: "Colour", optionRenderType: "SWATCH_CHOICES", choicesSettings: { choices: [
      { choiceId: "em", name: "Emerald", colorCode: "#1F5E4A", linkedMedia: [{ id: "a36d79_back~mv2.jpg" }] },
      { choiceId: "ma", name: "Maroon", colorCode: "#6E1B2B", linkedMedia: [] }] } }],
  variantsInfo: { variants: [
    { id: "v1", sku: "SS-1", choices: [{ optionChoiceIds: { optionId: "sz", choiceId: "m" } }, { optionChoiceIds: { optionId: "co", choiceId: "em" } }], price: { actualPrice: { amount: "15000.00" } }, inventoryStatus: { inStock: true } },
    { id: "v2", choices: [{ optionChoiceIds: { optionId: "sz", choiceId: "l" } }, { optionChoiceIds: { optionId: "co", choiceId: "em" } }], price: { actualPrice: { amount: "15000.00" } }, inventoryStatus: { inStock: false } },
    { id: "v3", choices: [{ optionChoiceIds: { optionId: "sz", choiceId: "m" } }, { optionChoiceIds: { optionId: "co", choiceId: "ma" } }], price: { actualPrice: { amount: "14000.00" } }, inventoryStatus: { inStock: true } }] } });
pg = await get("/product?p=coloured-lehenga", wixStub([COLOURED]).f);
const grp = ldOf(pg.html)[0]["@graph"][0];
const CURL = "https://www.sanjhshringar.com/product?p=coloured-lehenga";
say(grp["@type"] === "ProductGroup" && grp.productGroupID === "pc" && grp.variesBy.join() === "https://schema.org/color,https://schema.org/size" && grp.hasVariant.length === 3,
  "a product sold in colours is a ProductGroup varying by colour and size");
const [emM, emL, maM] = grp.hasVariant;
say(emM.color === "Emerald" && emM.size === "M" && emM.sku === "SS-1" && emM.name === "Coloured Lehenga – M / Emerald" && emM.offers.price === "15000.00",
  "each variant names its colour, size, SKU and price");
say(emM.offers.availability.endsWith("InStock") && emL.offers.availability.endsWith("OutOfStock"), "a size sold out in one colour is OutOfStock only for that colour");
say(emM.url === CURL + "&colour=Emerald&size=M" && emM.offers.url === emM.url, "each variant links to its colour page with the size picked");
say(emM.image.includes("a36d79_back~mv2") && maM.image.includes("a36d79_main~mv2"), "a variant's photo is its colour's first photo (or the main photo)");
say(tag(pg.html, /<link rel="canonical" href="([^"]*)"/) === CURL, "all colours share the product's one canonical address");
// Each colour has its own page: title, description, canonical, price, stock and photo for that colour
let cw = wixStub([COLOURED]);
pg = await get("/product?p=coloured-lehenga&colour=Emerald", cw.f);
const EURL = CURL + "&colour=Emerald";
say(pg.status === 200 && title(pg.html) === "Coloured Lehenga – Emerald | Sanjh Shringar", "a colour page has the colour in its title");
say(tag(pg.html, /<link rel="canonical" href="([^"]*)"/) === EURL && tag(pg.html, /<meta property="og:url" content="([^"]*)"/) === EURL, "a colour page is its own canonical address");
const cdesc = tag(pg.html, /<meta name="description" content="([^"]*)"/) || "";
say(cdesc.startsWith("Coloured Lehenga in Emerald. Black, embroidered") && cdesc.includes("₹15,000, made"), "its description names the colour, with that colour's price");
say(tag(pg.html, /<meta property="og:image" content="([^"]*)"/).includes("a36d79_back~mv2"), "its share picture is the colour's own photo");
say(tag(pg.html, /<meta property="product:availability" content="([^"]*)"/) === "in stock", "a colour with any size in stock is in stock");
const crumbsOf = (h) => ldOf(h)[0]["@graph"].find((x) => x["@type"] === "BreadcrumbList").itemListElement.map((x) => x.name).join(" > ");
say(crumbsOf(pg.html) === "Home > Shop > Coloured Lehenga > Emerald", "its breadcrumb ends with the colour");
const before2 = cw.calls.length;
pg = await get("/product?p=coloured-lehenga&color=maroon&size=M", cw.f);
say(cw.calls.length === before2, "colour pages reuse the product already fetched from Wix");
say(title(pg.html) === "Coloured Lehenga – Maroon | Sanjh Shringar" && tag(pg.html, /<link rel="canonical" href="([^"]*)"/) === CURL + "&colour=Maroon"
  && (tag(pg.html, /<meta name="description" content="([^"]*)"/) || "").includes("₹14,000"),
  "?color= and any letter case work, and a colour + size link points at its colour page");
pg = await get("/product?p=coloured-lehenga&colour=Purple", cw.f);
say(title(pg.html) === "Coloured Lehenga | Sanjh Shringar" && tag(pg.html, /<link rel="canonical" href="([^"]*)"/) === CURL, "an unknown colour gets the plain product page");
pg = await get("/product?p=coloured-lehenga&size=M", cw.f);
say(tag(pg.html, /<link rel="canonical" href="([^"]*)"/) === CURL, "a size alone doesn't make a separate page");
const SOLD = Object.assign({}, COLOURED, { slug: "sold-colour", variantsInfo: { variants: COLOURED.variantsInfo.variants.map((v) => Object.assign({}, v, { inventoryStatus: { inStock: !v.choices.some((c) => c.optionChoiceIds.choiceId === "em") } })) } });
pg = await get("/product?p=sold-colour&colour=Emerald", wixStub([SOLD]).f);
say(tag(pg.html, /<meta property="product:availability" content="([^"]*)"/) === "out of stock", "a colour sold out in every size is out of stock on its page");

pg = await get("/product?p=sizes-only", wixStub([Object.assign({}, PRODUCT, { slug: "sizes-only", variantsInfo: COLOURED.variantsInfo, options: [COLOURED.options[0]] })]).f);
say(ldOf(pg.html)[0]["@graph"][0]["@type"] === "Product", "a product with sizes only stays a plain Product");

w = wixStub([PRODUCT, Object.assign({}, PRODUCT, { slug: "a&b", name: "A & B" }), COLOURED]);
pg = await get("/sitemaps/site.xml", w.f);
say(pg.status === 200 && pg.type.startsWith("application/xml") && pg.html.includes("<loc>" + PURL + "</loc><lastmod>2026-12-02</lastmod>")
  && pg.html.includes("<loc>https://www.sanjhshringar.com/shop?c=bridal</loc>") && pg.html.includes("<loc>https://www.sanjhshringar.com/about</loc>")
  && pg.html.includes("product?p=a%26b") && pg.html.includes("<image:title>A &amp; B</image:title>"), "/sitemaps/site.xml lists pages, collections and every product");
say(pg.html.includes("<loc>" + CURL + "</loc>") && pg.html.includes("<loc>" + CURL + "&amp;colour=Emerald</loc>") && pg.html.includes("<loc>" + CURL + "&amp;colour=Maroon</loc>")
  && pg.html.includes("<image:title>Coloured Lehenga – Emerald</image:title>") && !pg.html.includes("size="), "the sitemap lists each colour page too (but no size pages)");
// Google Merchant Center feed: one item per size (and colour), read live from Wix
pg = await get("/feeds/google-products.xml", wixStub([PRODUCT], { down: true }).f);
say(pg.status === 503, "the product feed says 'try later' when Wix is down (Merchant Center keeps yesterday's products)");
const SALE = Object.assign({}, PRODUCT, { id: "ps", slug: "teal-bloom-lehenga", name: "Teal Bloom Lehenga",
  options: [
    { id: "sz", name: "Size", choicesSettings: { choices: [{ choiceId: "s", name: "S" }, { choiceId: "m", name: "M" }] } },
    { id: "sl", name: "Sleeves", choicesSettings: { choices: [{ choiceId: "f", name: "Full" }] } }],
  variantsInfo: { variants: [
    { id: "t1", sku: "SS-T-1", choices: [{ optionChoiceIds: { optionId: "sz", choiceId: "s" } }, { optionChoiceIds: { optionId: "sl", choiceId: "f" } }],
      price: { actualPrice: { amount: "2999.00" }, compareAtPrice: { amount: "5000.00" } }, inventoryStatus: { inStock: true } },
    { id: "t2", sku: "SS-T-1", choices: [{ optionChoiceIds: { optionId: "sz", choiceId: "m" } }, { optionChoiceIds: { optionId: "sl", choiceId: "f" } }],
      price: { actualPrice: { amount: "2999.00" }, compareAtPrice: { amount: "2999.00" } }, inventoryStatus: { inStock: false } },
    { id: "t3", visible: false, choices: [], price: { actualPrice: { amount: "1.00" } } }] } });
const HIDDEN = Object.assign({}, PRODUCT, { id: "ph", slug: "hidden-one", visible: false });
w = wixStub([PRODUCT, SALE, COLOURED, HIDDEN]);
pg = await get("/feeds/google-products.xml", w.f);
const items = pg.html.split("<item>").slice(1).map((x) => {
  const g = (k) => ((x.match(new RegExp("<(?:g:)?" + k + ">([^<]*)</")) || [])[1] || "").replace(/&amp;/g, "&");
  return { id: g("id"), title: g("title"), link: g("link"), price: g("price"), sale: g("sale_price"), avail: g("availability"),
    colour: g("color"), size: g("size"), group: g("item_group_id"), image: g("image_link"), extra: (x.match(/additional_image_link/g) || []).length / 2 };
});
say(pg.status === 200 && pg.type.startsWith("application/xml") && pg.html.includes('xmlns:g="http://base.google.com/ns/1.0"') && items.length === 6,
  "/feeds/google-products.xml is an RSS feed with one item per visible variant, skipping hidden products and variants");
const [plainItem, t1, t2] = items;
say(plainItem.id === "p1" && plainItem.price === "13995.00 INR" && !plainItem.sale && plainItem.avail === "in_stock" && plainItem.group === ""
  && plainItem.colour === "Black" && plainItem.link === PURL && plainItem.image.includes("a36d79_main~mv2") && plainItem.extra === 1,
  "a product without variants is one item, with its colour taken from its name");
say(t1.id === "SS-T-1" && t1.price === "5000.00 INR" && t1.sale === "2999.00 INR" && t1.size === "S" && t1.title === "Teal Bloom Lehenga – Full"
  && t1.colour === "Teal" && t1.group === "ps" && t1.link === "https://www.sanjhshringar.com/product?p=teal-bloom-lehenga&size=S&sleeves=Full",
  "a discounted size shows its full price and sale price, with its size, option in the title and a link that picks it");
say(t2.id === "t2" && t2.avail === "out_of_stock" && t2.price === "2999.00 INR" && !t2.sale, "a repeated SKU falls back to the variant id; sold-out sizes are out of stock");
const em = items.find((i) => i.id === "SS-1");
say(em && em.colour === "Emerald" && em.title === "Coloured Lehenga – Emerald" && em.size === "M" && em.image.includes("a36d79_back~mv2")
  && em.link === CURL + "&colour=Emerald&size=M", "a colour variant uses the colour's own photo and links to its colour page");
const callsBefore = w.calls.length;
await get("/feeds/google-products.xml", w.f);
say(w.calls.length === callsBefore, "the feed is kept for 15 minutes instead of asking Wix every time");

if (failed) process.exitCode = 1;
