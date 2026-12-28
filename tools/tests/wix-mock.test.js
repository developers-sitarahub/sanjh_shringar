// Node test: run site/assets/wix.js against mocked Wix REST responses.
const fs = require("fs"), path = require("path");
const calls = [];
const recorded = [];
const store = {};
global.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } };
global.document = { createElement: () => { let t = ""; return { set innerHTML(v) { t = String(v).replace(/<[^>]+>/g, ""); }, get textContent() { return t; } }; } };
global.location = { origin: "https://sanjh.wix-site-host.com", href: "" };
global.window = { SS_WIX: { clientId: "test-client" } };
let cart = null;
let payServer = {};
let coupon = null;
const paySeen = [];
const product = {
  id: "p1", slug: "maroon-floral-lehenga", name: "Maroon Floral Lehenga", visible: true,
  media: { main: { image: "wix:image://v1/abc~mv2.jpg/x.jpg#originWidth=800" }, itemsInfo: { items: [{ image: { url: "https://static.wixstatic.com/media/def~mv2.jpg" } }] } },
  actualPriceRange: { minValue: { amount: "14665" }, maxValue: { amount: "14665" } },
  variantSummary: { minPriceVariant: { price: { actualPrice: { amount: "14665" }, compareAtPrice: { amount: "16665" } } } },
  plainDescription: "<p>Wine-maroon florals.</p><p><span style=\"font-weight: 700\">Care</span><br>Dry clean only.</p>",
  infoSections: [{ title: "Care", plainDescription: "<p>Dry clean only</p>" }],
  directCategoriesInfo: { categories: [{ id: "c1" }, { id: "c5" }] },
  options: [{ id: "o1", name: "Size", choicesSettings: { choices: [{ choiceId: "s", name: "S", inStock: false }, { choiceId: "m", name: "M" }] } },
    { id: "o2", name: "Colour", optionRenderType: "SWATCH_CHOICES", choicesSettings: { choices: [
      { choiceId: "wine", name: "Wine", choiceType: "ONE_COLOR", colorCode: "#6E1B2B", linkedMedia: [{ id: "def~mv2.jpg" }] },
      { choiceId: "odd", name: "Odd", choiceType: "ONE_COLOR", colorCode: "red;background:url(x)", linkedMedia: [{ id: "new~mv2.jpg" }] }] } }],
  variantsInfo: { variants: [
    { id: "v-s", choices: [{ optionChoiceIds: { optionId: "o1", choiceId: "s" } }], price: { actualPrice: { amount: "14665" } }, inventoryStatus: { inStock: false } },
    { id: "v-m", choices: [{ optionChoiceIds: { optionId: "o1", choiceId: "m" } }], price: { actualPrice: { amount: "14665" } }, inventoryStatus: { inStock: true } } ] },
  ribbon: { name: "Sale" }
};
// Every size sold out: the product isn't shown anywhere
const allGone = { id: "p2", slug: "all-gone", name: "All Gone Set", visible: true,
  actualPriceRange: { minValue: { amount: "9000" } }, directCategoriesInfo: { categories: [{ id: "c1" }] },
  options: [{ id: "o1", name: "Size", choicesSettings: { choices: [{ choiceId: "s", name: "S", inStock: false }, { choiceId: "m", name: "M", inStock: false }] } }] };
