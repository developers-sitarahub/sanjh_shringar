/* ==========================================================================
   SANJH SHRINGAR — Wix Headless connector (no SDK, no build step)
   Talks to Wix Stores (Catalog V3), eCommerce Cart V2 and hosted Checkout
   over REST with a visitor token. Exposes window.SSWix.
   Docs: dev.wix.com/docs/go-headless  ·  Stores Catalog V3  ·  eCom Cart V2
   ========================================================================== */
(function () {
  "use strict";
  var CFG = window.SS_WIX || {};
  var CLIENT_ID = (CFG.clientId || "").trim();
  var API = "https://www.wixapis.com";
  var STORES_APP_ID = "215238eb-22a5-4c36-9e7b-e7c08025e04e"; // Wix Stores catalog app id
  var TOKEN_KEY = "wix-visitor-" + CLIENT_ID;

  if (!CLIENT_ID) { window.SSWix = { enabled: false }; return; }

  /* ---------- Visitor token (persisted so the cart survives reloads) ---------- */
  var mem = null, pending = null;
  function loadTok() {
    if (mem) return mem;
    try { mem = JSON.parse(localStorage.getItem(TOKEN_KEY)); } catch (e) { mem = null; }
    return mem;
  }
  function saveTok(t) { mem = t; try { localStorage.setItem(TOKEN_KEY, JSON.stringify(t)); } catch (e) { /* private mode */ } }
  function mint(body) {
    return fetch(API + "/oauth2/token", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.assign({ clientId: CLIENT_ID }, body))
    }).then(function (r) {
      if (!r.ok) throw new Error("Wix auth failed (" + r.status + ")");
      return r.json();
    }).then(function (d) {
      return { accessToken: d.access_token, refreshToken: d.refresh_token, expiresAt: Date.now() + d.expires_in * 1000 };
    });
  }
  function signedOut() {
    try { document.dispatchEvent(new Event("ss:auth-changed")); } catch (e) { /* old browser */ }
  }
  function token() {
    var t = loadTok();
    if (t && t.expiresAt - 60000 > Date.now()) return Promise.resolve(t.accessToken);
    if (!pending) {
      var member = !!(t && t.member);
      var p = t && t.refreshToken
        ? mint({ grantType: "refresh_token", refreshToken: t.refreshToken }).then(function (f) { f.member = member; return f; })
            .catch(function () { if (member) setTimeout(signedOut, 0); return mint({ grantType: "anonymous" }); })
        : mint({ grantType: "anonymous" });
      pending = p.then(function (fresh) { saveTok(fresh); pending = null; return fresh.accessToken; },
                       function (e) { pending = null; throw e; });
    }
    return pending;
  }

  /* ---------- Saved copy of the Wix data ----------
     Catalog, categories and CMS content are kept in this browser, so a page opens straight away
     from the saved copy. Each page also asks Wix again in the background and saves the answer,
     so a change made in Wix shows on the next page or refresh. A copy older than a day isn't used
     (the page waits for Wix). Add ?fresh to any page address to skip the copy (to check an edit). */
  var MAX_AGE_MS = 24 * 60 * 60 * 1000;
  var NO_CACHE = /[?&]fresh\b/.test(location.search || "");
  var fresh = {};   // keys already asked of Wix on this page
  function cached(key, load) {
    var k = "ss-cache:" + CLIENT_ID + ":" + key, hit = null;
    function fetchAndSave() {
      fresh[k] = load().then(function (v) {
        // An empty catalogue usually means Wix didn't answer properly: don't keep it
        if (!(key === "catalog" && !(v && v.length))) {
          try { localStorage.setItem(k, JSON.stringify({ t: Date.now(), v: v })); } catch (e) { /* storage full or blocked */ }
        }
        return v;
      });
      fresh[k].catch(function () { delete fresh[k]; });
      return fresh[k];
    }
    if (!NO_CACHE) {
      try { hit = JSON.parse(localStorage.getItem(k)); } catch (e) { hit = null; }
      if (hit && hit.t > Date.now() - MAX_AGE_MS && hit.v != null) {
        if (!fresh[k]) fetchAndSave().catch(function () { /* keep the saved copy */ });
        return Promise.resolve(hit.v);
      }
    }
    return fresh[k] || fetchAndSave();
  }

  // Like cached(), but always asks Wix first; the saved copy only covers a failed request
  function liveFirst(key, load) {
    var k = "ss-cache:" + CLIENT_ID + ":" + key;
    if (fresh[k]) return fresh[k];
    fresh[k] = load().then(function (v) {
      try { localStorage.setItem(k, JSON.stringify({ t: Date.now(), v: v })); } catch (e) { /* storage full or blocked */ }
      return v;
    }, function (err) {
      delete fresh[k];
      var hit = null;
      try { hit = JSON.parse(localStorage.getItem(k)); } catch (e) { hit = null; }
      if (hit && hit.v != null) return hit.v;
      throw err;
    });
    return fresh[k];
  }

  /* ---------- Request helper ---------- */
  function req(path, opts) {
    opts = opts || {};
    var url = new URL(path, API);
    if (opts.query) Object.keys(opts.query).forEach(function (k) {
      [].concat(opts.query[k]).forEach(function (v) { url.searchParams.append(k, v); });
    });
    return token().then(function (tok) {
      return fetch(url.toString(), {
        method: opts.method || "POST",
        headers: { Authorization: tok, "Content-Type": "application/json" }, // raw token, no "Bearer"
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body)
      });
    }).then(function (r) {
      if (r.status === 204) return null;
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) {
          /* Logging in, signing up and the login hand-off don't need a member: if this browser still holds the
             login of an account that was deleted or expired, Wix answers 401/403. Drop it and try once more
             as a plain visitor. */
          var held = loadTok();
          if ((r.status === 401 || r.status === 403) && !opts.retried && held && held.member && /\/(redirect-session|iam)\//.test(path)) {
            saveTok(null); mem = null; pending = null;
            try { localStorage.removeItem(TOKEN_KEY); } catch (e) { /* unavailable */ }
            return req(path, Object.assign({}, opts, { retried: true }));
          }
          var err = new Error((j && j.message) || ("Wix request failed (" + r.status + ")"));
          err.status = r.status;
          err.code = j && j.details && j.details.applicationError && j.details.applicationError.code;
          throw err;
        }
        return j;
      });
    });
  }

  /* ---------- Media ---------- */
  var STATIC = "https://static.wixstatic.com/media";
  function rawMedia(v) {
    if (!v) return "";
    if (typeof v === "string") return v;
    if (v.image && typeof v.image === "object") return rawMedia(v.image);
    return v.image || v.url || v.id || "";
  }
  function fileId(v) {
    if (v.indexOf("wix:image://") === 0) return v.slice("wix:image://v1/".length).split(/[\/#]/)[0];
    if (/^[\w-]+~mv2\.[a-z0-9]+$/i.test(v)) return v;
    var m = v.match(/^https:\/\/static\.wixstatic\.com\/media\/([^\/?#]+)/);
    return m ? m[1] : "";
  }
  // Width / height of a Wix picture, read from its address ("…#originWidth=1920&originHeight=1080")
  function ratioOf(v) {
    var s = rawMedia(v), w = /originWidth=(\d+)/.exec(s), h = /originHeight=(\d+)/.exec(s);
    if (!w && v && typeof v === "object") { w = [0, v.width]; h = [0, v.height]; }
    var r = w && h && +w[1] > 0 && +h[1] > 0 ? +w[1] / +h[1] : 0;
    return r ? Math.round(r * 10000) / 10000 : 0;
  }
  function img(v, w, h, mode) { // mode "fit" = whole picture scaled down, never cropped
    var raw = rawMedia(v); if (!raw) return "";
    var f = fileId(raw);
    // Ask Wix for WebP (the output name's extension sets the format): a 2.7 MB PNG becomes ~0.16 MB
    var out = /\.(gif|svg)$/i.test(f) ? f : f.replace(/\.[a-z0-9]+$/i, "") + ".webp";
    return f ? STATIC + "/" + f + "/v1/" + (mode || "fill") + "/w_" + (w || 800) + ",h_" + (h || 1000) + ",al_t,q_85/" + out : raw;
  }

  /* ---------- Catalog (V3) ---------- */
  var LIST_FIELDS = ["CURRENCY", "MEDIA_ITEMS_INFO", "MIN_PRICE_VARIANT", "DISCOUNT_INFO"];
  var FULL_FIELDS = LIST_FIELDS.concat(["PLAIN_DESCRIPTION", "VARIANT_OPTION_CHOICE_NAMES", "INFO_SECTION",
    "INFO_SECTION_PLAIN_DESCRIPTION", "DIRECT_CATEGORIES_INFO"]);
  var norm = function (s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]/g, ""); };
  var strip = function (html) { var d = document.createElement("div"); d.innerHTML = html || ""; return (d.textContent || "").trim(); };
  // Wix rich text -> [{ title, text }]: a paragraph that opens with a bold line followed by a
  // line break ("<b>Care</b><br>Dry clean only.") becomes a titled block, everything else plain text.
  function textBlocks(html) {
    // Also handles a heading on its own line (Enter instead of Shift+Enter, or a Wix "Heading"):
    // the paragraphs after it belong to it until the next heading.
    var out = [], heading = "";
    var BOLD = /^\s*(?:<(?:p|li|div)[^>]*>\s*)?<(?:strong|b|span[^>]*font-weight:\s*(?:[6-9]00|bold))[^>]*>/i;
    String(html || "").split(/<\/(?:p|li|h[1-6]|div)>/i).forEach(function (chunk) {
      var parts = chunk.split(/<br\s*\/?>/i).map(strip).filter(Boolean);
      if (!parts.length) return;
      var isH = /^\s*<h[1-6][^>]*>/i.test(chunk), bold = BOLD.test(chunk);
      // whole paragraph is one short bold line (or a heading) -> it titles what follows
      var boldOnly = bold && parts.length === 1 && strip(chunk.replace(/^[\s\S]*?<(?:strong|b|span[^>]*font-weight[^>]*)>([\s\S]*?)<\/(?:strong|b|span)>[\s\S]*$/i, "$1")) === parts[0];
      if ((isH || boldOnly) && parts[0].length <= 60) { heading = parts[0]; return; }
      if (bold && parts.length > 1) { heading = ""; out.push({ title: parts[0], text: parts.slice(1).join(" ") }); return; }
      out.push({ title: heading, text: parts.join(" ") });
    });
    return out;
  }
  /* Wix rich text (an Info Section's text) -> safe HTML that keeps only bold, italic, underline,
     strikethrough, lists, links and line breaks. Colours, fonts and sizes are dropped so the panel
     keeps the shop's look; scripts, images and frames are removed entirely. */
  var RICH_KEEP = { P: "p", BR: "br", STRONG: "strong", B: "strong", EM: "em", I: "em", U: "u", S: "s", STRIKE: "s",
    UL: "ul", OL: "ol", LI: "li", A: "a", DIV: "p", H1: "p", H2: "p", H3: "p", H4: "p", H5: "p", H6: "p", BLOCKQUOTE: "p" };
  var RICH_DROP = /^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|IMG|VIDEO|AUDIO|SVG|FORM|INPUT|BUTTON|TEXTAREA|SELECT)$/;
  function richHtml(html) {
    if (!html || typeof DOMParser === "undefined") return "";
    var doc = new DOMParser().parseFromString("<div>" + html + "</div>", "text/html"), out = doc.createElement("div");
    function wrapStyles(el, node) {
      var st = (el.getAttribute && el.getAttribute("style")) || "", w = node;
      var add = function (tag) { var t = doc.createElement(tag); t.appendChild(w); w = t; };
      if (/font-weight:\s*(bold|[6-9]00)/i.test(st)) add("strong");
      if (/font-style:\s*italic/i.test(st)) add("em");
      if (/text-decoration[^;]*underline/i.test(st)) add("u");
      if (/text-decoration[^;]*line-through/i.test(st)) add("s");
      return w;
    }
    function copy(from, to) {
      Array.prototype.forEach.call(from.childNodes, function (n) {
        if (n.nodeType === 3) { to.appendChild(doc.createTextNode(n.nodeValue)); return; }
        if (n.nodeType !== 1 || RICH_DROP.test(n.tagName)) return;
        var tag = RICH_KEEP[n.tagName], el;
        if (!tag) { var frag = doc.createElement("span"); copy(n, frag); var wrapped = wrapStyles(n, frag); to.appendChild(wrapped); return; }
        el = doc.createElement(tag);
        if (tag === "a") {
          var href = String(n.getAttribute("href") || "").trim();
          if (!/^(https?:|mailto:|tel:|\/)/i.test(href)) { copy(n, to); return; }
          el.setAttribute("href", href);
          if (/^https?:/i.test(href)) { el.setAttribute("target", "_blank"); el.setAttribute("rel", "noopener"); }
        }
        if (/^H[1-6]$/.test(n.tagName)) { var b = doc.createElement("strong"); copy(n, b); el.appendChild(b); }
        else if (tag !== "br") copy(n, el);
        to.appendChild(tag === "br" ? el : wrapStyles(n, el));
      });
    }
    copy(doc.body.firstChild, out);
    // Plain <span>s only carried styles: unwrap them
    Array.prototype.slice.call(out.querySelectorAll("span")).forEach(function (sp) {
      while (sp.firstChild) sp.parentNode.insertBefore(sp.firstChild, sp);
      sp.parentNode.removeChild(sp);
    });
    // Empty paragraphs (Wix adds them for blank lines) are dropped
    Array.prototype.slice.call(out.querySelectorAll("p")).forEach(function (p) { if (!p.textContent.trim() && !p.querySelector("br")) p.parentNode.removeChild(p); });
    return out.textContent.trim() ? out.innerHTML : "";
  }
  var blocksText = function (b) { return b.map(function (x) { return x.title ? x.title + ": " + x.text : x.text; }).join(" "); };
  var num = function (m) { var n = Number(m && (m.amount)); return isNaN(n) ? 0 : n; };

  function selling(price) {
    if (!price) return { cur: null, orig: null };
    if (price.priceAfterDiscount !== undefined) return { cur: price.priceAfterDiscount, orig: price.actualPrice };
    return { cur: price.actualPrice, orig: price.compareAtPrice };
  }

  function searchAll(fields, filter) {
    var out = [];
    function page(cursor) {
      var search = cursor ? { cursorPaging: { limit: 100, cursor: cursor } }
        : { cursorPaging: { limit: 100 }, filter: filter || { visible: true } };
      return req("/stores/v3/products/search", { body: { fields: fields, search: search } }).then(function (r) {
        out = out.concat(r.products || []);
        var next = r.pagingMetadata && r.pagingMetadata.cursors && r.pagingMetadata.cursors.next;
        return next && r.pagingMetadata.hasNext !== false ? page(next) : out;
      });
    }
    return page(null);
  }

  var catsP = null;
  function fetchCategories() {
    if (catsP) return catsP;
    return (catsP = cached("categories", function () { return req("/categories/v1/categories/query", {
      // Hidden categories are requested too: the homepage helpers ("Homepage …") work even when hidden.
      body: { treeReference: { appNamespace: "@wix/stores" }, query: { cursorPaging: { limit: 100 } }, returnNonVisibleCategories: true }
    }).then(function (r) { return r.categories || []; }); }).then(function (cats) {
      // A category switched off in Wix (not shown in the online store) is left out everywhere:
      // menus, collection tabs, search and a product's categories. Its products still show under All.
      cats = cats.filter(function (c) { return c.visible !== false || NOT_A_COLLECTION.test(String(c.name || "").trim()); });
      indexCategories(cats); return cats;
    })
      .catch(function () { catsP = null; return []; }));
  }

  /* ---------- Collections = Wix Stores categories ----------
     Wix is the only source: every category in the Wix dashboard is a collection, shown under its Wix
     name, at /shop?c=<its Wix slug>, in the Wix dashboard's order, as soon as it has a product.
     Two categories with the same name are one collection (the first one's slug). Not listed: the
     homepage helper categories ("Homepage …") and "All Products". */
  var NOT_A_COLLECTION = /^(homepage\b|all products$)/i;
  var catByName = {}, catRank = {};
  var rankOf = function (c) { return (c.parentCategory || {}).index || 0; };
  function indexCategories(cats) {
    catByName = {}; catRank = {};
    cats.slice().sort(function (a, b) { return rankOf(a) - rankOf(b); }).forEach(function (c) {
      if (c && c.name && !catByName[norm(c.name)]) catByName[norm(c.name)] = c;
    });
    Object.keys(catByName).forEach(function (n) { if (catByName[n].slug) catRank[catByName[n].slug] = rankOf(catByName[n]); });
  }
  function categoryKey(name) {
    if (!name || NOT_A_COLLECTION.test(String(name).trim())) return "";
    var c = catByName[norm(name)];
    return (c && c.slug) || "";
  }
  // [{ key, name, count, intro, ids, image }] in the Wix dashboard's category order; ids = its Wix category
  // ids; image = the picture set on the category in Wix Stores ("" when it has none).
  // count = products a visitor can see (Wix's own count includes hidden products), so a category whose
  // products are all hidden isn't listed.
  function collections() {
    return Promise.all([fetchCategories(), loadCatalog().catch(function () { return []; })]).then(function (res) {
      var cats = res[0], shown = {}, seen = {}, out = [];
      (res[1] || []).forEach(function (p) { (p.cols || []).forEach(function (k) { shown[k] = (shown[k] || 0) + 1; }); });
      cats.slice().sort(function (a, b) {
        return ((a.parentCategory || {}).index || 0) - ((b.parentCategory || {}).index || 0);
      }).forEach(function (c) {
        var key = categoryKey(c.name);
        if (!key || !shown[key]) return;
        var pic = c.image ? img(c.image, 900, 1200) : "";
        if (seen[key]) { seen[key].ids.push(c._id || c.id); if (!seen[key].image) seen[key].image = pic; return; }
        seen[key] = { key: key, name: String(c.name).trim(), count: shown[key],
          intro: typeof c.description === "string" ? strip(c.description) : "", ids: [c._id || c.id], image: pic };
        out.push(seen[key]);
      });
      return out;
    });
  }

  /* Product order as arranged in the Wix dashboard (Categories → a category → drag products).
     categoryItems(id) -> product ids in that order; collectionOrder(key) -> the order for a site
     collection (its categories one after another).
     The order is each product's position in the category, as Wix's own store sorts it (the category's
     "list-items" list is not kept in that order, so it is not used).
     Always read live, so a re-arranged category shows on the very next page view; the saved copy is
     used only when Wix doesn't answer. */
  function categoryItems(id) {
    return liveFirst("order:" + id, function () {
      var out = [];
      function page(cursor) {
        return req("/stores/v3/products/search", { body: { search: {
          filter: { "allCategoriesInfo.categories": { $matchItems: [{ id: { $in: [id] } }] } },
          sort: [{ fieldName: "allCategoriesInfo.categories.index", selectItemsBy: [{ "allCategoriesInfo.categories.id": id }] }],
          cursorPaging: cursor ? { limit: 100, cursor: cursor } : { limit: 100 } } } })
          .then(function (r) {
            out = out.concat(((r && r.products) || []).map(function (p) { return p.id; }).filter(Boolean));
            var m = r && r.pagingMetadata, next = m && m.cursors && m.cursors.next;
            return next && m.hasNext !== false ? page(next) : out;
          });
      }
      return page(null);
    });
  }
  function collectionOrder(key) {
    return fetchCategories().then(function (cats) {
      var mine = cats.filter(function (c) {
        return key === "all" ? /^all products$/i.test(String(c.name || "").trim()) : categoryKey(c.name) === key;
      });
      return Promise.all(mine.map(function (c) { return categoryItems(c._id || c.id).catch(function () { return []; }); }));
    }).then(function (lists) {
      var out = [];
      lists.forEach(function (l) { l.forEach(function (id) { if (out.indexOf(id) < 0) out.push(id); }); });
      return out;
    });
  }
  // Products in the given order of ids; any not in it keep their place after those that are
  function inOrder(list, ids) {
    if (!ids || !ids.length) return list;
    var at = {}; ids.forEach(function (id, i) { at[id] = i; });
    return list.map(function (p, i) { return { p: p, k: p.id in at ? at[p.id] : ids.length + i }; })
      .sort(function (a, b) { return a.k - b.k; }).map(function (x) { return x.p; });
  }

  // Image set on the Wix Stores category behind a collection ("all" -> "All Products")
  function collectionImage(key) {
    return fetchCategories().then(function (cats) {
      var c = cats.filter(function (x) {
        return x.image && (key === "all" ? /^all products$/i.test(String(x.name || "").trim()) : categoryKey(x.name) === key);
      })[0];
      return c ? img(c.image, 1920, 800) : "";
    });
  }

  // A product's collections, in the Wix dashboard's category order (the first is its main one)
  function colKeysFor(catNames) {
    var keys = [];
    catNames.forEach(function (n) { var k = categoryKey(n); if (k && keys.indexOf(k) < 0) keys.push(k); });
    return keys.sort(function (a, b) { return (catRank[a] || 0) - (catRank[b] || 0); });
  }

  // Product photos are uploaded 2:3 and shown 2:3 (cards, product page), so Wix sends them whole, not trimmed
  function toProduct(raw, catNameById) {
    var media = [];
    var seen = {};
    [raw.media && raw.media.main].concat(((raw.media && raw.media.itemsInfo && raw.media.itemsInfo.items) || []).map(function (i) { return i.image || i; }))
      .forEach(function (m) { var u = img(m, 1000, 1500); if (u && !seen[u]) { seen[u] = 1; media.push(u); } });

    var minV = raw.variantSummary && raw.variantSummary.minPriceVariant;
    var sp = selling(minV && minV.price);
    var price = sp.cur ? num(sp.cur) : num(raw.actualPriceRange && raw.actualPriceRange.minValue);
    var origM = sp.orig || (raw.compareAtPriceRange && raw.compareAtPriceRange.minValue);
    var was = origM && num(origM) > price ? num(origM) : null;

    // Options & variants
    // A colour choice ("Swatch" option in Wix) carries its hex colour, and any choice can have photos
    // linked to it in Wix ("Connect images to choices"): the product page shows those when it's picked.
    var options = (raw.options || []).map(function (o) {
      var choices = ((o.choicesSettings && o.choicesSettings.choices) || []).filter(function (c) { return c.visible !== false; })
        .map(function (c) {
          var linked = [];
          (c.linkedMedia || []).forEach(function (m) {
            var u = img(m, 1000, 1500);
            if (u && linked.indexOf(u) < 0) linked.push(u);
            if (u && !seen[u]) { seen[u] = 1; media.push(u); } // a linked photo not in the gallery still shows
          });
          var hex = /^#[0-9a-f]{3,8}$/i.test(c.colorCode || "") ? c.colorCode : "";
          return { id: c.choiceId, name: c.name, inStock: c.inStock !== false, color: hex, media: linked };
        });
      return {
        id: o._id || o.id || o.name, name: o.name, choices: choices,
        swatch: o.optionRenderType === "SWATCH_CHOICES" || choices.some(function (c) { return c.color; })
      };
    });
    var variants = ((raw.variantsInfo && raw.variantsInfo.variants) || []).filter(function (v) { return v.visible !== false; }).map(function (v) {
      var ids = {};
      (v.choices || []).forEach(function (c) { if (c.optionChoiceIds) ids[c.optionChoiceIds.optionId] = c.optionChoiceIds.choiceId; });
      var vp = selling(v.price);
      return { id: v._id || v.id, choiceIds: ids, price: vp.cur ? num(vp.cur) : price, inStock: !(v.inventoryStatus && v.inventoryStatus.inStock === false) };
    });

    var cats = ((raw.directCategoriesInfo && raw.directCategoriesInfo.categories) || [])
      .map(function (c) { return catNameById[c.id] || ""; }).filter(Boolean);
    var info = (raw.infoSections || []).map(function (s) { return { title: s.title, text: strip(s.plainDescription) }; })
      .filter(function (s) { return s.text; });
    // Per-product detail panels, all from Wix: the product's Info Sections, then every bold heading
    // in its description ("Care", "Shipping", "Modest options"…). An Info Section wins over a
    // description heading with the same title.
    var descB = textBlocks(raw.plainDescription);
    // Info Sections keep their formatting (bold, italic, underline, lists, links) for the panels
    // (an Info Section whose whole text is bold, e.g. "Dry clean only.", still counts as text)
    var sections = (raw.infoSections || []).map(function (s) {
      var html = richHtml(s.plainDescription), blocks = textBlocks(s.plainDescription);
      if (!blocks.length && html) blocks = [{ title: "", text: strip(s.plainDescription) }];
      return { title: String(s.title || "").trim(), blocks: blocks, html: html };
    }).filter(function (s) { return s.title && s.blocks.length; });
    var infoTitles = sections.map(function (s) { return norm(s.title); });
    // A description heading is left out when an Info Section covers it, also under a longer
    // title ("Shipping" in the description, "Shipping & delivery" as the Info Section)
    var covered = function (t) {
      t = norm(t);
      return infoTitles.some(function (it) { return it === t || it.indexOf(t) === 0 || t.indexOf(it) === 0; });
    };
    descB.filter(function (b) { return b.title && !covered(b.title); }).forEach(function (b) {
      var same = sections.filter(function (s) { return norm(s.title) === norm(b.title); })[0];
      if (same) same.blocks.push({ title: "", text: b.text }); // same heading twice in the description
      else sections.push({ title: b.title, blocks: [{ title: "", text: b.text }] });
    });
    var intro = descB.filter(function (b) { return !b.title; });
    var sizeOpt = options.filter(function (o) { return /size/i.test(o.name); })[0];
    var ribbon = raw.ribbon && raw.ribbon.name;

    return {
      wix: true, id: raw._id || raw.id, h: raw.slug, name: raw.name, price: price, was: was,
      images: media.length ? media : [], imgs: media.length,
      cols: colKeysFor(cats), catNames: cats,
      occasion: cats.filter(function (c) { return !/^(all|under)/i.test(c); }).slice(0, 2).join(" · ") || "Made to measure",
      tag: ribbon || null,
      desc: blocksText(descB), descBlocks: descB, intro: intro, sections: sections,
      details: info.length ? info.map(function (s) { return s.title + ": " + s.text; }) : [],
      options: options, variants: variants,
      sizes: sizeOpt ? sizeOpt.choices.map(function (c) { return c.name; }) : [],
      soldOut: sizeOpt ? sizeOpt.choices.filter(function (c) { return !c.inStock; }).map(function (c) { return c.name; }) : [],
      // Sold out = nothing left to buy: no variant in stock, or every choice of an option (e.g. every size) sold out
      inStock: (variants.length ? variants.some(function (v) { return v.inStock; }) : !(raw.stock && (raw.stock.inStock === false || raw.stock.quantity === 0)))
        && !options.some(function (o) { return o.choices.length && o.choices.every(function (c) { return !c.inStock; }); }),
      swatch: "#6E1B2B", currency: raw.currency
    };
  }

  function loadCatalog() { return cached("catalog", loadCatalogLive); }
  function loadCatalogLive() {
    // Categories and products are requested together; names are joined once both arrive
    var fullP = searchAll(FULL_FIELDS).then(function (list) { return { ok: list }; }, function () { return { ok: null }; });
    return Promise.all([fetchCategories(), fullP]).then(function (res) {
      var cats = res[0];
      var byId = {}; cats.forEach(function (c) { byId[c._id || c.id] = c.name; });
      return (res[1].ok ? Promise.resolve(res[1].ok) : Promise.reject()).catch(function () {
        // Some field sets are not accepted on search: fall back to list fields + per-category lookups.
        return searchAll(LIST_FIELDS).then(function (list) {
          return Promise.all(cats.map(function (c) {
            return searchAll(["CURRENCY"], { $and: [{ visible: true }, { "allCategoriesInfo.categories": { $matchItems: [{ id: c._id || c.id }] } }] })
              .then(function (ps) { return { id: c._id || c.id, ps: ps }; }).catch(function () { return { id: c._id || c.id, ps: [] }; });
          })).then(function (groups) {
            var catsOf = {};
            groups.forEach(function (g) { g.ps.forEach(function (p) { var pid = p._id || p.id; (catsOf[pid] = catsOf[pid] || []).push({ id: g.id }); }); });
            list.forEach(function (p) { p.directCategoriesInfo = { categories: catsOf[p._id || p.id] || [] }; });
            return list;
          });
        });
      }).then(function (raws) {
        // A product that is completely sold out isn't shown anywhere (shop, homepage, search, counts)
        var list = raws.map(function (r) { return toProduct(r, byId); }).filter(function (p) { return p.inStock; });
        // Same order as "All Products" in the Wix dashboard
        return collectionOrder("all").then(function (ids) { return inOrder(list, ids); }, function () { return list; });
      });
    });
  }

  // Full product (variants/options) by slug, used by the product page
  function loadProduct(slug) {
    return Promise.all([fetchCategories(), req("/stores/v3/products/slug/" + encodeURIComponent(slug), { method: "GET", query: { fields: FULL_FIELDS } })])
      .then(function (res) {
        var byId = {}; res[0].forEach(function (c) { byId[c._id || c.id] = c.name; });
        return res[1] && res[1].product ? toProduct(res[1].product, byId) : null;
      }).catch(function (e) { if (e.status === 404) return null; throw e; });
  }

  /* ---------- Site content (Wix CMS) ----------
     Collection rows: Title = key (e.g. "hero.title"), Text, Image, Link.
     Returns { key: { text, image, link } }. Field keys are matched loosely so
     "text"/"Text"/"value" all work. The collection must allow "Anyone" to read. */
  function loadContent(collectionId) { return cached("loadContent:" + collectionId, function () { return loadContentLive(collectionId); }); }
  function loadContentLive(collectionId) {
    if (!collectionId) return Promise.resolve({});
    return req("/wix-data/v2/items/query", { body: { dataCollectionId: collectionId, query: { paging: { limit: 500 } } } })
      .then(function (r) {
        var out = {};
        ((r && r.dataItems) || []).forEach(function (it) {
          var d = it.data || {}, f = {};
          Object.keys(d).forEach(function (k) { f[norm(k)] = d[k]; });
          var key = String(f.title || f.key || "").trim();
          if (!key) return;
          var link = f.link || f.url || "";
          if (link && typeof link === "object") link = link.url || link.href || "";
          out[key] = { text: f.text != null ? String(f.text) : (f.value != null ? String(f.value) : ""), image: img(f.image, 1600, 2000), full: img(f.image, 3000, 3000, "fit"), ratio: ratioOf(f.image), link: String(link || ""),
            on: f.showtext === true || f.showtext === "true" };
        });
        return out;
      });
  }

  /* ---------- Instagram reels (CMS collection "Reels") ----------
     One row per reel: Reel Link (paste the reel's Instagram link), Sort Order (1, 2, 3 ... lowest
     first), Show (untick to hide it for now), Title (optional, only for you / screen readers).
     Returns [{ id, link, title }]; the homepage shows each with its cover from /reel-cover/<id>. */
  var REEL_ID = /instagram\.com\/(?:[A-Za-z0-9_.]+\/)?(?:reels?|p|tv)\/([A-Za-z0-9_-]{5,40})/i;
  function reelId(v) {
    if (v && typeof v === "object") v = v.url || v.href || v.link || "";
    var m = String(v || "").match(REEL_ID);
    return m ? m[1] : "";
  }
  function loadReels(collectionId) { return cached("loadReels:" + collectionId, function () { return loadReelsLive(collectionId); }); }
  function loadReelsLive(collectionId) {
    if (!collectionId) return Promise.resolve([]);
    return req("/wix-data/v2/items/query", { body: { dataCollectionId: collectionId, query: { paging: { limit: 100 } } } })
      .then(function (r) {
        var dateOf = function (v) { return Date.parse((v && (v.$date || v)) || "") || 0; };
        var seen = {};
        return ((r && r.dataItems) || []).map(function (it, idx) {
          var d = it.data || {}, f = {};
          Object.keys(d).forEach(function (k) { f[norm(k)] = d[k]; });
          var id = reelId(f.reellink || f.link || f.url || f.reel || f.instagramlink || f.instagram || f.title);
          var show = f.show != null ? f.show : f.visible;
          var order = Number(f.sortorder != null ? f.sortorder : f.order);
          var title = String(f.title || "").trim();
          return {
            id: id, link: "https://www.instagram.com/reel/" + id + "/",
            title: reelId(title) ? "" : title,
            show: show == null || show === "" || show === true || /^(yes|true|1|show)$/i.test(String(show)),
            order: isNaN(order) || f.sortorder === "" || f.order === "" ? Infinity : order,
            date: dateOf(f.createddate || it.createdDate), idx: idx
          };
        }).filter(function (x) {
          if (!x.id || !x.show || seen[x.id]) return false;
          seen[x.id] = true; return true;
        }).sort(function (a, b) { return a.order - b.order || a.date - b.date || a.idx - b.idx; })
          .map(function (x) { return { id: x.id, link: x.link, title: x.title }; });
      });
  }

  /* ---------- Product Details (CMS collection "Product Details", one row per product) ----------
     Product = reference to the Stores product; Product Details = rich text (bold, italic, underline,
     lists, links kept). Other columns are not used: shared panels are the products' Info Sections.
     Returns { forProduct(id) -> html or "" }. */
  function loadProductDetails(collectionId) { return cached("loadProductDetails:" + collectionId, function () { return loadProductDetailsLive(collectionId); }); }
  function loadProductDetailsLive(collectionId) {
    if (!collectionId) return Promise.resolve({});
    return req("/wix-data/v2/items/query", { body: { dataCollectionId: collectionId, query: { paging: { limit: 1000 } } } })
      .then(function (r) {
        var out = {};
        ((r && r.dataItems) || []).forEach(function (it) {
          var d = it.data || {}, f = {};
          Object.keys(d).forEach(function (k) { f[norm(k)] = d[k]; });
          var ref = f.product || f.productid;
          var id = String(ref && typeof ref === "object" ? (ref._id || ref.id || "") : (ref || ""));
          var v = f.productdetails != null ? f.productdetails : f.detailscraftsmanship;
          if (v && typeof v === "object") v = v.html || v.text || "";
          v = String(v || "");
          if (!/<[a-z][\s\S]*>/i.test(v)) v = v.split(/\n+/).map(function (t) { return t.trim(); }).filter(Boolean)
            .map(function (t) { return "<p>" + t.replace(/&/g, "&amp;").replace(/</g, "&lt;") + "</p>"; }).join("");
          var html = richHtml(v);
          if (id && html) out[id] = html;
        });
        return out;
      });
  }

  /* ---------- Homepage banners (CMS collection "Home Banners") ----------
     One row per banner: Image, Link, Sort Order (1, 2, 3 ... lowest first), Show (untick to hide),
     Title (describes the picture). Returns [{ src, srcset, ratio, link, title }] in order. */
  function loadBanners(collectionId) { return cached("loadBanners:" + collectionId, function () { return loadBannersLive(collectionId); }); }
  function loadBannersLive(collectionId) {
    if (!collectionId) return Promise.resolve([]);
    return req("/wix-data/v2/items/query", { body: { dataCollectionId: collectionId, query: { paging: { limit: 20 } } } })
      .then(function (r) {
        return ((r && r.dataItems) || []).map(function (it, idx) {
          var d = it.data || {}, f = {};
          Object.keys(d).forEach(function (k) { f[norm(k)] = d[k]; });
          var pic = f.image || f.banner || f.photo;
          var ratio = ratioOf(pic) || 2, link = f.link || f.url || "";
          if (link && typeof link === "object") link = link.url || link.href || "";
          link = String(link || "").trim();
          if (link && !/^(\/|https?:\/\/)/i.test(link)) link = "";
          var show = f.show != null ? f.show : f.visible;
          var order = Number(f.sortorder);
          var src = function (w) { return img(pic, w, Math.round(w / ratio), "fill"); };
          return {
            src: src(1600), srcset: [800, 1200, 1600, 2400, 3000].map(function (w) { return src(w) + " " + w + "w"; }).join(", "),
            ratio: ratio, link: link, title: String(f.title || "").trim(), has: !!rawMedia(pic),
            show: show == null || show === "" || show === true, order: isNaN(order) || f.sortorder === "" || f.sortorder == null ? Infinity : order, idx: idx
          };
        }).filter(function (b) { return b.show && b.has; })
          .sort(function (a, b) { return a.order - b.order || a.idx - b.idx; })
          .map(function (b) { return { src: b.src, srcset: b.srcset, ratio: b.ratio, link: b.link, title: b.title }; });
      });
  }

  /* ---------- Homepage lookbook (CMS collection "Homepage Lookbook") ----------
     One row: Heading (the section title; *word* = italic) and Products (a multi-reference to the
     store's products, picked from all of them, in the order they're listed). The first row with
     a heading or products is used. Returns { title, productIds: [...] }, or null with no row. */
  /* ---------- Hand-picked homepage products (CMS tables "Homepage Lookbook", "Homepage Wedding Edit",
     "Homepage Bridal Circle") ----------
     One row: Title/Heading and Products (picked from the store, in order). Returns
     { title, productIds } or null when the table is empty. */
  function loadPicks(collectionId) { return cached("loadPicks:" + collectionId, function () { return loadPicksLive(collectionId); }); }
  function loadPicksLive(collectionId) {
    if (!collectionId) return Promise.resolve(null);
    return req("/wix-data/v2/items/query", { body: {
      dataCollectionId: collectionId, query: { paging: { limit: 10 } },
      referencedItemOptions: [{ fieldName: "products", limit: 50 }]
    } }).then(function (r) {
      var rows = ((r && r.dataItems) || []).map(function (it) {
        var d = it.data || {}, f = {};
        Object.keys(d).forEach(function (k) { f[norm(k)] = d[k]; });
        var refs = [].concat(f.products || f.product || []);
        return {
          title: String(f.title || f.heading || "").trim(),
          productIds: refs.map(function (x) { return String((x && typeof x === "object" ? (x._id || x.id) : x) || ""); })
            .filter(Boolean)
        };
      }).filter(function (x) { return x.title || x.productIds.length; });
      return rows[0] || null;
    });
  }

  /* ---------- Homepage tiles (CMS collection "Homepage Tiles") ----------
     One row per tile: Category (picked from the Wix Stores categories; the tile shows its name and a photo of
     its product no. 1 in Wix Stores), Sort Order, Show, and Tile Name (the row's name in the CMS; also matched to a
     category name when Category is empty). Returns [{ categoryId, category }] in order, hidden rows left out. */
  function loadTiles(collectionId) { return cached("loadTiles:" + collectionId, function () { return loadTilesLive(collectionId); }); }
  function loadTilesLive(collectionId) {
    if (!collectionId) return Promise.resolve([]);
    return req("/wix-data/v2/items/query", { body: { dataCollectionId: collectionId, query: { paging: { limit: 20 } } } })
      .then(function (r) {
        return ((r && r.dataItems) || []).map(function (it, idx) {
          var d = it.data || {}, f = {};
          Object.keys(d).forEach(function (k) { f[norm(k)] = d[k]; });
          var refId = function (ref) { return String((ref && typeof ref === "object" ? (ref._id || ref.id) : ref) || ""); };
          var order = Number(f.sortorder);
          return {
            categoryId: refId(f.category),
            category: String(f.title || "").trim(),
            show: f.show !== false && !/^(no|false|hide|0)$/i.test(String(f.show)),
            order: isNaN(order) ? 1e6 + idx : order
          };
        }).filter(function (t) { return t.show && (t.categoryId || t.category); })
          .sort(function (a, b) { return a.order - b.order; })
          .map(function (t) { return { categoryId: t.categoryId, category: t.category }; });
      });
  }

  /* ---------- Menu bar items (CMS collection "Navbar") ----------
     Fields: Title, Category (Wix Stores category name), Link (used when there's no Category),
     Sort Order, Show. Returns [{ label, category, link }] in order, hidden rows left out. */
  function loadNavbar(collectionId) { return cached("loadNavbar:" + collectionId, function () { return loadNavbarLive(collectionId); }); }
  function loadNavbarLive(collectionId) {
    if (!collectionId) return Promise.resolve([]);
    return req("/wix-data/v2/items/query", { body: { dataCollectionId: collectionId, query: { paging: { limit: 50 } } } })
      .then(function (r) {
        return ((r && r.dataItems) || []).map(function (it, idx) {
          var d = it.data || {}, f = {};
          Object.keys(d).forEach(function (k) { f[norm(k)] = d[k]; });
          var link = f.link || f.url || "";
          if (link && typeof link === "object") link = link.url || link.href || "";
          var show = f.show != null ? f.show : f.visible;
          var order = Number(f.sortorder != null ? f.sortorder : f.order);
          return {
            label: String(f.title || f.name || f.category || "").trim(),
            category: String(f.category || f.collection || "").trim(),
            link: String(link || "").trim(),
            show: show == null || show === "" || show === true || /^(yes|true|1|show)$/i.test(String(show)),
            order: isNaN(order) || f.sortorder === "" || f.order === "" ? Infinity : order, idx: idx
          };
        }).filter(function (x) { return x.show && x.label && (x.category || x.link); })
          .sort(function (a, b) { return a.order - b.order || a.idx - b.idx; })
          .map(function (x) { return { label: x.label, category: x.category, link: x.link }; });
      });
  }

  /* ---------- Bride gallery (CMS collection of customer photos, not products) ----------
     Fields: Title (bride's name), Photo (image), Caption, Outfit she wore (reference to a
     Wix Stores product), Outfit Link (fallback), Her review, Stars (1-5), Show on Homepage, Sort Order. */
  function loadBrides(collectionId) { return cached("loadBrides:" + collectionId, function () { return loadBridesLive(collectionId); }); }
  function loadBridesLive(collectionId) {
    if (!collectionId) return Promise.resolve([]);
    return req("/wix-data/v2/items/query", { body: { dataCollectionId: collectionId, query: { paging: { limit: 200 } } } })
      .then(function (r) {
        var dateOf = function (v) { return Date.parse((v && (v.$date || v)) || "") || 0; };
        return ((r && r.dataItems) || []).map(function (it) {
          var d = it.data || {}, f = {};
          Object.keys(d).forEach(function (k) { f[norm(k)] = d[k]; });
          var link = f.outfitlink || f.outfit || f.link || "";
          if (link && typeof link === "object") link = link.url || link.href || "";
          var home = f.showonhomepage != null ? f.showonhomepage : (f.homepage != null ? f.homepage : f.featured);
          var order = Number(f.sortorder != null ? f.sortorder : f.order);
          var prod = f.product || f.outfitproduct || "";
          if (prod && typeof prod === "object") prod = prod._id || prod.id || "";
          var stars = Math.round(Number(f.rating || f.stars));
          return {
            name: String(f.title || f.name || "").trim(),
            caption: String(f.caption || f.text || "").trim(),
            photo: img(f.photo || f.image, 1000, 1250),
            thumb: img(f.photo || f.image, 600, 600),
            link: String(link || ""),
            productId: String(prod || ""),
            review: String(f.review || "").trim(),
            rating: stars >= 1 && stars <= 5 ? stars : 0,
            home: home === true || /^(yes|true|1)$/i.test(String(home || "")),
            order: isNaN(order) || f.sortorder === "" ? Infinity : order,
            date: dateOf(f.createddate || it.createdDate)
          };
        }).filter(function (b) { return b.photo; })
          .sort(function (a, b) { return a.order - b.order || b.date - a.date; });
      });
  }

  /* ---------- Cart (eCom Cart V2) ---------- */
  var CART = "/ecom/v2/carts/current";
  var PENDING_KEY = "ss-pending-checkout"; // the checkout the buyer was last sent to pay
  function money(m) { if (!m) return 0; var n = Number(m.convertedAmount != null ? m.convertedAmount : m.amount); return isNaN(n) ? 0 : n; }
  function toCart(raw) {
    if (!raw) return { id: "", lines: [], count: 0, subtotal: 0 };
    var txt = function (v) { return v && typeof v === "object" ? (v.translated || v.original || "") : (v || ""); };
    var lines = (raw.lineItems || []).map(function (li) {
      var a = li.attributes || {};
      var pr = li.pricing || {};
      var qty = (li.quantityInfo && li.quantityInfo.confirmedQuantity) || li.quantity || 1;
      var unit = money(pr.unitPrice || li.price);
      var total = pr.totalPrice ? money(pr.totalPrice) : unit * qty;
      var desc = ((a.descriptionLines || li.descriptionLines) || []).map(function (d) {
        var n = txt(d.name), v = txt(d.plainText) || txt(d.colorInfo) || txt(d.value);
        return n && v ? n + ": " + v : v;
      }).filter(Boolean).join(" · ");
      var url = a.url || li.url;
      return {
        lineId: li._id || li.id, name: txt(li.productName) || txt(li.name) || "Item", qty: qty, unit: unit, total: total, desc: desc,
        image: img(a.image || li.image, 200, 260),
        slug: url && (url.relativePath || (typeof url === "string" ? url : "")) ? String(url.relativePath || url).split("/").pop() : "",
        productId: (li.catalogReference || (li.source && li.source.catalogReference) || {}).catalogItemId,
        ref: li.catalogReference || (li.source && li.source.catalogReference) || null,
        ok: !li.status || li.status === "IN_STOCK"
      };
    });
    var sub = raw.subtotal ? money(raw.subtotal) : lines.reduce(function (s, l) { return s + l.total; }, 0);
    return { id: raw._id || raw.id, lines: lines, count: lines.reduce(function (s, l) { return s + l.qty; }, 0), subtotal: sub };
  }
  var lastCartId = "";
  function getCart() {
    return req(CART, { method: "GET" }).then(function (r) { var c = toCart(r && r.cart); if (c.id) lastCartId = c.id; return c; })
      .catch(function (e) { if (e.status === 404) return toCart(null); throw e; });
  }
  function addToCart(productId, variantId, qty) {
    var ref = { catalogItemId: productId, appId: STORES_APP_ID };
    if (variantId) ref.options = { variantId: variantId };
    return req(CART + "/add-line-items", { body: { catalogItems: [{ quantity: qty || 1, catalogReference: ref }] } })
      .then(function (r) {
        // A refused add still returns 200 — check the line actually landed.
        var c = toCart(r && r.cart);
        var line = c.lines.filter(function (l) { return l.productId === productId; })[0];
        if (!line || !line.ok) throw new Error("Sorry, this size is out of stock right now.");
        return c;
      });
  }
  function updateLine(lineId, qty) {
    if (qty < 1) return removeLine(lineId);
    return req(CART + "/update-line-items", { body: { lineItems: [{ lineItemId: lineId, quantity: { newQuantity: qty } }] } })
      .then(function (r) { return toCart(r && r.cart); });
  }
  function removeLine(lineId) {
    return req(CART + "/remove-line-items", { body: { lineItemIds: [lineId] } }).then(function (r) { return toCart(r && r.cart); });
  }
  /* ---------- Order (eCom Orders V1) — the bill shown after payment ----------
     Wix sends the buyer to thankYouPageUrl?orderId=…; the same visitor token that
     placed the order may read it. */
  function toAddress(dest) {
    dest = dest || {};
    var a = dest.address || {}, c = dest.contactDetails || {};
    var street = a.streetAddress ? [a.streetAddress.number, a.streetAddress.name].filter(Boolean).join(" ") : "";
    var region = String(a.subdivisionFullname || a.subdivision || "").replace(/^[A-Z]{2}-/, "");
    var lines = [a.addressLine1 || a.addressLine || street, a.addressLine2,
      [a.city, region].filter(Boolean).join(", ") + (a.postalCode ? " – " + a.postalCode : ""),
      a.countryFullname || (a.country === "IN" ? "India" : a.country)].map(function (s) { return String(s || "").trim(); }).filter(Boolean);
    return {
      name: [c.firstName, c.lastName].filter(Boolean).join(" "), firstName: c.firstName || "",
      company: c.company || "", phone: c.phone || "", lines: lines
    };
  }
  function toOrder(o) {
    var txt = function (v) { return v && typeof v === "object" ? (v.translated || v.original || "") : (v || ""); };
    var ps = o.priceSummary || {};
    var items = (o.lineItems || []).map(function (li) {
      var qty = li.quantity || 1;
      var total = money(li.totalPriceBeforeTax || li.totalPriceAfterTax) || money(li.price) * qty;
      return {
        name: txt(li.productName) || "Item", qty: qty, unit: money(li.price), total: total,
        desc: (li.descriptionLines || []).map(function (d) {
          var n = txt(d.name), v = txt(d.plainText) || txt(d.colorInfo) || txt(d.value);
          return n && v ? n + ": " + v : v;
        }).filter(Boolean),
        sku: (li.physicalProperties && li.physicalProperties.sku) || "",
        image: img(li.image || li.media, 160, 200)
      };
    });
    var coupons = (o.appliedDiscounts || []).map(function (d) { return d.coupon && (d.coupon.code || d.coupon.name); }).filter(Boolean);
    var ship = o.shippingInfo || {};
    var dest = (ship.logistics && ship.logistics.shippingDestination) || ship.shippingDestination || ship.shipmentDetails; // order | checkout
    return {
      id: o._id || o.id, checkoutId: o.checkoutId || "", number: String(o.number || ""), date: o.createdDate || o._createdDate || "",
      currency: o.currency || "INR", email: (o.buyerInfo && o.buyerInfo.email) || "",
      paid: o.paymentStatus === "PAID", paymentStatus: o.paymentStatus || "", status: o.status || "",
      fulfillment: o.fulfillmentStatus || "", note: o.buyerNote || "",
      items: items,
      subtotal: money(ps.subtotal), shipping: money(ps.shipping), tax: money(ps.tax),
      discount: money(ps.discount), total: money(ps.total), taxIncluded: !!o.taxIncludedInPrices, coupons: coupons,
      shipMethod: txt(ship.title) || txt(ship.selectedCarrierServiceOption && ship.selectedCarrierServiceOption.title), deliveryTime: (ship.logistics && ship.logistics.deliveryTime) || "",
      billTo: toAddress(o.billingInfo), shipTo: dest ? toAddress(dest) : null
    };
  }
  // A checkout, read back when the buyer leaves Wix payment without paying.
  // completed=true means an order was placed from it after all.
  function getCheckout(id) {
    return req("/ecom/v1/checkouts/" + encodeURIComponent(id), { method: "GET" }).then(function (r) {
      var k = r && r.checkout;
      if (!k) throw new Error("We couldn't find this checkout.");
      var c = toOrder(k);
      c.checkoutId = c.id; c.completed = !!k.completed;
      c.couponRefs = (k.appliedDiscounts || []).map(function (d) {
        return d.coupon && { id: d.coupon.id || d.coupon._id, code: d.coupon.code || d.coupon.name || "" };
      }).filter(function (x) { return x && x.id; });
      return c;
    });
  }

  /* ---------- Promo codes ----------
     Coupons made in the Wix dashboard (Marketing → Coupons). The code goes on the bag (Cart V2); the
     bag and its checkout share one id, so the checkout's total (what Razorpay charges, read on the
     server) already has the discount. Both calls resolve with the checkout read back from Wix. */
  var COUPON_ERRORS = {
    INVALID_COUPON_CODE: "This promo code isn't valid.",
    COUPON_EXPIRED: "This promo code has expired.",
    COUPON_NOT_ACTIVE: "This promo code isn't active yet.",
    COUPON_USAGE_EXCEEDED: "This promo code has been fully used.",
    COUPON_LIMIT_PER_CUSTOMER_EXCEEDED: "You've already used this promo code.",
    COUPON_DOES_NOT_APPLY: "This promo code doesn't apply to the pieces in your bag."
  };
  function applyCoupon(checkoutId, code) {
    code = String(code || "").trim();
    if (!code) return Promise.reject(new Error("Enter a promo code."));
    var own = checkoutId && lastCartId && checkoutId !== lastCartId;
    return (own
      ? req("/ecom/v1/checkouts/" + encodeURIComponent(checkoutId), { method: "PATCH", body: { checkout: {}, couponCode: code } })
      : req(CART + "/add-coupon", { body: { coupon: { code: code } } })).catch(function (e) {
      if (e.code === "ERROR_COUPON_DOES_NOT_EXIST") e.code = "INVALID_COUPON_CODE";
      throw new Error(COUPON_ERRORS[e.code] || (e.status === 400 || e.status === 404 ? "This promo code can't be used on this bag." : "Couldn't apply the code. Please try again."));
    }).then(function () { return getCheckout(checkoutId); }).then(function (k) {
      if (!k.couponRefs.length) throw new Error("This promo code can't be used on this bag.");
      return k;
    });
  }
  function removeCoupon(checkoutId, couponId) {
    var own = checkoutId && lastCartId && checkoutId !== lastCartId;
    return (own ? req("/ecom/v1/checkouts/" + encodeURIComponent(checkoutId) + "/remove-coupon", { body: {} })
      : req(CART + "/remove-coupon", { body: { couponId: couponId } })).then(function () { return getCheckout(checkoutId); });
  }
  // Record an unpaid, abandoned checkout in a Wix CMS collection ("Anyone" must be allowed to add).
  function recordCancellation(collectionId, data) {
    if (!collectionId) return Promise.reject(new Error("No cancellations collection configured."));
    return req("/wix-data/v2/items", { body: { dataCollectionId: collectionId, dataItem: { data: data } } });
  }

  function getOrder(id) {
    return req("/ecom/v1/orders/" + encodeURIComponent(id), { method: "GET" }).then(function (r) {
      if (!r || !r.order) throw new Error("We couldn't find this order.");
      return toOrder(r.order);
    });
  }

  // Empty the bag once its order is placed. Only touches the bag the order came from
  // (Wix uses the same id for the cart and its checkout), so a newer bag is left alone.
  function clearCart(fromCheckoutId) {
    return getCart().then(function (cart) {
      if (!cart.lines.length) return cart;
      var part = readPart(), ids = cart.lines.map(function (l) { return l.lineId; });
      if (fromCheckoutId && part && part.id === fromCheckoutId) {
        ids = ids.filter(function (id) { return part.lines.indexOf(id) > -1; });
        writePart(null);
        if (!ids.length) return cart;
      } else if (fromCheckoutId && cart.id !== fromCheckoutId) return cart;
      return req(CART + "/remove-line-items", { body: { lineItemIds: ids } })
        .then(function (r) { return toCart(r && r.cart); });
    });
  }

  /* ---------- Delivery address ----------
     addr = { email, firstName, lastName, phone (10 digits), line1, line2, city, state ("IN-MH"), pin }.
     Wix uses the same id for the cart and its checkout, so the address typed on our bag
     goes straight onto the Wix checkout and its form opens filled in. */
  function shipDestination(addr) {
    return {
      address: { country: "IN", subdivision: addr.state, city: addr.city, postalCode: addr.pin,
        addressLine: addr.line1, addressLine2: addr.line2 || undefined },
      contactDetails: { firstName: addr.firstName, lastName: addr.lastName, phone: "+91" + addr.phone }
    };
  }
  function setCheckoutAddress(checkoutId, addr) {
    var dest = shipDestination(addr);
    return req("/ecom/v1/checkouts/" + encodeURIComponent(checkoutId), { method: "PATCH", body: { checkout: {
      buyerInfo: { email: addr.email }, shippingInfo: { shippingDestination: dest }, billingInfo: dest
    } } });
  }
  /* A customer's default address as a row in a Wix CMS collection. "Anyone" may add, update and
     delete, but only Admin may read: nobody can list rows, so a row can only be changed by the
     browser that holds its (random) id, i.e. the customer who saved it.
     saveAddress(coll, addr, rowId) updates that row (or adds one) and resolves with the row id. */
  function addressData(addr) {
    return {
      title: (addr.firstName + " " + addr.lastName).trim(), email: addr.email, phone: "+91 " + addr.phone,
      addressLine: addr.line1, addressLine2: addr.line2 || "", city: addr.city,
      state: addr.stateName || addr.state, pinCode: addr.pin, country: "India", savedOn: new Date().toISOString()
    };
  }
  function saveAddress(collectionId, addr, rowId) {
    if (!collectionId) return Promise.reject(new Error("No addresses collection configured."));
    var data = addressData(addr);
    var add = function () {
      return req("/wix-data/v2/items", { body: { dataCollectionId: collectionId, dataItem: { data: data } } })
        .then(function (r) { return (r && r.dataItem && (r.dataItem.id || r.dataItem._id)) || ""; });
    };
    if (!rowId) return add();
    data._id = rowId;
    return req("/wix-data/v2/items/" + encodeURIComponent(rowId), { method: "PUT",
      body: { dataCollectionId: collectionId, dataItem: { id: rowId, data: data } } })
      .then(function () { return rowId; }, function (e) { if (e.status === 404) return add(); throw e; });
  }
  function deleteAddress(collectionId, rowId) {
    if (!collectionId || !rowId) return Promise.resolve();
    return req("/wix-data/v2/items/" + encodeURIComponent(rowId), { method: "DELETE", query: { dataCollectionId: collectionId } })
      .catch(function (e) { if (e.status !== 404) throw e; });
  }

  /* ---------- Checking out only some pieces of the bag ----------
     The whole bag pays through the bag's own checkout (same id as the bag). When the customer unticks
     pieces, the ticked ones get a checkout of their own (live-checked: visitors may create one; the bag is
     untouched). It's kept in localStorage and reused while the same pieces stay ticked; once paid, only those
     pieces leave the bag (clearCart). */
  var PART_KEY = "ss-part-checkout";
  function readPart() { try { return JSON.parse(localStorage.getItem(PART_KEY) || "null"); } catch (e) { return null; } }
  function writePart(p) { try { if (p) localStorage.setItem(PART_KEY, JSON.stringify(p)); else localStorage.removeItem(PART_KEY); } catch (e) { /* private mode */ } }
  // Resolves with the checkout id for the ticked lines (lineIds; null = the whole bag).
  function checkoutFor(lineIds) {
    return getCart().then(function (cart) {
      if (!cart.id || !cart.lines.length) throw new Error("Your bag is empty.");
      var pick = lineIds ? cart.lines.filter(function (l) { return lineIds.indexOf(l.lineId) > -1; }) : cart.lines;
      if (!pick.length) throw new Error("Tick at least one piece to check out.");
      if (pick.length === cart.lines.length) return cart.id;
      var sig = pick.map(function (l) { return l.lineId + "x" + l.qty; }).sort().join(","), part = readPart();
      var reuse = part && part.sig === sig && part.cart === cart.id
        ? getCheckout(part.id).then(function (k) { return k.completed ? "" : part.id; }, function () { return ""; })
        : Promise.resolve("");
      return reuse.then(function (id) {
        if (id) return id;
        var items = pick.filter(function (l) { return l.ref; }).map(function (l) { return { quantity: l.qty, catalogReference: l.ref }; });
        return req("/ecom/v1/checkouts", { body: { lineItems: items, channelType: "WEB" } }).then(function (r) {
          var k = r && r.checkout, kid = k && (k.id || k._id);
          if (!kid) throw new Error("Checkout is not available right now.");
          writePart({ id: kid, sig: sig, cart: cart.id, lines: pick.map(function (l) { return l.lineId; }) });
          return kid;
        });
      });
    });
  }

  // Buying needs an account: a guest (or an expired login) goes to the login card, then back to the checkout page
  function loginToBuy() {
    location.href = "/account?back=" + encodeURIComponent("/secure-checkout");
    return new Promise(function () {}); // the page is leaving
  }
  function checkout(addr, onStep, checkoutId) {
    if (!isMember()) return loginToBuy();
    return getCart().then(function (cart) {
      if (!cart.id || !cart.lines.length) throw new Error("Your bag is empty.");
      var co = { id: checkoutId || cart.id };
      // If Wix refuses the address the customer just types it on the Wix checkout instead.
      return addr ? setCheckoutAddress(co.id, addr).then(function () { return co; }, function (e) {
        console.warn("[Sanjh Shringar] Couldn't pre-fill the checkout address:", e && e.message); return co;
      }) : co;
    }).then(function (co) {
      // Razorpay right here when the server is set up for it; otherwise Wix's own checkout pages
      return payHere(co.id, onStep).then(function (done) { if (!done) return wixCheckout(co); });
    });
  }

  /* ---------- Pay with Razorpay on our own page ----------
     /api/pay/start (server/entry.mjs) opens a Razorpay order for the bag's Wix checkout total. Razorpay's
     window takes the payment; /api/pay/confirm checks it and records the paid order in Wix, then the
     customer lands on the bill. Resolves false when the server isn't set up for it (use Wix checkout). */
  var RZP_JS = "https://checkout.razorpay.com/v1/checkout.js";
  var rzpLoad = null;
  function loadRazorpay() {
    if (window.Razorpay) return Promise.resolve();
    if (!rzpLoad) rzpLoad = new Promise(function (ok, fail) {
      var s = document.createElement("script");
      s.src = RZP_JS; s.async = true;
      s.onload = function () { ok(); };
      s.onerror = function () { rzpLoad = null; fail(new Error("The payment window couldn't load. Please check your connection and try again.")); };
      document.head.appendChild(s);
    });
    return rzpLoad;
  }
  function postJson(path, body) {
    return fetch(location.origin + path, { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) { j = j || {}; j.httpStatus = r.status; return j; });
      });
  }
  var PAID_KEY = "ss-rzp-paid";   // Razorpay's success reply, handed from the checkout page to the receipt page
  function paidReply(paymentId) {
    try {
      var r = JSON.parse(localStorage.getItem(PAID_KEY) || "null");
      return r && r.razorpay_payment_id === paymentId ? r : null;
    } catch (e) { return null; }
  }
  function forgetPaidReply() { try { localStorage.removeItem(PAID_KEY); } catch (e) { /* unavailable */ } }
  function confirmPayment(resp, tries) {
    return postJson("/api/pay/confirm", resp).then(function (j) {
      if (j.httpStatus === 200 && j.orderId) return j;
      if (j.code === "DUPLICATE_PAYMENT" && j.orderId) return j;   // bag already paid: show that order (this payment gets refunded)
      // Recording can race Razorpay's own notice to the server; a short wait usually settles it
      if (j.httpStatus >= 500 && tries > 1) return new Promise(function (r) { setTimeout(r, 2500); }).then(function () { return confirmPayment(resp, tries - 1); });
      throw new Error(j.error || "We couldn't confirm your payment. Please contact us before paying again.");
    }, function () {
      if (tries > 1) return new Promise(function (r) { setTimeout(r, 2500); }).then(function () { return confirmPayment(resp, tries - 1); });
      throw new Error("Your connection dropped while confirming the payment. Please contact us before paying again; reference " + resp.razorpay_payment_id + ".");
    });
  }
  function payHere(checkoutId, onStep) {
    var step = onStep || function () {};
    return token().then(function (tok) {
      return postJson("/api/pay/start", { checkoutId: checkoutId, accessToken: tok });
    }).then(function (s) {
      if (s.code === "LOGIN_REQUIRED") return loginToBuy();
      // Server not set up (or an older server without this route): Wix checkout
      if (s.httpStatus === 404 || s.httpStatus === 405 || s.code === "NOT_READY" || s.code === "NEED_ADDRESS") return false;
      if (s.code === "ALREADY_ORDERED" && s.orderId) {   // already paid for: show its receipt rather than take a second payment
        location.href = "/order?orderId=" + encodeURIComponent(s.orderId);
        return true;
      }
      if (s.httpStatus !== 200 || !s.orderId) throw new Error(s.error || "Payment couldn't start. Please try again.");
      return loadRazorpay().then(function () {
        return new Promise(function (resolve, reject) {
          var paid = false;
          var rzp = new window.Razorpay({
            key: s.keyId, order_id: s.orderId, amount: s.amount, currency: s.currency,
            name: "Sanjh Shringar", description: s.items + (s.items === 1 ? " item" : " items"),
            image: location.origin + "/assets/logo.png",
            prefill: s.prefill || {}, theme: { color: "#B3164F" },
            modal: { confirm_close: true, ondismiss: function () {
              // Closed without paying: the "Payment cancelled" page (same as leaving Wix's checkout), which shows
              // what wasn't charged, offers to try again and records the attempt in the CMS
              if (paid) return;
              try { localStorage.setItem(PENDING_KEY, JSON.stringify({ id: checkoutId, at: Date.now() })); } catch (e) { /* private mode */ }
              location.href = "/payment-cancelled?via=razorpay";
              resolve(true);
            } },
            handler: function (resp) {
              // Paid: go straight to the receipt page, which records the order with the server and shows the bill
              paid = true;
              try { localStorage.setItem(PAID_KEY, JSON.stringify(resp)); } catch (e) { /* private mode: the webhook still records it */ }
              location.href = "/order?paid=razorpay&pay=" + encodeURIComponent(resp.razorpay_payment_id);
              resolve(true);
            }
          });
          rzp.on("payment.failed", function () { /* Razorpay shows the reason and lets the customer retry */ });
          step("Opening payment…");
          rzp.open();
        });
      });
    });
  }

  function wixCheckout(cart) {
    return Promise.resolve().then(function () {
      var origin = location.origin;
      // Paid -> thankYouPageUrl. Leaving payment, or "back to bag" inside Wix checkout -> the cancelled view.
      var body = { ecomCheckout: { checkoutId: cart.id }, callbacks: {
        thankYouPageUrl: origin + "/order",
        postFlowUrl: origin + "/payment-cancelled",
        cartPageUrl: origin + "/payment-cancelled?via=bag"
      } };
      try { localStorage.setItem(PENDING_KEY, JSON.stringify({ id: cart.id, at: Date.now() })); } catch (e) { /* private mode */ }
      // Wix documents two paths for the redirect-session API; try the headless one, then the documented REST path.
      return req("/headless/v1/redirect-session", { body: body })
        .catch(function () { return req("/redirect-session/v1/redirect-session", { body: body }); })
        .then(function (r) {
          var url = r && r.redirectSession && r.redirectSession.fullUrl;
          if (!url) throw new Error("Checkout is not available right now.");
          location.href = url;
        });
    });
  }

  /* ---------- Customer accounts (Wix Members) ----------
     Login and sign-up happen in our own card (see exchangeSessionToken); W.login() is the fallback
     that opens Wix's own login page (OAuth with PKCE). Either way Wix sends the
     customer back to /account?code=…, where the code becomes a member token. The token replaces
     the visitor token, so the bag, checkout and orders all belong to the member from then on.
     The return address must be allowed in Wix: Headless Settings → OAuth app → allowed redirect URIs. */
  var AUTH_KEY = "ss-auth-pending";
  function b64url(bytes) {
    var s = ""; bytes = new Uint8Array(bytes);
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function randomStr(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return b64url(a); }
  function isMember() { var t = loadTok(); return !!(t && t.member); }
  function loginRedirectUri() { return location.origin + "/account"; }
  /* Wix's built-in sign-in connections. Passing one as `idp` sends the customer straight to Google /
     Facebook and back, skipping Wix's own login page. */
  var IDP = { google: "0e6a50f5-b523-4e29-990d-f37fa2ffdd69", facebook: "3ecad13f-52c3-483d-911f-31dbcf2a6d23" };
  // mode: "login", "signup", "google" or "facebook"; back: the page to return to afterwards
  function login(back, mode) {
    if (!/^\/(?!\/)/.test(back || "")) back = ""; // pages on this site only
    var verifier = randomStr(48), state = randomStr(16), redirectUri = loginRedirectUri();
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)).then(function (hash) {
      return getCart().catch(function () { return { lines: [] }; }).then(function (cart) {
        var carry = cart.lines.filter(function (l) { return l.ref && l.ok; }).map(function (l) { return { ref: l.ref, qty: l.qty }; });
        try { localStorage.setItem(AUTH_KEY, JSON.stringify({ verifier: verifier, state: state, redirectUri: redirectUri, back: back || "", carry: carry, at: Date.now() })); } catch (e) { /* private mode */ }
        var authRequest = { clientId: CLIENT_ID, redirectUri: redirectUri, codeChallenge: b64url(hash), codeChallengeMethod: "S256",
          responseMode: "query", responseType: "code", scope: "offline_access", state: state };
        if (IDP[mode]) authRequest.idp = IDP[mode];
        var auth = { authRequest: authRequest };
        if (!IDP[mode]) auth.prompt = mode === "signup" ? "registration" : "login";
        return req("/redirect-session/v1/redirect-session", { body: { auth: auth, callbacks: { postFlowUrl: location.href } } });
      });
    }).then(function (r) {
      var url = r && r.redirectSession && r.redirectSession.fullUrl;
      if (!url) throw new Error("Login is not available right now.");
      location.href = url;
    });
  }
  // On /account?code=…&state=…: turn the code into a member token. Resolves with { back } or null when there's no login to finish.
  function finishLogin(params) {
    var code = params.get("code"), state = params.get("state"), err = params.get("error");
    var p = null;
    try { p = JSON.parse(localStorage.getItem(AUTH_KEY)); } catch (e) { p = null; }
    if (!code && !err) return Promise.resolve(null);
    try { localStorage.removeItem(AUTH_KEY); } catch (e) { /* unavailable */ }
    if (err) return Promise.reject(new Error(params.get("error_description") || "Login was cancelled."));
    if (!p || p.state !== state) return Promise.reject(new Error("This login link has expired. Please log in again."));
    return mint({ grantType: "authorization_code", code: code, codeVerifier: p.verifier, redirectUri: p.redirectUri }).then(function (t) {
      return completeMemberToken(t, p.carry || []).then(function () { return { back: p.back || "" }; });
    });
  }
  function completeMemberToken(t, carry) {
    t.member = true; saveTok(t); pending = null;
    var move = !(carry && carry.length) ? Promise.resolve() : getCart().catch(function () { return { lines: [] }; }).then(function (cart) {
      var have = {};
      cart.lines.forEach(function (l) { if (l.ref) have[JSON.stringify(l.ref)] = 1; });
      var items = carry.filter(function (c) { return !have[JSON.stringify(c.ref)]; })
        .map(function (c) { return { quantity: c.qty, catalogReference: c.ref }; });
      return items.length ? req(CART + "/add-line-items", { body: { catalogItems: items } }) : null;
    }).catch(function (e) { console.warn("[Sanjh Shringar] Couldn't move the bag into your account:", e && e.message); });
    return move.then(function () { signedOut(); });
  }
  /* Our own login / sign-up card checks the email and password with Wix and gets a sessionToken.
     That token is swapped for a member token by a one-step hand-off: the browser goes to Wix's
     authorize address with the token and Wix sends it straight back to /account?code=… (no Wix
     login screen is shown), where finishLogin() completes it. Wix's hidden-iframe variant
     (responseMode "web_message") is refused for this site ("Allowed_domains_fetch_failed"), so it isn't used. */
  function exchangeSessionToken(sessionToken, back) {
    var verifier = randomStr(48), state = randomStr(16), redirectUri = loginRedirectUri();
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)).then(function (hash) {
      return getCart().catch(function () { return { lines: [] }; }).then(function (cart) {
        var carry = cart.lines.filter(function (l) { return l.ref && l.ok; }).map(function (l) { return { ref: l.ref, qty: l.qty }; });
        try { localStorage.setItem(AUTH_KEY, JSON.stringify({ verifier: verifier, state: state, redirectUri: redirectUri, back: back || "", carry: carry, at: Date.now() })); } catch (e) { /* private mode */ }
        return req("/redirect-session/v1/redirect-session", { body: {
          auth: { authRequest: { clientId: CLIENT_ID, redirectUri: redirectUri, codeChallenge: b64url(hash), codeChallengeMethod: "S256",
            responseMode: "query", responseType: "code", scope: "offline_access", state: state, sessionToken: sessionToken } }
        } });
      });
    }).then(function (r) {
      var url = r && r.redirectSession && r.redirectSession.fullUrl;
      if (!url) throw new Error("Login didn't complete. Please try again in a moment.");
      location.href = url;
      return new Promise(function () {}); // the page is leaving
    });
  }
  /* "Log in with Google" through the shop's own Google app, so Google's popup says "Sanjh Shringar"
     rather than "Wix.com". Google gives this page an access token; /api/google-login (server/entry.mjs)
     checks it with Google and returns the Wix member's tokens. If that server step isn't available
     (not set up yet, or local preview) it falls back to Wix's Google sign-in. */
  var GOOGLE_CLIENT_ID = "299467968136-ttr1i3rtkc15dvjohh0r9mib1u8n9p10.apps.googleusercontent.com";
  var gisP = null, googleReady = false;
  function loadGoogle() {
    if (googleReady && window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    if (!gisP) gisP = fetch("/api/google-login", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : {}; })
      .catch(function () { return {}; }).then(function (st) {
        if (!st.ready) { gisP = null; throw new Error("Own Google sign-in isn't set up."); }
        googleReady = true;
        return new Promise(function (resolve, reject) {
          var s = document.createElement("script");
          s.src = "https://accounts.google.com/gsi/client"; s.async = true;
          s.onload = function () { resolve(); }; s.onerror = function () { gisP = null; reject(new Error("Google sign-in didn't load.")); };
          document.head.appendChild(s);
        });
      });
    return gisP;
  }
  // Call from the click itself: Google only opens its popup from a click.
  function loginWithGoogle(back) {
    back = /^\/(?!\/)/.test(back || "") ? back : "";
    var wixGoogle = function () { return login(back, "google").then(function () { return new Promise(function () {}); }); };
    if (!(googleReady && window.google && google.accounts && google.accounts.oauth2)) return wixGoogle();
    var cartP = getCart().catch(function () { return { lines: [] }; });
    return new Promise(function (resolve, reject) {
      google.accounts.oauth2.initTokenClient({
        client_id: GOOGLE_CLIENT_ID, scope: "openid email profile",
        callback: function (r) { if (r && r.access_token) resolve(r.access_token); else reject(new Error("Google sign-in was cancelled.")); },
        error_callback: function () { reject(Object.assign(new Error(""), { cancelled: true })); }
      }).requestAccessToken();
    }).then(function (accessToken) {
      return fetch("/api/google-login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accessToken: accessToken }) })
        .then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (d) {
            if (res.ok && d.access_token) return d;
            if (res.status === 404 || res.status === 405 || res.status === 503) return null; // no server step here
            if (d.step) console.warn("[Sanjh Shringar] Google login stopped at '" + d.step + "' (Wix " + d.wixStatus + ")."); // owner can see why
            throw new Error(d.error || "Login didn't complete. Please try again in a moment.");
          });
        });
    }).then(function (d) {
      if (!d) return wixGoogle();
      return cartP.then(function (cart) {
        var carry = cart.lines.filter(function (l) { return l.ref && l.ok; }).map(function (l) { return { ref: l.ref, qty: l.qty }; });
        return completeMemberToken({ accessToken: d.access_token, refreshToken: d.refresh_token, expiresAt: Date.now() + (d.expires_in || 14400) * 1000 }, carry);
      }).then(function () { return { ok: true, back: back }; });
    });
  }

  // /account?back=/order : where to return after logging in (pages on this site only)
  function safeBack() {
    var b = new URLSearchParams(location.search).get("back") || "";
    return /^\/(?!\/)/.test(b) && b.indexOf("/account") !== 0 ? b : "";
  }
  function handleIamState(r) {
    if (r && r.state === "SUCCESS" && r.sessionToken) return exchangeSessionToken(r.sessionToken, safeBack());
    if (r && r.state === "REQUIRE_EMAIL_VERIFICATION") return { verify: true, stateToken: r.stateToken };
    if (r && r.state === "OWNER_APPROVAL_REQUIRED") throw new Error("Your account is waiting for store approval.");
    throw new Error((r && r.message) || "Please check your details and try again.");
  }
  // Wix's own wording ("Identity not found", …) turned into plain messages for customers.
  var IAM_ERRORS = {
    "-19999": "We couldn't find an account with that email. Please sign up first.",
    "-19976": "That password isn't right. Please try again or use \"Forgot password?\".",
    "-19995": "An account with this email already exists. Please log in instead.",
    "-19973": "Please reset your password using \"Forgot password?\".",
    "-19971": "Please tick \"I'm not a robot\" and try again.",
    "-19970": "The security check expired. Please tick \"I'm not a robot\" again."
  };
  function iamError(e) {
    if (e && IAM_ERRORS[e.code]) { var friendly = new Error(IAM_ERRORS[e.code]); friendly.code = e.code; friendly.status = e.status; throw friendly; }
    throw e;
  }
  function loginWithEmail(email, password) {
    return req("/iam/authentication/v2/login", { body: { loginId: { email: String(email || "").trim() }, password: String(password || "") } })
      .then(handleIamState, iamError);
  }
  /* Wix only accepts a new account with a Google reCAPTCHA token (error -19971 "Didn't receive Captcha token"
     without one; logging in needs none). Live, Wix turned down the invisible check every time, so the sign-up
     form carries the visible "I'm not a robot" tick box, made with Wix's public visible key (the one Wix's own
     @wix/sdk uses, OAuthStrategy captchaVisibleSiteKey). */
  var RECAPTCHA_VISIBLE_KEY = "6Ld0J8IcAAAAANyrnxzrRlX1xrrdXsOmsepUYosy";
  var rcLoad = null;
  function loadRecaptcha() {
    if (window.grecaptcha && grecaptcha.render) return Promise.resolve();
    if (!rcLoad) rcLoad = new Promise(function (resolve, reject) {
      window.__ssRecaptchaReady = function () { resolve(); };
      var s = document.createElement("script");
      s.src = "https://www.google.com/recaptcha/api.js?onload=__ssRecaptchaReady&render=explicit"; s.async = true;
      s.onerror = function () { rcLoad = null; reject(new Error("The security check couldn't load. Please check your connection and refresh the page.")); };
      document.head.appendChild(s);
    });
    return rcLoad;
  }
  // Draws the tick box into `el` (inside the sign-up form). token() is "" until it is ticked.
  function captchaBox(el) {
    var id = null, token = "";
    var ready = loadRecaptcha().then(function () {
      id = grecaptcha.render(el, {
        sitekey: RECAPTCHA_VISIBLE_KEY,
        callback: function (t) { token = t; },
        "expired-callback": function () { token = ""; },
        "error-callback": function () { token = ""; }
      });
    });
    return {
      ready: ready,
      token: function () { return token; },
      reset: function () { token = ""; if (id !== null) { try { grecaptcha.reset(id); } catch (e) { /* not drawn */ } } }
    };
  }
  // opts.captcha: the form's captchaBox (a token is used once, so the box is cleared after every try)
  function registerWithEmail(opts) {
    opts = opts || {};
    var box = opts.captcha, token = box ? box.token() : "";
    if (!token) return Promise.reject(new Error("Please tick \"I'm not a robot\" first."));
    var profile = {};
    if (opts.firstName) profile.firstName = String(opts.firstName).trim();
    if (opts.lastName) profile.lastName = String(opts.lastName).trim();
    var email = String(opts.email || "").trim(), password = String(opts.password || "");
    return req("/iam/authentication/v2/register", { body: { loginId: { email: email }, password: password,
      profile: profile, captchaTokens: [{ Recaptcha: token }] } })
      .then(function (r) { box.reset(); return r; }, function (e) { box.reset(); throw e; })
      .then(handleIamState, function (e) {
        /* Wix stores the account as soon as Sign Up is pressed and only blocks logging in until the email code
           is entered. So "already exists" may be the same person coming back before confirming: with the same
           password, logging in makes Wix send a fresh code (or simply logs in if it was already confirmed). */
        if (e && e.code === "-19995") return loginWithEmail(email, password).catch(function () {
          throw new Error("An account with this email already exists. Please log in instead.");
        });
        return iamError(e);
      });
  }
  // The emailed 6-digit code for a new account. On www.wixapis.com this lives under /_api (as in @wix/sdk's
  // verification module); the path without /_api answers 404.
  function verifyEmailCode(stateToken, code) {
    code = String(code || "").replace(/\D/g, "");
    if (code.length !== 6) return Promise.reject(new Error("Please enter the 6-digit code from the email."));
    return req("/_api/iam/verification/v1/auth/verify", { body: { stateToken: stateToken, code: code } })
      .then(function (r) {
        return Promise.resolve().then(function () { return handleIamState(r); }).catch(function (e) {
          console.warn("[Sanjh Shringar] Email confirmed, but logging in didn't finish:", e && e.message);
          throw new Error("Your email is confirmed. Please log in with your email and password.");
        });
      }, function (e) {
        if (e && IAM_ERRORS[e.code]) return iamError(e);
        throw new Error("That code didn't work. Check it and try again. Codes last 15 minutes; if it has expired, go back and sign up again for a new one.");
      });
  }
  // Wix emails a reset link; its page sets the new password, then returns to /account.
  function sendPasswordReset(email) {
    return req("/_api/iam/recovery/v1/send-email", { body: { email: String(email || "").trim(),
      redirect: { url: location.origin + "/account", clientId: CLIENT_ID } } });
  }
  // Sign out of the site and of the Wix login session, then return to `back`.
  function logout(back) {
    var done = function (url) {
      saveTok(null); mem = null; pending = null;
      try { localStorage.removeItem(TOKEN_KEY); } catch (e) { /* unavailable */ }
      signedOut();
      location.href = url || back || "/";
    };
    return req("/redirect-session/v1/redirect-session", { body: {
      logout: { clientId: CLIENT_ID }, callbacks: { postFlowUrl: location.origin + (back || "/") } } })
      .then(function (r) { done(r && r.redirectSession && r.redirectSession.fullUrl); }, function () { done(""); });
  }

  /* The member's own profile: name, email, phone and saved addresses (Wix contact addresses). */
  function toMemberAddress(a) {
    a = a || {};
    var street = a.streetAddress ? [a.streetAddress.number, a.streetAddress.name].filter(Boolean).join(" ") : "";
    return { id: a.id || a._id || "", line1: a.addressLine || a.addressLine1 || street, line2: a.addressLine2 || "", city: a.city || "",
      state: a.subdivision || "", pin: a.postalCode || "", country: a.country || "IN" };
  }
  function toMe(m) {
    m = m || {}; var c = m.contact || {}, prof = m.profile || {};
    return {
      id: m.id || m._id || "", email: m.loginEmail || (c.emails || [])[0] || "",
      firstName: c.firstName || "", lastName: c.lastName || "",
      name: [c.firstName, c.lastName].filter(Boolean).join(" ") || prof.nickname || "",
      phone: String((c.phones || [])[0] || "").replace(/\D/g, "").replace(/^91(?=\d{10}$)/, ""),
      photo: prof.photo && prof.photo.url ? prof.photo.url : "",
      since: m.createdDate || m._createdDate || "",
      addresses: (c.addresses || []).map(toMemberAddress).filter(function (a) { return a.line1 || a.city; })
    };
  }
  function getMe() {
    if (!isMember()) return Promise.resolve(null);
    return req("/members/v1/members/my", { method: "GET", query: { fieldsets: "FULL" } })
      .then(function (r) { return r && r.member ? toMe(r.member) : null; });
  }
  // patch: any of firstName, lastName, phone (10 digits), addresses (list, the first one is the default)
  function updateMe(id, patch) {
    var contact = {};
    if ("firstName" in patch) contact.firstName = patch.firstName;
    if ("lastName" in patch) contact.lastName = patch.lastName;
    if ("phone" in patch) contact.phones = patch.phone ? ["+91" + patch.phone] : [];
    if (patch.addresses) contact.addresses = patch.addresses.map(function (a) {
      return { addressLine: a.line1, addressLine2: a.line2 || undefined, city: a.city, subdivision: a.state, postalCode: a.pin, country: "IN" };
    });
    return req("/members/v1/members/" + encodeURIComponent(id), { method: "PATCH", body: { member: { contact: contact } } })
      .then(function (r) { return r && r.member ? toMe(r.member) : getMe(); });
  }
  /* Marketing emails ("new arrivals and offers"): the member's subscription in Wix Contacts. Only our server may
     read or change it (/api/newsletter); it works out the email from the login, never from the page.
     on: true / false saves the choice, left out = just read it. Resolves with true when subscribed. */
  function newsletter(on) {
    if (!isMember()) return Promise.reject(new Error("Please log in first."));
    return token().then(function (tok) {
      return postJson("/api/newsletter", on === undefined ? { accessToken: tok } : { accessToken: tok, subscribed: !!on });
    }).then(function (d) {
      if (!d || typeof d.subscribed !== "boolean") throw new Error("Couldn't reach your email setting. Please try again.");
      return d.subscribed;
    });
  }
  // The member's orders, newest first.
  function myOrders() {
    if (!isMember()) return Promise.resolve([]);
    return req("/ecom/v1/orders/search", { body: { search: { sort: [{ fieldName: "createdDate", order: "DESC" }], cursorPaging: { limit: 50 } } } })
      .then(function (r) { return (r && r.orders || []).map(toOrder); });
  }

  window.SSWix = {
    enabled: true, img: img,
    loadCatalog: loadCatalog, loadProduct: loadProduct, loadContent: loadContent, loadBrides: loadBrides, collectionImage: collectionImage,
    getCart: getCart, addToCart: addToCart, updateLine: updateLine, removeLine: removeLine, checkout: checkout,
    loadReels: loadReels, reelId: reelId, loadNavbar: loadNavbar, loadBanners: loadBanners, loadPicks: loadPicks, loadTiles: loadTiles, loadProductDetails: loadProductDetails,
    isMember: isMember, login: login, loginWithGoogle: loginWithGoogle, loadGoogle: loadGoogle, loginWithEmail: loginWithEmail, registerWithEmail: registerWithEmail, captchaBox: captchaBox, verifyEmailCode: verifyEmailCode, sendPasswordReset: sendPasswordReset, finishLogin: finishLogin, logout: logout, getMe: getMe, updateMe: updateMe, newsletter: newsletter, myOrders: myOrders,
    collections: collections, collectionOrder: collectionOrder, inOrder: inOrder, confirmPayment: confirmPayment, paidReply: paidReply, forgetPaidReply: forgetPaidReply, applyCoupon: applyCoupon, removeCoupon: removeCoupon, checkoutFor: checkoutFor, getOrder: getOrder, clearCart: clearCart, saveAddress: saveAddress, deleteAddress: deleteAddress, setCheckoutAddress: setCheckoutAddress, getCheckout: getCheckout, recordCancellation: recordCancellation, pendingKey: PENDING_KEY
  };
})();