global.fetch = async (url, opts = {}) => {
  const u = new URL(url); const body = opts.body ? JSON.parse(opts.body) : null;
  calls.push(`${opts.method || "GET"} ${u.pathname}`);
  const ok = (j, status = 200) => ({ ok: status < 400, status, json: async () => j });
  // Our own server's Razorpay routes (server/entry.mjs); 404 = an older server without them
  if (u.origin === location.origin && u.pathname.startsWith("/api/pay/")) {
    const r = payServer[u.pathname.slice(9)];
    return r ? (paySeen.push({ path: u.pathname, body }), ok(r, r.httpStatus || 200)) : ok({}, 404);
  }
  if (u.pathname === "/oauth2/token") return ok({ access_token: "tok", refresh_token: "ref", expires_in: 14400 });
  if (opts.headers && opts.headers.Authorization !== "tok") throw new Error("missing raw token header");
  if (u.pathname === "/categories/v1/categories/query" && !body.returnNonVisibleCategories) throw new Error("hidden categories not requested");
  // Live Wix shape: visible = "Show in online store"; dashboard order is parentCategory.index
  if (u.pathname === "/categories/v1/categories/query") return ok({ categories: [
    { id: "c1", name: "Bridal", slug: "bridal", itemCounter: 5, visible: true, parentCategory: { index: 3 }, image: "wix:image://v1/cat~mv2.jpg/cat.jpg#originWidth=1200&originHeight=1600" },
    { id: "c2", name: "Homepage Hero", slug: "homepage-hero", itemCounter: 2, visible: false, parentCategory: { index: 0 } },
    { id: "c3", name: "Wedding Collection", slug: "wedding-collection", itemCounter: 2, visible: false, parentCategory: { index: 6 } },
    { id: "c4", name: "All Products", slug: "all-products", itemCounter: 17, visible: true, parentCategory: { index: 1 } },
    { id: "c5", name: "Haldi And Mehendi", slug: "haldi-and-mehendi", itemCounter: 1, visible: true, parentCategory: { index: 5 } },
    { id: "c6", name: "Sangeet", slug: "sangeet", itemCounter: 3, visible: true, parentCategory: { index: 2 } },
    { id: "c7", name: "Designer Blouses", slug: "designer-blouses", itemCounter: 0, visible: false, parentCategory: { index: 4 } }] });
  if (u.pathname === "/stores/v3/products/search" && body && body.search && body.search.sort) {
    const by = body.search.sort[0];
    if (by.fieldName !== "allCategoriesInfo.categories.index" || by.selectItemsBy[0]["allCategoriesInfo.categories.id"] !== "c1"
      || body.search.filter["allCategoriesInfo.categories"].$matchItems[0].id.$in[0] !== "c1") throw new Error("order not sorted by the position in the category");
    return ok({ products: [{ id: "p9" }, { id: "p1" }], pagingMetadata: { hasNext: false } });
  }
  if (u.pathname === "/stores/v3/products/search") return ok({ products: [product, allGone], pagingMetadata: { hasNext: false } });
  if (u.pathname === "/stores/v3/products/slug/enter-style") return ok({ product: Object.assign({}, product, { slug: "enter-style", infoSections: [],
    plainDescription: "<p>Soft florals for day weddings.</p><p><strong>Care</strong></p><p>Dry clean only.</p><p>Store folded.</p><h3>Shipping</h3><p>Ships in 3 weeks.</p><p><span style=\"font-weight: 700\">Group orders</span><br>Message us for 4+.</p>" }) });
  if (u.pathname.startsWith("/stores/v3/products/slug/")) return ok({ product });
  if (u.pathname === "/ecom/v2/carts/current" && (opts.method === "GET")) return cart ? ok({ cart }) : ok({}, 404);
  if (u.pathname === "/ecom/v2/carts/current/add-line-items") {
    const ref = body.catalogItems[0].catalogReference;
    if (ref.appId !== "215238eb-22a5-4c36-9e7b-e7c08025e04e") throw new Error("wrong appId");
    // Shape returned by the live Wix eCom Cart V2 API (2026): name + source.catalogReference
    cart = { id: "cart1", lineItems: [{ id: "L1", name: { original: "Maroon Floral Lehenga" }, quantityInfo: { confirmedQuantity: body.catalogItems[0].quantity },
      pricing: { unitPrice: { amount: "14665" }, totalPrice: { amount: String(14665 * body.catalogItems[0].quantity) } },
      attributes: { image: "wix:image://v1/abc~mv2.jpg/x.jpg", descriptionLines: [{ name: { original: "Size" }, plainText: { original: "M" } }] },
      source: { catalogReference: ref }, status: "IN_STOCK" }] };
    return ok({ cart });
  }
  if (u.pathname === "/ecom/v2/carts/current/update-line-items") {
    if (!body.lineItems[0].lineItemId || !body.lineItems[0].quantity.newQuantity) throw new Error("bad update body");
    const q = body.lineItems[0].quantity.newQuantity; cart.lineItems[0].quantityInfo.confirmedQuantity = q; cart.lineItems[0].pricing.totalPrice.amount = String(14665 * q);
    return ok({ cart });
  }
  if (u.pathname === "/ecom/v2/carts/current/remove-line-items") {
    cart.lineItems = cart.lineItems.filter(li => !body.lineItemIds.includes(li.id));
    return ok({ cart });
  }
  if (u.pathname === "/wix-data/v2/items/query" && body.dataCollectionId === "HomeTiles") return ok({ dataItems: [
    { data: { title: "Bridesmaids", sortOrder: 2, show: true } },
    { data: { title: "Tile one", category: { _id: "c1", name: "Bridal" }, sortOrder: 1, show: true } },
    { data: { title: "Hidden", category: "c5", sortOrder: 3, show: false } },
    { data: { sortOrder: 4 } }] });
  if (u.pathname === "/wix-data/v2/items/query" && body.dataCollectionId === "WeddingEdit") {
    if (!(body.referencedItemOptions || []).some((o) => o.fieldName === "products")) throw new Error("picked products not requested");
    return ok({ dataItems: [{ data: { title: "The Wedding Edit", products: [{ _id: "p9", name: "A" }, { _id: "p1", name: "B" }] } }] });
  }
  if (u.pathname === "/wix-data/v2/items/query" && body.dataCollectionId === "EmptyPicks") return ok({ dataItems: [] });
  if (u.pathname === "/wix-data/v2/items/query" && body.dataCollectionId === "Navbar") return ok({ dataItems: [
    { data: { title: "Our Story", link: "/about", sortOrder: 3, show: true } },
    { data: { title: "New Drops", category: "New Drops", sortOrder: 1, show: true } },
    { data: { title: "Hidden", category: "Lehengas", sortOrder: 2, show: false } },
    { data: { title: "No target", sortOrder: 4 } }] });
  if (u.pathname === "/wix-data/v2/items/query" && body.dataCollectionId === "Reels") return ok({ dataItems: [
    { data: { title: "Bridal dreams", reelLink: "https://www.instagram.com/reel/Dd6gIDYKSGO/?igsh=abc", sortOrder: 2 } },
    { data: { title: "Mind", reelLink: { url: "https://www.instagram.com/sanjhshringar/reel/DeG7mGTqC60/" }, sortOrder: 1 } },
    { data: { title: "Hidden one", reelLink: "https://www.instagram.com/reel/HiddenReel1/", sortOrder: 0, show: false } },
    { data: { title: "Not a reel", reelLink: "https://example.com/video" } },
    { data: { title: "https://www.instagram.com/p/Dcu_8JKJsw2/", _createdDate: { $date: "2026-01-01T00:00:00Z" } } },
    { data: { title: "Duplicate", reelLink: "https://instagram.com/reels/Dd6gIDYKSGO", sortOrder: 5 } } ] });
  if (u.pathname === "/wix-data/v2/items/query" && body.dataCollectionId === "Brides") return ok({ dataItems: [
    { data: { title: "Riya", photo: "wix:image://v1/r1~mv2.jpg/r.jpg", caption: "Maroon Floral", sortOrder: 2, product: "p1", review: "Fit like a dream", rating: 5, _createdDate: { $date: "2026-01-01T00:00:00Z" } } },
    { data: { title: "Aisha", photo: "wix:image://v1/a1~mv2.jpg/a.jpg", showOnHomepage: true, outfitLink: { url: "product.html?p=x" }, sortOrder: 1 } },
    { data: { title: "No photo yet" } },
    { data: { title: "Meera", photo: "wix:image://v1/m1~mv2.jpg/m.jpg", _createdDate: { $date: "2026-05-01T00:00:00Z" } } }
  ] });
  if (u.pathname === "/ecom/v1/orders/o1") return ok({ order: { _id: "o1", checkoutId: "cart1", number: "10042", createdDate: "2026-11-30T10:15:00Z", paymentStatus: "PAID",
    buyerInfo: { email: "riya@example.com" }, taxIncludedInPrices: true, buyerNote: "Wedding on 12 Dec",
    priceSummary: { subtotal: { amount: "29330" }, shipping: { amount: "0" }, tax: { amount: "1397" }, discount: { amount: "1000" }, total: { amount: "28330" } },
    appliedDiscounts: [{ coupon: { code: "SANJH10" } }],
    billingInfo: { address: { addressLine1: "12 Lake Road", city: "Kolkata", subdivision: "IN-WB", postalCode: "700029", country: "IN" }, contactDetails: { firstName: "Riya", lastName: "Sen", phone: "9800000000" } },
    shippingInfo: { title: "Standard", logistics: { deliveryTime: "4-7 days", shippingDestination: { address: { addressLine1: "12 Lake Road", city: "Kolkata", subdivision: "IN-WB", postalCode: "700029", country: "IN" }, contactDetails: { firstName: "Riya", lastName: "Sen" } } } },
    lineItems: [{ productName: { original: "Maroon Floral Lehenga" }, quantity: 2, price: { amount: "14665" }, totalPriceBeforeTax: { amount: "29330" },
      image: "wix:image://v1/abc~mv2.jpg/x.jpg", descriptionLines: [{ name: { original: "Size" }, plainText: { original: "M" } }], physicalProperties: { sku: "SS-001" } }] } });
  if (u.pathname.startsWith("/ecom/v1/orders/")) return ok({ message: "not found" }, 404);
  // Promo codes: SAVE10 is a real Wix coupon; anything else is refused the way Wix does
  if (u.pathname === "/ecom/v2/carts/current/add-coupon") {
    if (body.coupon.code !== "SAVE10") return ok({ message: "No coupon was found", details: { applicationError: { code: "INVALID_COUPON_CODE" } } }, 400);
    coupon = { id: "cp1", code: "SAVE10" }; return ok({ cart });
  }
  if (u.pathname === "/ecom/v2/carts/current/remove-coupon") { if (body.couponId !== "cp1") throw new Error("wrong coupon id"); coupon = null; return ok({ cart }); }
  if (u.pathname === "/ecom/v1/checkouts/cart1") return ok({ checkout: { id: "cart1", completed: false, currency: "INR", buyerInfo: { email: "riya@example.com" },
    appliedDiscounts: coupon ? [{ coupon: { id: coupon.id, code: coupon.code } }] : [],
    priceSummary: { subtotal: { amount: "14665" }, discount: { amount: coupon ? "1466.50" : "0" }, total: { amount: coupon ? "13198.50" : "14665" } },
    shippingInfo: { shippingDestination: { address: { addressLine1: "12 Lake Road", city: "Kolkata", country: "IN" }, contactDetails: { firstName: "Riya", lastName: "Sen" } } },
    lineItems: [{ productName: { original: "Maroon Floral Lehenga" }, quantity: 1, price: { amount: "14665" }, totalPriceBeforeTax: { amount: "14665" },
      media: "wix:image://v1/abc~mv2.jpg/x.jpg", descriptionLines: [{ name: { original: "Size" }, plainText: { original: "M" } }] }] } });
  if (u.pathname === "/wix-data/v2/items" && opts.method === "POST") {
    if (body.dataCollectionId !== "CheckoutCancellations") return ok({ message: "WDE0025: collection does not exist" }, 404);
    recorded.push(body.dataItem.data); return ok({ dataItem: { id: "row1", data: body.dataItem.data } });
  }
  if (u.pathname === "/headless/v1/redirect-session") {
    if (body.ecomCheckout.checkoutId !== "cart1") throw new Error("bad checkout id");
    if (body.callbacks.thankYouPageUrl !== "https://sanjh.wix-site-host.com/order") throw new Error("thank-you page is not /order");
    if (body.callbacks.postFlowUrl !== "https://sanjh.wix-site-host.com/payment-cancelled") throw new Error("leaving payment does not go to the cancelled page");
    if (body.callbacks.cartPageUrl !== "https://sanjh.wix-site-host.com/payment-cancelled?via=bag") throw new Error("back-to-bag does not go to the cancelled page");
    return ok({ redirectSession: { fullUrl: "https://checkout.wix.com/xyz" } });
  }
  return ok({ message: "not mocked " + u.pathname }, 404);
};
global.URL = URL;
eval(fs.readFileSync(path.join(__dirname, "../../site/assets/wix.js"), "utf8"));
const W = window.SSWix;
const assert = (c, m) => { if (!c) { console.error("FAIL:", m); process.exitCode = 1; } else console.log("ok  -", m); };
(async () => {
  assert(W.enabled, "connector enabled with clientId");
  const list = await W.loadCatalog();
  const p = list[0];
  assert(list.length === 1 && p.h === "maroon-floral-lehenga", "catalog loads products with slug; a product with every size sold out is left out");
  assert(p.cols.join() === "bridal,haldi-and-mehendi", "a product in a category made in Wix is listed under that category's slug");
  const cols = await W.collections();
  assert(cols.map(c => c.key).join() === "bridal,haldi-and-mehendi",
    "every Wix category with products a visitor can see is a collection, in the dashboard's order; helpers, All Products, empty ones and ones with only hidden products (Sangeet here) are left out");
  assert(!cols.some(c => c.key === "wedding-collection"), "a category switched off in Wix is not a collection");
  assert(cols[0].count === 1 && cols[0].name === "Bridal" && cols[1].name === "Haldi And Mehendi", "collections carry their Wix category names; counts are visible products");
  assert(cols[0].ids.join() === "c1" && cols[1].ids.join() === "c5", "collections carry their Wix category ids (for categories picked in the CMS)");
  assert(cols[0].image.includes("static.wixstatic.com/media/cat~mv2.jpg/v1/fill/w_900,h_1200") && cols[1].image === "",
    "collections carry the picture set on their Wix category (none set -> empty)");
  localStorage.setItem("ss-cache:test-client:order:c1", JSON.stringify({ t: Date.now(), v: ["p1", "p9"] }));
  assert((await W.collectionOrder("bridal")).join() === "p9,p1", "a collection's Featured order is the order arranged in Wix, read live even when an older order is saved");
  assert(W.inOrder([{ id: "p1" }, { id: "x" }, { id: "p9" }], ["p9", "p1"]).map(x => x.id).join() === "p9,p1,x", "products follow the Wix order; others keep their place after them");
  assert(p.price === 14665 && p.was === 16665, "price and compare-at price mapped");
  assert(p.images.length === 3 && p.images[0].includes("static.wixstatic.com/media/abc~mv2.jpg/v1/fill"), "media URLs built");
  assert(p.images[0].endsWith("/abc~mv2.webp"), "product photos requested as WebP");
  const searches = calls.filter(c => c.endsWith("/stores/v3/products/search")).length;
  assert((await W.loadCatalog()).length === 1 && calls.filter(c => c.endsWith("/stores/v3/products/search")).length === searches, "second catalogue load reuses the saved copy");
  assert(p.cols.includes("bridal") && p.occasion === "Bridal · Haldi And Mehendi", "Wix category mapped to site collection");
  assert(p.sizes.join() === "S,M" && p.soldOut.join() === "S", "sizes and sold-out sizes mapped");
  assert(p.variants.length === 2 && p.variants[1].choiceIds.o1 === "m", "variants carry option→choice ids");
  const col = p.options.find(o => o.name === "Colour"), wine = col && col.choices[0], odd = col && col.choices[1];
  assert(col && col.swatch && !p.options[0].swatch, "a Swatch option in Wix becomes colour swatches (Size stays as buttons)");
  assert(wine.color === "#6E1B2B" && odd.color === "", "swatch colours are read, and anything that isn't a plain hex colour is ignored");
  assert(wine.media.length === 1 && wine.media[0] === p.images[1], "photos linked to a colour point at the product's own gallery photos");
  assert(odd.media[0].includes("/new~mv2.") && p.images.includes(odd.media[0]), "a photo linked only to a colour is added to the gallery too");
  assert(p.desc === "Wine-maroon florals. Care: Dry clean only." && p.details[0] === "Care: Dry clean only", "description and info sections mapped");
  assert(p.intro.length === 1 && p.intro[0].text === "Wine-maroon florals.", "description intro excludes the headed parts");
  assert(p.sections.map(s => s.title).join() === "Care" && p.sections[0].blocks[0].text === "Dry clean only", "Info Section wins over the description heading with the same title");
  const e2 = await W.loadProduct("enter-style");
  assert(e2.intro.map(b => b.text).join("|") === "Soft florals for day weddings.", "Enter-style description: intro is only the opening text");
  assert(e2.sections.map(s => s.title + "=" + s.blocks.map(b => b.text).join("/")).join("|") === "Care=Dry clean only./Store folded.|Shipping=Ships in 3 weeks.|Group orders=Message us for 4+.",
    "bold line on its own (Enter), Wix heading, and bold + Shift+Enter all become panels");
  assert(p.descBlocks.length === 2 && p.descBlocks[0].title === "" && p.descBlocks[1].title === "Care" && p.descBlocks[1].text === "Dry clean only.", "bold Wix headings become titled description blocks (no run-together text)");
  const brides = await W.loadBrides("Brides");
  assert(brides.map(b => b.name).join() === "Aisha,Riya,Meera", "brides sorted by Sort Order, unsorted last; photo-less skipped");
  assert(brides[0].home === true && brides[1].home === false && brides[0].link === "product.html?p=x", "bride homepage flag and outfit link read");
  assert(brides[1].photo.includes("static.wixstatic.com/media/r1~mv2.jpg") && brides[1].caption === "Maroon Floral", "bride photo URL and caption built");
  assert(brides[1].productId === "p1" && brides[1].review === "Fit like a dream" && brides[1].rating === 5 && brides[0].rating === 0, "bride outfit product, review and stars read");
  assert((await W.loadBrides("")).length === 0, "no bride collection configured -> empty gallery");
  const nav = await W.loadNavbar("Navbar");
  assert(nav.length === 2 && nav[0].label === "New Drops" && nav[0].category === "New Drops" && nav[1].link === "/about",
    "menu bar items come from the Navbar CMS rows in Sort Order, hidden and empty rows left out");
  const tiles = await W.loadTiles("HomeTiles");
  assert(tiles.map(t => t.categoryId + "/" + t.category).join() === "c1/Tile one,/Bridesmaids",
    "homepage tiles come from the Homepage Tiles CMS rows in Sort Order, with their picked category; hidden rows and rows with no category left out");
  const picks = await W.loadPicks("WeddingEdit");
  assert(picks.title === "The Wedding Edit" && picks.productIds.join() === "p9,p1", "a homepage list's products are the ones picked in its CMS table, in order");
  assert((await W.loadPicks("EmptyPicks")) === null && (await W.loadPicks("")) === null, "an empty or unset picks table -> nothing picked (the section uses its collection)");
  const reels = await W.loadReels("Reels");
  assert(reels.map(r => r.id).join() === "DeG7mGTqC60,Dd6gIDYKSGO,Dcu_8JKJsw2", "reels in Sort Order (unnumbered last); hidden, non-Instagram and duplicate links skipped");
  assert(reels[0].link === "https://www.instagram.com/reel/DeG7mGTqC60/" && reels[0].title === "Mind" && reels[2].title === "", "reel link cleaned up from any Instagram link form; a link typed in Title still works");
  assert(W.reelId("https://www.instagram.com/reel/DeG7mGTqC60/?lqvp=MXVi") === "DeG7mGTqC60" && W.reelId("nope") === "", "reel id read from a shared link with tracking text");
  assert((await W.loadReels("")).length === 0, "no reels collection configured -> no reels");
  let c = await W.getCart();
  assert(c.lines.length === 0, "empty cart when Wix returns 404");
  c = await W.addToCart("p1", "v-m", 2);
  assert(c.count === 2 && c.subtotal === 29330 && c.lines[0].desc === "Size: M", "add to cart with variant");
  assert(c.lines[0].name === "Maroon Floral Lehenga" && c.lines[0].productId === "p1", "cart line name and product id read from current Wix format");
  c = await W.updateLine("L1", 3);
  assert(c.count === 3, "update line quantity");
  // No account, no buying: a guest is sent to log in and nothing is started
  const before = calls.length; location.href = ""; W.checkout(); await new Promise(r => setTimeout(r, 20));
  assert(location.href === "/account?back=%2Fsecure-checkout" && calls.length === before, "a guest who tries to pay goes to the login card, then back to checkout");
  store["ss-auth-pending"] = JSON.stringify({ verifier: "v", state: "s", redirectUri: "r", back: "", carry: [] });
  await W.finishLogin(new URLSearchParams("code=c&state=s"));
  assert(W.isMember(), "logged in from here on");
  await W.checkout();
  assert(location.href === "https://checkout.wix.com/xyz", "checkout redirects to Wix hosted checkout");
  const pend = JSON.parse(localStorage.getItem(W.pendingKey) || "null");
  assert(pend && pend.id === "cart1" && pend.at > 0, "checkout remembers which checkout the buyer went to pay");
  // Server set up for Razorpay: the payment window opens on our page and the paid order's bill follows
  payServer = { start: { keyId: "rzp_test_k", orderId: "order_1", amount: 1466500, currency: "INR", items: 1, prefill: { name: "Riya Sen" } },
    confirm: { orderId: "o1", checkoutId: "cart1" } };
  let rzpOpts = null; const steps = [];
  window.Razorpay = function (o) { rzpOpts = o; this.on = () => {}; this.open = () => setTimeout(() => o.handler({ razorpay_order_id: "order_1", razorpay_payment_id: "pay_1", razorpay_signature: "sig" }), 0); };
  location.href = "";
  await W.checkout(null, (m) => steps.push(m));
  assert(rzpOpts && rzpOpts.key === "rzp_test_k" && rzpOpts.order_id === "order_1" && rzpOpts.amount === 1466500 && rzpOpts.prefill.name === "Riya Sen", "Razorpay opens with the server's order, amount and pre-filled details");
  assert(paySeen[0].body.checkoutId === "cart1" && paySeen[0].body.accessToken === "tok" && paySeen.length === 1, "the bag's checkout is sent to start");
  assert(location.href === "/order?paid=razorpay&pay=pay_1", "after paying the customer goes straight to the receipt page, with no Wix checkout page");
  assert(steps.join("|") === "Opening payment…", "the checkout button never waits on 'Confirming'");
  const handed = W.paidReply("pay_1");
  assert(handed && handed.razorpay_order_id === "order_1" && !W.paidReply("pay_2"), "Razorpay's reply is handed to the receipt page for that payment only");
  const conf = await W.confirmPayment(handed, 1);
  assert(conf.orderId === "o1" && paySeen[1].path === "/api/pay/confirm" && paySeen[1].body.razorpay_payment_id === "pay_1", "the receipt page records the payment and gets the Wix order");
  W.forgetPaidReply();
  assert(!W.paidReply("pay_1"), "the handed-over reply is cleared once used");
  window.Razorpay = function (o) { this.on = () => {}; this.open = () => setTimeout(() => o.modal.ondismiss(), 0); };
  location.href = ""; await W.checkout();
  const pendingAfterClose = JSON.parse(localStorage.getItem(W.pendingKey) || "null");
  assert(location.href === "/payment-cancelled?via=razorpay" && pendingAfterClose && pendingAfterClose.id === "cart1",
    "closing the payment window opens the Payment cancelled page for that checkout (bag kept)");
  payServer = { start: { code: "LOGIN_REQUIRED", httpStatus: 401 } };
  location.href = ""; W.checkout(); await new Promise(r => setTimeout(r, 20));
  assert(location.href === "/account?back=%2Fsecure-checkout", "an expired login is sent to log in again instead of paying");
  payServer = { start: { error: "not set up", code: "NOT_READY", httpStatus: 503 } };
  location.href = ""; await W.checkout();
  assert(location.href === "https://checkout.wix.com/xyz", "without Razorpay keys on the server the bag still uses Wix checkout");
  delete window.Razorpay; payServer = {};
  let bad = null; try { await W.applyCoupon("cart1", "WRONG"); } catch (e) { bad = e; }
  assert(bad && bad.message === "This promo code isn't valid.", "a wrong promo code says so in plain words");
  let withCode = await W.applyCoupon("cart1", " SAVE10 ");
  assert(withCode.couponRefs[0].code === "SAVE10" && withCode.discount === 1466.5 && withCode.total === 13198.5, "a promo code lowers the checkout total that Razorpay charges");
  withCode = await W.removeCoupon("cart1", "cp1");
  assert(!withCode.couponRefs.length && withCode.total === 14665, "removing the code restores the total");
  const k = await W.getCheckout("cart1");
  assert(k.completed === false && k.total === 14665 && k.items[0].name === "Maroon Floral Lehenga" && k.items[0].desc[0] === "Size: M", "unpaid checkout read back with its items and value");
  assert(k.email === "riya@example.com" && k.shipTo.name === "Riya Sen" && k.items[0].image.includes("abc~mv2.jpg"), "checkout buyer, address and line image mapped");
  await W.recordCancellation("CheckoutCancellations", { reference: "SS-CART1", amount: 14665 });
  assert(recorded.length === 1 && recorded[0].reference === "SS-CART1", "cancelled payment saved to the Wix CMS collection");
  let noCol = null; try { await W.recordCancellation("", {}); } catch (e) { noCol = e; }
  assert(noCol && recorded.length === 1, "no collection configured -> nothing sent");
  const o = await W.getOrder("o1");
  assert(o.number === "10042" && o.paid && o.total === 28330 && o.discount === 1000 && o.coupons[0] === "SANJH10", "order totals, payment and coupon mapped");
  assert(o.items[0].qty === 2 && o.items[0].total === 29330 && o.items[0].desc[0] === "Size: M" && o.items[0].sku === "SS-001", "order line items mapped");
  assert(o.billTo.name === "Riya Sen" && o.billTo.lines.join("|") === "12 Lake Road|Kolkata, WB – 700029|India" && o.shipTo.name === "Riya Sen", "bill-to and ship-to addresses mapped");
  assert(o.checkoutId === "cart1", "order keeps the checkout (bag) it came from");
  c = await W.clearCart("some-other-cart");
  assert(c.count === 3, "a different, newer bag is not cleared");
  c = await W.clearCart(o.checkoutId);
  assert(c.count === 0 && c.lines.length === 0, "bag emptied after its order is placed");
  c = await W.getCart();
  assert(c.count === 0, "bag stays empty on the next load");
  let missing = null; try { await W.getOrder("nope"); } catch (e) { missing = e; }
  assert(missing && missing.status === 404, "unknown order rejects with 404");
  assert(calls.filter(x => x.endsWith("/oauth2/token")).length === 2, "one visitor token, then one member token, each reused");
})().catch(e => { console.error("FAIL:", e.message); process.exitCode = 1; });
