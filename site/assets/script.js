/* ==========================================================================
   SANJH SHRINGAR — storefront (vanilla JS, no dependencies)
   Data source:
     • Wix Stores (live)   when assets/wix-config.js has a clientId
     • nothing otherwise (the shop shows no products if Wix is unreachable)
   Cart:
     • Wix eCom cart + Wix hosted checkout when connected
     • browser-only demo cart + "Order on WhatsApp" otherwise
   ========================================================================== */
(function () {
  "use strict";
  document.documentElement.classList.add("js");

  var WA_NUMBER = "918329732924";               // ← your WhatsApp number (country code, no +)
  var WA = "https://wa.me/" + WA_NUMBER;
  var EMAIL = "sanjhshringarofficial@gmail.com";
  var W = window.SSWix && window.SSWix.enabled ? window.SSWix : null;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var inr = function (n) { return "₹" + Math.round(Number(n)).toLocaleString("en-IN"); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var slugify = function (s) { return String(s || "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); };
  var params = new URLSearchParams(location.search);
  // Collections are the Wix Stores categories, at /shop?c=<Wix slug>. Addresses used before that, and those
  // of categories since merged or renamed in Wix (shared links, saved bookmarks), move to the current one.
  var OLD_COLLECTION_KEYS = { modest: "modest-edit", sarees: "pre-draped-sarees", "drape-sarees": "pre-draped-sarees",
    "pre-drapped-saree": "pre-draped-sarees", "lehengas-1": "lehengas", reception: "cocktail-and-reception" };
  if (OLD_COLLECTION_KEYS[params.get("c")] && /^\/shop/.test(location.pathname)) {
    params.set("c", OLD_COLLECTION_KEYS[params.get("c")]);
    try { history.replaceState(null, "", location.pathname + "?" + params.toString() + location.hash); } catch (e) { /* old browser */ }
  }

  /* ---------- Storage (safe) ---------- */
  function load(key, fallback) { try { var v = JSON.parse(localStorage.getItem(key)); return v || fallback; } catch (e) { return fallback; } }
  function save(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* unavailable */ } }

  /* ---------- Google Analytics 4 ----------
     On when wix-config.js has gaMeasurementId (G-…). Page views are automatic; the shop adds
     view_item, add_to_cart, begin_checkout and purchase. On localhost the events still go into
     window.dataLayer (to check them) but Google's script isn't loaded, so testing isn't counted. */
  var GA_ID = String((window.SS_WIX || {}).gaMeasurementId || "").trim();
  var GA_ON = /^G-[A-Z0-9]+$/i.test(GA_ID);
  if (GA_ON) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
    window.gtag("js", new Date());
    window.gtag("config", GA_ID);
    if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) {
      var gaScript = document.createElement("script");
      gaScript.async = true;
      gaScript.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(GA_ID);
      document.head.appendChild(gaScript);
    }
  }
  function track(name, data) { if (GA_ON) { try { window.gtag("event", name, data || {}); } catch (e) { /* never break the shop */ } } }
  // One product as GA4 wants it
  function gaItem(p, extra) {
    var it = { item_id: p.id || p.h || p.slug || p.name, item_name: p.name, price: Number(p.price || p.unit) || 0, quantity: 1 };
    if (p.cols && p.cols[0]) it.item_category = p.cols[0];
    for (var k in extra || {}) if (extra[k] != null && extra[k] !== "") it[k] = extra[k];
    return it;
  }

  /* ---------- Toast ---------- */
  var toast = $("#toast"), toastTimer;
  function showToast(msg) {
    if (!toast) return;
    $("[data-toast-text]", toast).textContent = msg;
    toast.classList.add("is-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove("is-show"); }, 2800);
  }

  /* ---------- Header ---------- */
  var header = $(".header");
  function onScroll() { if (header) header.classList.toggle("is-scrolled", window.scrollY > 8); }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  function setHdr() { if (header) document.documentElement.style.setProperty("--hdr", header.offsetHeight + "px"); }
  setHdr();
  window.addEventListener("resize", setHdr);
  var cParam = params.get("c");
  var navKey = cParam && $("[data-nav='" + cParam.replace(/[^a-z0-9-]/gi, "") + "']") ? cParam
    : (document.body.classList.contains("shop-page") ? "collection"
    : (document.body.classList.contains("about-page") ? "about"
    : (document.body.classList.contains("contact-page") ? "contact" : "")));
  $$("[data-nav]").forEach(function (a) { if (a.getAttribute("data-nav") === navKey) a.setAttribute("aria-current", "page"); });

  /* ---------- Product photo zoom ----------
     Mouse on a wide screen: a lens follows the pointer and the enlarged part shows beside the photo.
     Tap (or click): the photo opens full screen; pinch, double tap, wheel or +/- zooms, drag moves,
     swipe or arrows change the photo, X or Escape closes. */
  function photoZoom(mainImg, gal) {
    var HOVER = 2.5, MAX = 4;
    var box = mainImg.parentNode, lens = $("[data-zoom-lens]"), pane = $("[data-zoom-pane]"), paneImg = $("img", pane);
    var dlg = $("#photo-zoom"), stage = $("[data-zoom-stage]"), img = $("img", stage);
    var clamp = function (v, lo, hi) { return Math.max(lo, Math.min(hi, v)); };
    // The whole uploaded photo at its own size (Wix never enlarges in "fit" mode)
    var full = function (u) { return u.replace(/\/v1\/fill\/[^/]+\//, "/v1/fit/w_2400,h_3600,al_t,q_90/"); };
    // Show the photo already on the page at once, then swap in the full one when it has loaded
    function load(el) {
      var small = gal.src(), big = full(small);
      if (el._zoomSrc === small) return;
      el._zoomSrc = small; el.src = small;
      if (big === small) return;
      var pre = new Image();
      pre.onload = function () { if (el._zoomSrc === small) el.src = big; };
      pre.src = big;
    }

    /* Beside the photo */
    var mouse = null;
    function hidePane() { mouse = null; lens.hidden = pane.hidden = true; }
    function drawPane() {
      if (!mouse) return;
      var r = box.getBoundingClientRect(), buy = $("[data-pdp-wrap] .buy").getBoundingClientRect();
      var hdr = $(".header"), top = Math.max(r.top, (hdr ? hdr.getBoundingClientRect().bottom : 0) + 8);
      var h = Math.min(r.bottom, window.innerHeight - 8) - top, left = r.right + 16, w = Math.min(buy.right - left, r.width * HOVER);
      var inside = mouse.x >= r.left && mouse.x <= r.right && mouse.y >= r.top && mouse.y <= r.bottom;
      if (!inside || !gal.src() || window.innerWidth <= 960 || w < 200 || h < 160) return hidePane();
      load(paneImg);
      var lw = w / HOVER, lh = h / HOVER;
      var x = clamp(mouse.x - r.left - lw / 2, 0, r.width - lw), y = clamp(mouse.y - r.top - lh / 2, 0, r.height - lh);
      pane.style.cssText = "left:" + left + "px;top:" + top + "px;width:" + w + "px;height:" + h + "px";
      paneImg.style.cssText = "width:" + r.width * HOVER + "px;height:" + r.height * HOVER + "px;transform:translate(" + -x * HOVER + "px," + -y * HOVER + "px)";
      lens.style.cssText = "width:" + lw + "px;height:" + lh + "px;transform:translate(" + x + "px," + y + "px)";
      lens.hidden = pane.hidden = false;
    }
    box.addEventListener("pointermove", function (e) {
      if (e.pointerType !== "mouse" || e.target.closest("button")) return hidePane();
      mouse = { x: e.clientX, y: e.clientY }; drawPane();
    });
    box.addEventListener("pointerleave", hidePane);
    window.addEventListener("scroll", drawPane, { passive: true });
    window.addEventListener("resize", hidePane);

    /* Full screen */
    var s = 1, x = 0, y = 0;
    function draw(smooth) {
      var W = stage.clientWidth, H = stage.clientHeight, nw = img.naturalWidth || W, nh = img.naturalHeight || H;
      var fit = Math.min(W / nw, H / nh), mx = Math.max(0, (nw * fit * s - W) / 2), my = Math.max(0, (nh * fit * s - H) / 2);
      if (s > 1) { x = clamp(x, -mx, mx); y = clamp(y, -my, my); } else y = 0; // at normal size x follows a swipe
      img.style.transition = smooth ? "" : "none";
      img.style.transform = "translate(" + x + "px," + y + "px) scale(" + s + ")";
      stage.classList.toggle("is-zoomed", s > 1);
      $("[data-zoom-by='-1']", dlg).disabled = s <= 1;
      $("[data-zoom-by='1']", dlg).disabled = s >= MAX;
    }
    // Zoom keeping the point under the fingers or pointer still (cx, cy: on the screen; none = the middle)
    function scaleTo(n, cx, cy, smooth) {
      var r = stage.getBoundingClientRect(); n = clamp(n, 1, MAX);
      var px = cx == null ? 0 : cx - r.left - r.width / 2, py = cy == null ? 0 : cy - r.top - r.height / 2;
      x = px - (px - x) * n / s; y = py - (py - y) * n / s; s = n;
      if (s === 1) x = y = 0;
      draw(smooth);
    }
    function refresh() {
      s = 1; x = y = 0; load(img); img.alt = mainImg.alt;
      $("[data-zoom-count]").textContent = gal.many() ? gal.label() : "";
      $$("[data-zoom-go]").forEach(function (b) { b.hidden = !gal.many(); });
      draw(false);
    }
    function open() {
      if (!gal.src() || !dlg.showModal || dlg.open) return;
      hidePane(); dlg.showModal(); document.body.style.overflow = "hidden"; refresh();
    }
    mainImg.addEventListener("click", open);
    $("[data-zoom-open]").addEventListener("click", open);
    $("[data-zoom-close]").addEventListener("click", function () { dlg.close(); });
    dlg.addEventListener("close", function () { document.body.style.overflow = ""; pts = {}; });
    $$("[data-zoom-by]").forEach(function (b) { b.addEventListener("click", function () { scaleTo(s + 0.75 * b.getAttribute("data-zoom-by"), null, null, true); }); });
    $$("[data-zoom-go]").forEach(function (b) { b.addEventListener("click", function () { gal.go(+b.getAttribute("data-zoom-go")); }); });
    dlg.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") { if (gal.many()) gal.go(e.key === "ArrowLeft" ? -1 : 1); }
      else if (e.key === "+" || e.key === "=") scaleTo(s + 0.75, null, null, true);
      else if (e.key === "-") scaleTo(s - 0.75, null, null, true);
      else return;
      e.preventDefault();
    });
    stage.addEventListener("wheel", function (e) { e.preventDefault(); scaleTo(s * Math.exp(-clamp(e.deltaY, -100, 100) / 300), e.clientX, e.clientY, false); }, { passive: false });
    window.addEventListener("resize", function () { if (dlg.open) draw(false); });
    img.addEventListener("load", function () { if (dlg.open) draw(false); });

    // Fingers (or mouse button) on the photo
    var pts = {}, start = null, lastTap = null;
    function grip() { // middle of the touching fingers and how far apart they are
      var k = Object.keys(pts), a = pts[k[0]], b = pts[k[1]] || a;
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y), n: k.length };
    }
    stage.addEventListener("pointerdown", function (e) {
      if (e.button || Object.keys(pts).length > 1) return;
      try { stage.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (Object.keys(pts).length === 1) start = { x: e.clientX, y: e.clientY, moved: false, pinch: false };
      else start.pinch = true;
    });
    stage.addEventListener("pointermove", function (e) {
      if (!pts[e.pointerId]) return;
      var was = grip(); pts[e.pointerId] = { x: e.clientX, y: e.clientY }; var now = grip();
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) start.moved = true;
      if (now.n > 1) {
        x += now.x - was.x; y += now.y - was.y;
        scaleTo(s * now.d / (was.d || now.d || 1), now.x, now.y, false);
      } else if (start.moved && (s > 1 || (gal.many() && !start.pinch))) { x += now.x - was.x; y += now.y - was.y; draw(false); }
    });
    function lift(e) {
      if (!pts[e.pointerId]) return;
      delete pts[e.pointerId];
      if (Object.keys(pts).length) return;
      if (s <= 1) { // back to the middle, or on to the next photo after a sideways swipe
        var dx = e.clientX - start.x, dy = e.clientY - start.y;
        x = 0; draw(true);
        if (e.type === "pointerup" && !start.pinch && gal.many() && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) return gal.go(dx < 0 ? 1 : -1);
      }
      if (e.type !== "pointerup" || start.moved || start.pinch) { lastTap = null; return; }
      // One click with a mouse, two quick taps with a finger: zoom in there, or back out
      var again = lastTap && e.timeStamp - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 40;
      if (e.pointerType === "mouse" || again) { lastTap = null; scaleTo(s > 1 ? 1 : HOVER, e.clientX, e.clientY, true); }
      else lastTap = { t: e.timeStamp, x: e.clientX, y: e.clientY };
    }
    stage.addEventListener("pointerup", lift);
    stage.addEventListener("pointercancel", lift);

    return { changed: function () { if (dlg.open) refresh(); else drawPane(); } };
  }

  /* ---------- Overlays ---------- */
  var lastFocus = null;
  function openLayer(el) {
    if (!el) return;
    lastFocus = document.activeElement;
    el.classList.add("is-open"); el.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    var f = el.querySelector("input, button, a");
    if (f) setTimeout(function () { f.focus(); }, 50);
  }
  function closeLayer(el) {
    if (!el || !el.classList.contains("is-open")) return;
    el.classList.remove("is-open"); el.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function bind(openSel, closeSel, el) {
    $$(openSel).forEach(function (b) { b.addEventListener("click", function () { openLayer(el); }); });
    $$(closeSel).forEach(function (b) { b.addEventListener("click", function () { closeLayer(el); }); });
  }
  var drawer = $("#drawer"), cartEl = $("#cart"), searchEl = $("#search"), filtersEl = $("#filters");
  bind("[data-open-drawer]", "[data-close-drawer]", drawer);
  bind("[data-open-cart]", "[data-close-cart]", cartEl);
  bind("[data-open-search]", "[data-close-search]", searchEl);
  bind("[data-open-filters]", "[data-close-filters]", filtersEl);
  $$("#drawer a").forEach(function (a) { a.addEventListener("click", function () { closeLayer(drawer); }); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") [drawer, cartEl, searchEl, filtersEl].forEach(closeLayer); });

  // Product rails
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-rail]");
    if (!b) return;
    var rail = document.getElementById(b.getAttribute("data-rail"));
    var w = rail.firstElementChild ? rail.firstElementChild.getBoundingClientRect().width + 20 : 300;
    rail.scrollBy({ left: w * +b.getAttribute("data-dir") * 2, behavior: reduceMotion ? "auto" : "smooth" });
  });
  // Disable rail arrows at either end
  $$(".rail[id]").forEach(function (rail) {
    var btns = $$('[data-rail="' + rail.id + '"]');
    if (!btns.length) return;
    function sync() {
      var max = rail.scrollWidth - rail.clientWidth - 2;
      btns.forEach(function (b) {
        b.disabled = +b.getAttribute("data-dir") < 0 ? rail.scrollLeft <= 2 : rail.scrollLeft >= max;
      });
    }
    rail.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync);
    new MutationObserver(sync).observe(rail, { childList: true });
    sync();
  });

  function setShopMeta(meta) {
    if (!meta) return;
    var t = $("[data-shop-title]"); if (t) t.textContent = meta.title; // hidden heading, for Google and screen readers
    // The server already gives collection pages a search title (tools/build_worker.py); keep it
    if (/^Shop \|/.test(document.title)) document.title = meta.title + " | Sanjh Shringar";
  }

  /* ---------- Collections: the Collection menu, mobile menu, footer and shop tabs ----------
     Built from the Wix Stores categories (SSWix.collections): every category with a product, under its
     Wix name, in the Wix dashboard's order. The last list is kept in this browser so the menu is right
     straight away on the next page; the links written into the pages are only for a first visit. */
  var DYN_KEY = "ss.collections.v2";
  var dynCols = load(DYN_KEY, []);
  if (!Array.isArray(dynCols)) dynCols = [];
  var ALL_COLS = { title: "All Collections" };
  function colInfo(key) {
    if (key === "all") return ALL_COLS;
    var d = dynCols.filter(function (c) { return c.key === key; })[0];
    return d ? { title: d.name, intro: d.intro || "" } : null;
  }
  function menuCollections(list) {
    return list.filter(function (c) { return c.key && c.key !== "all"; }).map(function (c) { return { key: c.key, label: c.name }; });
  }
  function renderCollections(list) {
    if (!list || !list.length) return;   // Wix didn't answer: keep the menu written into the page
    var items = menuCollections(list);
    var href = function (k) { return "/shop?c=" + encodeURIComponent(k); };
    var drop = $(".nav__drop");
    if (drop) drop.innerHTML = '<a href="/shop">All Collections</a>' + items.map(function (c) {
      return '<a href="' + href(c.key) + '">' + esc(c.label) + "</a>";
    }).join("");
    var dnav = $(".drawer__nav");
    if (dnav) {
      var old = $$("a[href^='/shop?c=']", dnav).filter(function (a) { return !a.closest("[data-nav-extra]"); });
      if (old.length) {
        old[0].insertAdjacentHTML("beforebegin", items.map(function (c) {
          return '<a href="' + href(c.key) + '">' + esc(c.label) + "</a>";
        }).join(""));
        old.forEach(function (a) { a.parentNode.removeChild(a); });
      }
    }
    var foot = $("[data-footer-cols]");
    if (foot) foot.innerHTML = items.map(function (c) {
      return '<li><a href="' + href(c.key) + '">' + esc(c.label) + "</a></li>";
    }).join("") + '<li><a href="/shop">Shop All</a></li>';
    // Homepage tiles: each shows its collection's Wix name, and is hidden once Wix has no such collection
    $$("[data-tile-col]").forEach(function (t) {
      var c = list.filter(function (x) { return x.key === t.getAttribute("data-tile-col"); })[0];
      t.hidden = !c;
      var h = $("h2", t); if (c && h) h.textContent = c.name;
    });
    var tabs = $("[data-shop-tabs]");
    if (tabs) {
      var cur = params.get("c") || "all";
      tabs.innerHTML = [{ key: "all", label: "All" }].concat(items).map(function (c) {
        return '<a role="tab" href="' + (c.key === "all" ? "/shop" : href(c.key)) + '" aria-selected="' + (c.key === cur) + '">' + esc(c.label) + "</a>";
      }).join("");
      if (cur !== "all" && cur !== "wishlist") setShopMeta(colInfo(cur));
      // With more collections the tab bar scrolls: bring the open one into view
      var sel = $("a[aria-selected=true]", tabs);
      if (sel && tabs.scrollWidth > tabs.clientWidth) tabs.scrollLeft = Math.max(0, sel.offsetLeft - tabs.offsetLeft - 24);
    }
  }
  /* Menu bar items after "Collection", from the Wix CMS collection "Navbar" (SS_WIX.navbarCollection).
     A row's Category is matched to a Wix Stores category (by name or slug) and links to that
     collection; otherwise its Link is used. No usable rows = the menu written in the page. */
  var NAV_KEY = "ss.navbar", navRows = load(NAV_KEY, []);
  if (!Array.isArray(navRows)) navRows = [];
  function squashName(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, ""); }
  function navHref(row) {
    if (row.category) {
      var want = squashName(row.category), hit = null;
      dynCols.forEach(function (c) { if (!hit && (squashName(c.name) === want || squashName(c.key) === want)) hit = c.key; });
      if (hit) return { href: "/shop?c=" + encodeURIComponent(hit), key: hit };
    }
    var l = row.link;
    if (/^\/(?!\/)/.test(l) || /^https:\/\//i.test(l)) {
      var m = l.match(/^\/shop\?c=([^&#]+)/);
      return { href: l, key: m ? decodeURIComponent(m[1]) : (l === "/about" ? "about" : l === "/contact" ? "contact" : "") };
    }
    return null;
  }
  function renderNavbar(rows) {
    var items = (rows || []).map(function (r) { var h = navHref(r); return h && { label: r.label, href: h.href, key: h.key }; }).filter(Boolean);
    if (!items.length) return;   // nothing usable: keep the built-in menu
    var ext = function (h) { return /^https:/i.test(h) ? ' target="_blank" rel="noopener"' : ""; };
    var cur = function (it) {
      return (cParam && it.key === cParam) || (!cParam && it.key && it.key === navKey) ? ' aria-current="page"' : "";
    };
    var list = $(".nav__list");
    if (list) {
      var html = items.map(function (it) {
        return '<li data-nav-extra><a class="nav__link" href="' + esc(it.href) + '"' + ext(it.href) + (it.key ? ' data-nav="' + esc(it.key) + '"' : "") + ">" + esc(it.label) + "</a></li>";
      }).join("");
      try { localStorage.setItem("ss.navbar.html", html); } catch (e) { /* private mode */ }
      // Only rebuild when the menu really changed, so it doesn't jump on every page load
      var sig = function (h) { return h.replace(/\s*aria-current="page"/g, "").replace(/data-nav-extra=""/g, "data-nav-extra"); };
      var now = $$("[data-nav-extra]", list).map(function (li) { return li.outerHTML; }).join("");
      if (sig(now) !== sig(html)) {
        $$("[data-nav-extra]", list).forEach(function (li) { li.parentNode.removeChild(li); });
        list.insertAdjacentHTML("beforeend", html);
      }
      items.forEach(function (it, i) {
        var a = $$("[data-nav-extra] > a", list)[i]; if (!a) return;
        if (cur(it)) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
      });
      // A collection with its own menu item lights up that item instead of "Collection"
      if (items.some(function (it) { return cParam && it.key === cParam; })) {
        var coll = $("[data-nav=collection]", list); if (coll) coll.removeAttribute("aria-current");
      }
    }
    var extra = $(".drawer__nav [data-nav-extra]");
    if (extra) extra.innerHTML = items.map(function (it) {
      return '<a href="' + esc(it.href) + '"' + ext(it.href) + cur(it) + ">" + esc(it.label) + "</a>";
    }).join("");
  }
  function loadNavbar() {
    var id = (window.SS_WIX || {}).navbarCollection;
    if (navRows.length) renderNavbar(navRows);
    if (!W || !W.loadNavbar || !id) return;
    W.loadNavbar(id).then(function (rows) {
      navRows = rows; save(NAV_KEY, rows);
      if (rows.length) renderNavbar(rows);
    }).catch(function (e) { console.warn("[Sanjh Shringar] Couldn't load the menu from Wix:", e && e.message); });
  }

  function loadCollections() {
    if (dynCols.length) renderCollections(dynCols);
    if (!W || !W.collections) return;
    W.collections().then(function (list) {
      if (!list.length) return;
      dynCols = list; save(DYN_KEY, list);
      renderCollections(list);
      if (navRows.length) renderNavbar(navRows);   // category names can now be matched
    }).catch(function (e) { console.warn("[Sanjh Shringar] Couldn't load collections from Wix:", e && e.message); });
  }

  /* ---------- Loading skeletons ---------- */
  function skeletons(n) { var s = ""; for (var i = 0; i < n; i++) s += '<div class="card card--skel" aria-hidden="true"><div class="card__media"></div><span></span><span></span></div>'; return s; }
  $$("[data-grid]").forEach(function (g) { g.innerHTML = skeletons(+g.getAttribute("data-limit") || 4); });

  // (Bridal Circle, Lookbook, reels and the shop grid have stand-ins written into their HTML, so they
  //  show even before this script has downloaded on a slow connection.)

  // Photos: mark each <img> once it has loaded (or failed), so its box stops shimmering and it fades in
  document.addEventListener("load", function (e) {
    var t = e.target; if (t && t.tagName === "IMG") { t.classList.add("is-loaded"); t.classList.remove("is-failed"); }
  }, true);
  document.addEventListener("error", function (e) { var t = e.target; if (t && t.tagName === "IMG") t.classList.add("is-failed"); }, true);
  function markLoaded() { $$("img").forEach(function (im) { if (im.complete && im.naturalWidth) im.classList.add("is-loaded"); }); }
  markLoaded(); window.addEventListener("load", markLoaded);

  // Banner: start the frame in the right shape (remembered from the last visit) so nothing jumps
  function bannerShape(el, r) {
    if (!el || !r || !r.d) return;
    el.style.setProperty("--banner-r", String(r.d));
    el.classList.add("has-ratio");
  }
  try {
    bannerShape($(".x-banner"), JSON.parse(localStorage.getItem("ss.bannerRatio") || "null"));
  } catch (e) { /* private mode */ }
  if ($("[data-shop-grid]")) {
    $("[data-shop-grid]").innerHTML = skeletons(6);
    var initCol = params.get("c") || "all";
    var initMeta = initCol === "wishlist" ? { title: "Your Wishlist" } : colInfo(initCol);
    setShopMeta(initMeta);
  }
  loadCollections();
  loadNavbar();

  /* ==========================================================================
     DATA
     ========================================================================== */
  var LOCAL = (window.SS_PRODUCTS || []).map(function (p) {
    return Object.assign({}, p, { images: p.images || [] });
  });

  var source = W
    ? W.loadCatalog().then(function (list) {
        if (!list.length) throw new Error("No products in Wix Stores yet");
        return list;
      }).catch(function (e) {
        console.warn("[Sanjh Shringar] Wix catalogue unavailable, using built-in data:", e.message);
        W = null; return LOCAL;
      })
    : Promise.resolve(LOCAL);

  /* Homepage Content (Wix CMS) holds only the banner: "hero.image" (one picture for every screen; its
     Link = where a click goes; its "Show text & button on banner" tickbox), and the words
     shown when that box is ticked: "hero.title" (headline) and "hero.button" (label + Link).
     All other wording, links, section order and product counts are set in the pages' code. */
  var CMS_KEYS = ["hero.image", "hero.title", "hero.button"];
  var contentP = W && W.loadContent
    ? W.loadContent((window.SS_WIX || {}).contentCollection).then(function (all) {
        var C = {};
        CMS_KEYS.forEach(function (k) { if (all && all[k]) C[k] = all[k]; });
        return C;
      }).catch(function (e) {
        console.warn("[Sanjh Shringar] Wix banner unavailable:", e.message);
        return {};
      })
    : Promise.resolve({});

  // Brides' photos from the Wix CMS (a gallery collection, not products)
  var bridesP = W && W.loadBrides
    ? W.loadBrides((window.SS_WIX || {}).bridesCollection).catch(function (e) {
        console.warn("[Sanjh Shringar] Bride gallery unavailable:", e.message);
        return [];
      })
    : Promise.resolve([]);

  Promise.all([source, contentP]).then(function (r) { boot(r[0], r[1]); });
  // Floating WhatsApp button: words at the top of the page, only the WhatsApp sign once scrolled
  (function () {
    var btn = $(".concierge");
    if (!btn) return;
    var ticking = false;
    function update() { ticking = false; btn.classList.toggle("is-compact", (window.scrollY || 0) > 80); }
    window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    update();
  })();

  // Homepage banners from the Wix CMS "Home Banners" table (they slide one after another)
  var bannersP = W && W.loadBanners && $(".x-banner")
    ? W.loadBanners((window.SS_WIX || {}).bannersCollection).catch(function (e) {
        console.warn("[Sanjh Shringar] Home banners unavailable:", e.message);
        return [];
      })
    : Promise.resolve([]);

  // Homepage product lists picked in the Wix CMS: each list names its table with data-cms-picks
  // (lookbookCollection, weddingEditCollection, circleCollection in assets/wix-config.js).
  var homePicks = {};
  var picksP = Promise.all($$("[data-cms-picks]").map(function (el) {
    var key = el.getAttribute("data-cms-picks"), id = (window.SS_WIX || {})[key];
    if (!W || !W.loadPicks || !id) return null;
    return W.loadPicks(id).then(function (v) { homePicks[key] = v; }, function (e) {
      console.warn("[Sanjh Shringar] Homepage picks unavailable (" + key + "):", e.message);
    });
  }));
  // Homepage tiles from the Wix CMS "Homepage Tiles" table, with the collections they link to
  // and each tile category's product order as arranged in Wix Stores (the tile shows product no. 1)
  var squashKey = function (s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, ""); };
  function tileCol(t, cols) {
    return cols.filter(function (c) { return t.categoryId && (c.ids || []).indexOf(t.categoryId) > -1; })[0]
      || (!t.categoryId && cols.filter(function (c) { return squashKey(c.name) === squashKey(t.category) || c.key === t.category; })[0]) || null;
  }
  var tilesP = W && W.loadTiles && $(".x-tiles")
    ? Promise.all([W.loadTiles((window.SS_WIX || {}).tilesCollection), W.collections()]).then(function (r) {
        var keys = $$("[data-tile-col]").map(function (el) { return el.getAttribute("data-tile-col"); });
        r[0].forEach(function (t) { var c = tileCol(t, r[1]); if (c && keys.indexOf(c.key) < 0) keys.push(c.key); });
        return Promise.all(keys.map(function (k) { return W.collectionOrder(k).catch(function () { return []; }); })).then(function (lists) {
          var order = {}; keys.forEach(function (k, i) { order[k] = lists[i]; });
          return [r[0], r[1], order];
        });
      }).catch(function (e) {
        console.warn("[Sanjh Shringar] Homepage tiles unavailable:", e.message);
        return null;
      })
    : Promise.resolve(null);
  var tilesCMS = null;
  Promise.all([source, contentP, bridesP, bannersP, picksP, tilesP]).then(function (r) { tilesCMS = r[5]; applySiteContent(r[0], r[1]); applyBanners(r[3]); applyBrides(r[2], r[0], r[1]); cleanLinks(); document.body.classList.add("is-content-ready"); });
  // The products picked for a list in the CMS (in order), or [] when nothing is picked there
  function pickedFor(el, P) {
    var v = homePicks[el.getAttribute("data-cms-picks")];
    return v ? v.productIds.map(function (id) { return P.filter(function (p) { return p.id === id; })[0]; }).filter(Boolean) : [];
  }

  /* Navbar colour follows the banner on screen: its background takes the picture's most common colour,
     and its words and icons take the opposite colour family (hue turned 180°), made light or dark
     enough to read clearly (at least 4.5 : 1 contrast). Back to the usual white bar once the banner
     scrolls out of view. */
  var tintCache = {}, savedTints = {};
  // Each banner's colour is remembered in the browser ("ss.navTints"), so on the next visit or refresh
  // the bar is in colour straight away. It is still worked out again quietly and re-saved each visit.
  try { savedTints = JSON.parse(localStorage.getItem("ss.navTints") || "{}") || {}; } catch (e) { /* private mode */ }
  function saveTints(keep) {
    var out = {};
    keep.forEach(function (src) { if (savedTints[src]) out[src] = savedTints[src]; }); // only today's banners
    try { localStorage.setItem("ss.navTints", JSON.stringify(out)); } catch (e) { /* private mode */ }
  }
  function bannerTint(src) {
    if (tintCache[src]) return tintCache[src];
    var fresh = measureTint(src).then(function (t) {
      if (t) savedTints[src] = t;
      return t || savedTints[src] || null;
    });
    tintCache[src] = savedTints[src] ? Promise.resolve(savedTints[src]) : fresh;
    if (savedTints[src]) fresh.then(function (t) { // the remembered colour is shown at once; correct it if the picture changed
      if (t && JSON.stringify(t) !== JSON.stringify(tintCache.shown || {}) && navTint.want === src) { navTint.t = t; paintNav(); }
    });
    return tintCache[src];
  }
  function measureTint(src) {
    return new Promise(function (ok) {
      var im = new Image();
      im.crossOrigin = "anonymous";
      im.onload = function () {
        try {
          var w = 48, h = 24, c = document.createElement("canvas");
          c.width = w; c.height = h;
          var x = c.getContext("2d", { willReadFrequently: true });
          x.drawImage(im, 0, 0, w, h);
          var d = x.getImageData(0, 0, w, h).data, bins = {}, best = null;
          for (var i = 0; i < d.length; i += 4) { // group pixels into 512 colour bins, take the fullest
            var k = (d[i] >> 5) + "," + (d[i + 1] >> 5) + "," + (d[i + 2] >> 5);
            var b = bins[k] || (bins[k] = { n: 0, r: 0, g: 0, b: 0 });
            b.n++; b.r += d[i]; b.g += d[i + 1]; b.b += d[i + 2];
            if (!best || b.n > best.n) best = b;
          }
          ok(tintFrom([best.r / best.n, best.g / best.n, best.b / best.n]));
        } catch (e) { ok(null); }
      };
      im.onerror = function () { ok(null); };
      im.src = src.replace(/\/w_\d+,h_\d+/, "/w_48,h_24"); // a tiny copy is enough to find the colour
    });
  }
  function lum(rgb) {
    var v = rgb.map(function (c) { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function rgbToHsl(c) {
    var r = c[0] / 255, g = c[1] / 255, b = c[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = 0, s = 0;
    if (mx !== mn) {
      var dd = mx - mn; s = l > 0.5 ? dd / (2 - mx - mn) : dd / (mx + mn);
      h = mx === r ? (g - b) / dd + (g < b ? 6 : 0) : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4; h *= 60;
    }
    return [h, s, l];
  }
  function hslToRgb(h, s, l) {
    var f = function (n) { var k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
    return [f(0), f(8), f(4)];
  }
  function tintFrom(bg) {
    bg = bg.map(Math.round);
    var hsl = rgbToHsl(bg), hue = (hsl[0] + 180) % 360, sat = Math.min(0.55, Math.max(0.25, hsl[1])); // the opposite colour family
    var dark = lum(bg) < 0.18, fg = null;
    for (var step = 0; step <= 40; step++) { // walk the opposite colour lighter (or darker) until it reads clearly
      var cand = hslToRgb(hue, sat, dark ? 0.6 + step * 0.01 : 0.4 - step * 0.01);
      if (contrast(bg, cand) >= 4.5) { fg = cand; break; }
    }
    if (!fg) fg = dark ? [255, 255, 255] : [20, 20, 20];
    var css = function (c, a) { return "rgba(" + c.join(",") + "," + (a == null ? 1 : a) + ")"; };
    return { bg: css(bg), fg: css(fg), line: css(fg, 0.22), soft: css(fg, 0.12), dark: dark };
  }
  var navTint = { on: !!(document.querySelector(".x-banner") && window.scrollY < 40), t: null }; // the page opens on the banner
  function paintNav() {
    var hd = $(".header"); if (!hd) return;
    var t = navTint.on && navTint.t;
    hd.classList.toggle("is-tinted", !!t);
    hd.classList.toggle("is-tint-dark", !!(t && t.dark));
    if (t) { tintCache.shown = t; hd.style.setProperty("--nav-bg", t.bg); hd.style.setProperty("--nav-fg", t.fg); hd.style.setProperty("--nav-line", t.line); hd.style.setProperty("--nav-soft", t.soft); }
  }
  function tintNavFor(src) {
    if (!src) return;
    navTint.want = src;
    bannerTint(src).then(function (t) { if (navTint.want === src) { navTint.t = t; paintNav(); } });
  }
  function watchBannerForTint(banner) {
    if (!("IntersectionObserver" in window)) { navTint.on = true; paintNav(); return; }
    var hd = $(".header"), io = new IntersectionObserver(function (es) {
      navTint.on = es[0].isIntersecting; paintNav();
    }, { rootMargin: "-" + ((hd && hd.offsetHeight) || 110) + "px 0px 0px 0px" }); // "in view" = still showing below the bar
    io.observe(banner);
  }

  /* Banner slider: one slide per "Home Banners" row. It moves on by itself every 3 seconds
     in an endless loop (not while someone is tabbing through it, or the visitor prefers less motion),
     swipes on phones, and has dots to jump to a banner. The frame is 2:1
     (3000 x 1500 px) on computers and phones alike. No rows = the single banner. */
  function applyBanners(list) {
    var banner = $(".x-banner");
    if (!banner || !list || !list.length) return;
    // Banner size: 3000 x 1500 px (2:1) on every screen. A picture of another shape fills the frame,
    // trimmed evenly from the centre, so upload banners at 3000 x 1500 to show them whole.
    var shape = { d: 2 };
    bannerShape(banner, shape);
    try { localStorage.setItem("ss.bannerRatio", JSON.stringify(shape)); } catch (e) { /* private mode */ }
    banner.classList.remove("is-fallback");
    var n = list.length, old = $(".x-banner__link", banner);
    var heading = (($(".x-banner__title", banner) || {}).textContent || "").replace(/\s+/g, " ").trim();
    var slides = list.map(function (b, i) {
      var alt = b.title || (i === 0 ? heading : "");
      return '<a class="x-slide x-banner__link" href="' + esc(b.link || "/shop?c=bridal") + '"' +
        (n > 1 ? ' aria-label="Banner ' + (i + 1) + " of " + n + (alt ? ": " + esc(alt) : "") + '"' : "") + ">" +
        '<picture><img alt="' + esc(alt) + '" src="' + esc(b.src) + '" srcset="' + esc(b.srcset) + '" sizes="100vw" decoding="async"' +
        (i === 0 ? ' fetchpriority="high"' : ' fetchpriority="low"') + "></picture></a>";
    }).join("");
    var wrap = document.createElement("div");
    wrap.className = "x-slider";
    wrap.innerHTML = '<div class="x-slider__track">' + slides + "</div>" + (n > 1
      ? '<div class="x-slider__dots">' + list.map(function (b, i) {
          return '<button type="button" aria-label="Show banner ' + (i + 1) + '"' + (i === 0 ? ' aria-current="true"' : "") + "></button>";
        }).join("") + "</div>"
      : "");
    if (old) old.parentNode.replaceChild(wrap, old); else banner.insertBefore(wrap, banner.firstChild);
    markLoaded();
    watchBannerForTint(banner);
    tintNavFor(list[0].src);
    list.slice(1).forEach(function (b) { bannerTint(b.src); }); // work out the other slides' colours ahead of time
    Promise.all(list.map(function (b) { return bannerTint(b.src); })).then(function () {
      saveTints(list.map(function (b) { return b.src; }));
      // The first banner's colour, for the header to put on before the page is first drawn (header.html)
      try { localStorage.setItem("ss.navTintFirst", JSON.stringify(savedTints[list[0].src] || null)); } catch (e) { /* private mode */ }
    });
    if (n < 2) return;

    var track = $(".x-slider__track", wrap), dots = $$(".x-slider__dots button", wrap);
    // Endless loop: a copy of the first banner sits after the last one. The slider moves on to that
    // copy, then quietly jumps back to the real first banner, so it never rewinds through the others.
    var twin = track.firstElementChild.cloneNode(true);
    twin.setAttribute("aria-hidden", "true"); twin.setAttribute("tabindex", "-1"); twin.removeAttribute("aria-label");
    $("img", twin).removeAttribute("fetchpriority");
    track.appendChild(twin);
    var calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    var focus = false, timer = null, at = 0;
    var cur = function () { return Math.round(track.scrollLeft / Math.max(1, track.clientWidth)); };
    function wrapAround() { if (cur() >= n) track.scrollTo({ left: 0, behavior: "auto" }); }
    function go(k) {
      wrapAround();
      k = Math.max(0, Math.min(n, k));
      track.scrollTo({ left: k * track.clientWidth, behavior: calm ? "auto" : "smooth" });
    }
    function mark() {
      var k = cur() % n;
      if (k === at) return;
      at = k;
      tintNavFor(list[k].src);
      dots.forEach(function (d, i) { if (i === k) d.setAttribute("aria-current", "true"); else d.removeAttribute("aria-current"); });
    }
    function play() {
      clearInterval(timer);
      if (calm) return;
      timer = setInterval(function () { if (!focus && !document.hidden) go(cur() + 1); }, 3000); // next banner every 3 seconds, mouse over it or not
    }
    var ticking = false, settle;
    track.addEventListener("scroll", function () {
      clearTimeout(settle); settle = setTimeout(wrapAround, 150); // once the slide has come to rest on the copy, jump back
      if (ticking) return; ticking = true;
      requestAnimationFrame(function () { ticking = false; mark(); });
    }, { passive: true });
    dots.forEach(function (d, i) { d.addEventListener("click", function () { go(i); play(); }); });
    track.addEventListener("touchstart", play, { passive: true }); // a swipe restarts the wait
    // Pauses only while someone is moving through it with the keyboard (Tab), not for a mouse click
    wrap.addEventListener("focusin", function (e) { focus = !!(e.target.matches && e.target.matches(":focus-visible")); });
    wrap.addEventListener("focusout", function (e) { if (!wrap.contains(e.relatedTarget)) focus = false; });
    // Keep the same banner in view when the window changes size
    var rz;
    window.addEventListener("resize", function () {
      clearTimeout(rz);
      rz = setTimeout(function () { track.scrollTo({ left: at * track.clientWidth, behavior: "auto" }); }, 120); // (at is always a real banner)
    });
    play();
  }

  // "<section>.count" in Homepage Content: how many items a homepage section shows
  function countFor(el, C) {
    var sec = el.closest("[data-cms-section]");
    var row = sec && C && C[sec.getAttribute("data-cms-section") + ".count"];
    var n = row ? parseInt(row.text, 10) : NaN;
    return n > 0 ? Math.min(n, 24) : (+el.getAttribute("data-limit") || 4);
  }

  /* ==========================================================================
     WIX-MANAGED CONTENT  (see the note at the top of src/pages/index.html)
     ========================================================================== */
  function findProduct(P, h) {
    var hs = slugify(h);
    return P.filter(function (p) { return p.h === h || p.h === hs; })[0]
      || P.filter(function (p) { return p.h.indexOf(hs) === 0 || hs.indexOf(p.h) === 0 || slugify(p.name) === hs; })[0] || null;
  }
  function md(s) { return esc(s).replace(/\*([^*]+)\*/g, "<em>$1</em>").replace(/\s*\|\s*/g, "<br>"); }
  var pdpUrl = function (p) { return "/product?p=" + encodeURIComponent(p.h); };

  function applySiteContent(P, C) {
    C = C || {};
    var get = function (k, f) { return C[k] && C[k][f] ? C[k][f] : ""; };

    // Section order ("<name>.order" = 1, 2, 3 ...); sections without a number keep their place
    var secs = $$("main > [data-cms-section]");
    if (secs.length > 1 && secs.some(function (s) { return get(s.getAttribute("data-cms-section") + ".order", "text"); })) {
      var parent = secs[0].parentNode, anchor = secs[secs.length - 1].nextSibling;
      secs.map(function (s, i) {
        var o = parseFloat(get(s.getAttribute("data-cms-section") + ".order", "text"));
        var d = parseFloat(s.getAttribute("data-order")); // built-in position for sections without a Wix row
        return { el: s, k: !isNaN(o) ? o : !isNaN(d) ? d : i + 1, i: i };
      }).sort(function (a, b) { return a.k - b.k || a.i - b.i; })
        .forEach(function (x) { parent.insertBefore(x.el, anchor); });
    }

    // Show / hide whole sections ("<name>.show" = yes / no)
    $$("[data-cms-section]").forEach(function (s) {
      var v = get(s.getAttribute("data-cms-section") + ".show", "text").trim().toLowerCase();
      if (/^(no|hide|hidden|off|false|0)$/.test(v)) s.hidden = true;
      else if (/^(yes|show|on|true|1)$/.test(v) && !s.hasAttribute("data-empty") && !s.hasAttribute("data-default-hidden")) s.hidden = false;
    });
    $$("[data-cms]").forEach(function (el) { var t = get(el.getAttribute("data-cms"), "text"); if (t) el.innerHTML = md(t); });
    $$("[data-cms-href]").forEach(function (el) { var l = get(el.getAttribute("data-cms-href"), "link"); if (l) el.setAttribute("href", l); });
    $$("[data-cms-img]").forEach(function (el) { var i = get(el.getAttribute("data-cms-img"), el.hasAttribute("data-whole") ? "full" : "image"); if (i) { el.src = i; el.hidden = false; } });
    $$("[data-cms-srcset]").forEach(function (el) { var i = get(el.getAttribute("data-cms-srcset"), "full"); if (i) el.setAttribute("srcset", i); });

    // Photos come only from Wix: a CMS photo if set, otherwise a product photo from the matching
    // Wix Stores collection (never repeated on the page). Nothing is typed into the site.
    var used = {};
    function inColl(p, c) { return !c || c === "all" || (p.cols || []).indexOf(c) > -1; }
    function pick(c) {
      var list = P.filter(function (p) { return inColl(p, c); });
      for (var k = 0; k < 4; k++) for (var j = 0; j < list.length; j++) {
        var u = list[j].images && list[j].images[k];
        if (u && !used[u]) { used[u] = 1; return { p: list[j], src: u }; }
      }
      return null;
    }
    $$("[data-cms-img]").forEach(function (el) { if (!el.hidden && el.src) used[el.src] = 1; });

    // Words over the banner: shown only when "Show text & button on banner" is ticked on the hero.image
    // row. Headline = hero.title (*word* = italic, | = new line); button = hero.button's Text and Link
    // (no Link = the banner's own link; no Text = no button). Unticked, the headline stays for Google only.
    var bText = $(".x-banner [data-hero-text]");
    if (bText) {
      var banner = bText.closest(".x-banner"), heroRow = C["hero.image"] || {};
      // The frame takes the banner picture's own shape on every screen, so no part of it is cut off.
      try { localStorage.removeItem("ss.bannerMobile"); } catch (e) { /* private mode */ }
      var shape = { d: +get("hero.image", "ratio") || 0 };
      if (!shape.d) { banner.classList.remove("has-ratio"); shape = null; }
      else bannerShape(banner, shape);
      try { localStorage.setItem("ss.bannerRatio", JSON.stringify(shape)); } catch (e) { /* private mode */ }
      var bH = $(".x-banner__title", bText), hTitle = get("hero.title", "text").trim();
      if (bH && hTitle) bH.innerHTML = md(hTitle);
      var bBtn = $("[data-banner-btn]", bText), bLabel = get("hero.button", "text").trim();
      if (bBtn) {
        bBtn.textContent = bLabel;
        var bHref = get("hero.button", "link") || get("hero.image", "link");
        if (bHref) bBtn.setAttribute("href", bHref);
        bBtn.hidden = !bLabel;
      }
      if (heroRow.on) {
        banner.classList.remove("text-off");
        if (bH) bH.hidden = !hTitle;
      } else {
        banner.classList.add("text-off");
        if (bBtn) bBtn.hidden = true;
      }
    }
    var bImg = $(".x-banner [data-hero-img]");
    var bTitle = $(".x-banner .x-banner__title");
    if (bImg && !bImg.alt && bTitle) bImg.alt = bTitle.textContent.replace(/\s+/g, " ").trim();
    // Hero dress (only when Wix has no banner): the first piece in its collection (Bridal)
    var hero = $("[data-home-hero]");
    if (hero) {
      var hp = P.filter(function (p) { return inColl(p, hero.getAttribute("data-home-fallback")) && p.images[0]; })[0];
      if (hp) {
        var hImg = $("[data-hero-img]", hero);
        if (hImg && !get("hero.image", "image") && hp.images[0]) {
          hImg.src = hp.images[0]; hImg.alt = hp.name; hImg.hidden = false; used[hp.images[0]] = 1;
          hero.classList.add("is-fallback");
          var hLink = $(".x-banner__link", hero); if (hLink && !get("hero.image", "link")) hLink.setAttribute("href", pdpUrl(hp));
        }
        var tagEl = $("[data-hero-link]", hero);
        if (tagEl) { tagEl.setAttribute("href", pdpUrl(hp)); tagEl.hidden = false; }
        var n = $("[data-hero-name]", hero); if (n) n.textContent = hp.name;
        var pr = $("[data-hero-price]", hero); if (pr) { pr.textContent = inr(hp.price); pr.removeAttribute("data-price-of"); }
      }
    }

    // A tile's picture: the product in position 1 of its category, as arranged in Wix Stores (Categories ->
    // the category -> drag products), and always that product's first photo, as ordered in Wix.
    function tilePhoto(key) {
      var ids = (tilesCMS && tilesCMS[2] && tilesCMS[2][key]) || [];
      for (var i = 0; i < ids.length; i++) {
        var p = P.filter(function (x) { return x.id === ids[i] && x.images.length; })[0];
        if (!p) continue;   // sold out or hidden: the next one in the order
        used[p.images[0]] = 1;
        return { p: p, src: p.images[0] };
      }
      return pick(key);
    }
    // Category tiles picked in the CMS ("Homepage Tiles": Category, Sort Order, Show).
    // No rows = the tiles written into the page, with the same pictures.
    var tileBox = $(".x-tiles");
    if (tileBox && tilesCMS && tilesCMS[0] && tilesCMS[0].length) {
      var delays = [0, 80, 160, 80, 160];
      var tiles = tilesCMS[0].map(function (t) {
        var col = tileCol(t, tilesCMS[1]);
        if (!col) return null;
        var f = tilePhoto(col.key);
        return { col: col, src: f ? f.src : "", alt: f ? f.p.name : col.name };
      }).filter(Boolean).slice(0, 5);
      if (tiles.length) tileBox.innerHTML = tiles.map(function (t, i) {
        return '<a href="/shop?c=' + encodeURIComponent(t.col.key) + '" class="x-tile' + (i === 0 ? " x-tile--lg" : "") + ' reveal"' +
          (delays[i] ? ' data-delay="' + delays[i] + '"' : "") + ' data-tile-col="' + esc(t.col.key) + '">' +
          '<div class="media"><img alt="' + esc(t.alt) + '" loading="lazy" src="' + esc(t.src) + '"' + (t.src ? "" : " hidden") + "></div>" +
          '<div class="x-tile__label"><h2>' + esc(t.col.name) + "</h2></div></a>";
      }).join("");
    }

    // Empty CMS photo slots: a photo from the slot's Wix collection (a tile: its product no. 1)
    $$("[data-cms-img][data-img-fallback]").forEach(function (el) {
      if (!el.hidden) return;
      var key = el.getAttribute("data-img-fallback");
      var f = el.closest("[data-tile-col]") ? tilePhoto(key) : pick(key);
      if (f) { el.src = f.src; el.alt = el.alt || f.p.name; el.hidden = false; }
    });

    // Product lists: the products picked in their CMS table, else their collection; the section hides only
    // if both are empty. The lookbook's heading comes from its CMS table too.
    var lbSec = $("[data-cms-section='lookbook']"), lbCMS = homePicks.lookbookCollection;
    if (lbSec && lbCMS && lbCMS.title) {
      var lbH = $(".x-h2", lbSec); if (lbH) lbH.innerHTML = md(lbCMS.title);
    }
    $$("[data-home-list]").forEach(function (box) {
      var list = pickedFor(box, P);
      if (!list.length) list = P.filter(function (p) { return inColl(p, box.getAttribute("data-home-fallback")); });
      list = list.slice(0, countFor(box, C));
      box.removeAttribute("aria-busy");
      if (!list.length) { box.innerHTML = ""; hideSection(box); return; }
      var tpl = box.getAttribute("data-tpl");
      box.innerHTML = list.map(function (p, i) {
        var delay = ' data-delay="' + (i % 3) * 80 + '"';
        if (tpl === "lookbook") {
          var src = p.images[1] || p.images[0] || "";
          return '<a href="' + pdpUrl(p) + '" class="lookbook__item' + (i === 0 ? " lookbook__item--tall" : "") + ' reveal"' + delay + '>' +
            '<div class="media"><img src="' + esc(src) + '" alt="' + esc(p.name) + '" loading="lazy"></div>' +
            '<span class="lookbook__tag">' + esc(p.name) + " · " + inr(p.price) + "</span></a>";
        }
        return '<a href="' + pdpUrl(p) + '" class="reveal"' + delay + '><div class="media arch"><img src="' + esc(p.images[0] || "") +
          '" alt="' + esc(p.name) + '" loading="lazy"></div><span>' + esc(p.name.split(" ")[0]) + "</span></a>";
      }).join("");
    });

    // Live prices for products named in the page
    $$("[data-price-of]").forEach(function (el) {
      var p = findProduct(P, el.getAttribute("data-price-of"));
      if (p) {
        el.textContent = inr(p.price);
        var a = el.closest("a[href^='/product']"); if (a && p.wix) a.setAttribute("href", pdpUrl(p));
      }
    });

    hideEmptyContent();
    observeReveals();
  }

  // Nothing is filled in on the site's side: text, buttons, links and photos Wix leaves empty are hidden.
  function hideSection(el) { var s = el.closest("section"); if (s) { s.hidden = true; s.setAttribute("data-empty", ""); } }
  function hideEmptyContent() {
    $$("[data-cms]").forEach(function (el) {
      if (el.textContent.trim()) return;
      el.hidden = true;
      var wrap = el.closest(".btn, .x-link");
      if (wrap && !wrap.textContent.trim()) wrap.hidden = true;
    });
    $$("[data-cms-href]").forEach(function (a) {
      if (a.getAttribute("href") !== "#") return;
      if ($("img", a)) a.removeAttribute("href"); else a.hidden = true;
    });
  }

  /* ==========================================================================
     BRIDE GALLERY  (homepage #SanjhShringarBride row + Our Story gallery)
     ========================================================================== */
  // Old "shop.html?c=x" style links (e.g. typed into the Wix CMS) become clean "/shop?c=x"
  function cleanUrl(u) {
    return String(u || "").replace(/^(?:\.?\/)?(index|shop|product|about|contact|policies)\.html(?=$|[?#])/i,
      function (m, n) { n = n.toLowerCase(); return n === "index" ? "/" : "/" + n; });
  }
  function cleanLinks() {
    $$("a[href]").forEach(function (a) { var h = a.getAttribute("href"), c = cleanUrl(h); if (c !== h) a.setAttribute("href", c); });
  }
  // Only links into this site (a page, or a full address on this site's domain)
  function safeLink(u) {
    u = cleanUrl(String(u || "").trim());
    if (/^\/(?!\/)/.test(u)) return u;
    try { var x = new URL(u); if (x.origin === location.origin) return cleanUrl(x.pathname) + x.search + x.hash; } catch (e) { /* not a URL */ }
    return "";
  }
  // Where "Shop her look" goes: the picked Wix product, else an on-site Outfit Link
  function lookLink(b, P) {
    var p = b.productId && (P || []).filter(function (x) { return x.id === b.productId; })[0];
    return p ? { href: pdpUrl(p), name: p.name } : { href: safeLink(b.link), name: "" };
  }
  function fitBrideRow() {
    var row = $("[data-brides-row]");
    if (!row) return;
    var shown = $$("a", row).filter(function (a) { var im = $("img", a); return im && !im.hidden && im.getAttribute("src"); });
    $$("a", row).forEach(function (a) { a.hidden = shown.indexOf(a) < 0; });
    if (!shown.length) { hideSection(row); return; }
    row.style.setProperty("--n", shown.length);
    row.classList.toggle("insta--few", shown.length < 6);
  }
  function applyBrides(B, P, C) {
    applyReviews(B || [], P, C);
    if (!B || !B.length) { fitBrideRow(); return; }
    // Homepage row: brides marked "Show on Homepage" (or all, if none are marked) take the first slots
    var row = $("[data-brides-row]");
    if (row) {
      var picks = B.filter(function (b) { return b.home; });
      if (!picks.length) picks = B;
      var max = countFor(row, C);
      $$("a", row).forEach(function (a, i) {
        if (i >= max) { var x = $("img", a); if (x) { x.hidden = true; x.removeAttribute("src"); } return; }
        var b = picks[i]; if (!b) return;
        var im = $("img", a); if (!im) return;
        im.src = b.thumb; im.alt = b.name ? b.name + ", a Sanjh Shringar bride" : "A Sanjh Shringar bride"; im.hidden = false;
        a.setAttribute("href", lookLink(b, P).href || "/about#brides");
        a.setAttribute("aria-label", b.name ? "See " + b.name + "'s look" : "See our brides");
        var cap = $(".insta__cap", a) || a.appendChild(document.createElement("span"));
        cap.className = "insta__cap"; cap.textContent = b.name || "";
      });
    }
    fitBrideRow();
    // Our Story page: the full gallery
    var gal = $("[data-brides-gallery]");
    if (gal) {
      gal.innerHTML = B.map(function (b, i) {
        var look = lookLink(b, P), link = look.href;
        return '<figure class="bride reveal" data-delay="' + (i % 3) * 80 + '">' +
          '<div class="bride__img media"><img src="' + esc(b.photo) + '" alt="' + esc(b.name ? b.name + ", a Sanjh Shringar bride" : "A Sanjh Shringar bride") + '" loading="lazy"></div>' +
          '<figcaption>' + (b.name ? '<strong class="bride__name">' + esc(b.name) + "</strong>" : "") +
            (b.caption ? '<span class="bride__cap">' + esc(b.caption) + "</span>" : "") +
            (b.review ? '<span class="bride__review">“' + esc(b.review) + "”</span>" : "") +
            (link ? '<a class="x-link" href="' + esc(link) + '">' + (look.name ? "Shop the " + esc(look.name) : "Shop her look") + ' <svg class="icon"><use href="#i-arrow"/></svg></a>' : "") +
          "</figcaption></figure>";
      }).join("");
      var sec = gal.closest("[data-brides-section]"); if (sec) sec.hidden = false;
      observeReveals();
    }
  }

  /* Reviews: Brides entries with "Her review" filled in fill the homepage quote section
     (one at a time, changing every 7 seconds). Hidden until one exists; quote.show = no
     always hides it. No review text is typed into the site or the Homepage Content rows. */
  function stars(n) {
    var one = '<svg class="icon icon--fill"><use href="#i-star"/></svg>', s = "";
    for (var i = 0; i < n; i++) s += one;
    return s;
  }
  function applyReviews(B, P, C) {
    var sec = $("[data-cms-section='quote']");
    if (!sec) return;
    var show = String((C && C["quote.show"] && C["quote.show"].text) || "").trim().toLowerCase();
    var R = B.filter(function (b) { return b.review; });
    if (!R.length || /^(no|hide|hidden|off|false|0)$/.test(show)) return;
    R = R.slice(0, C && C["quote.count"] ? countFor(sec, C) : 6);
    var im = $("[data-review-img]", sec), bq = $("blockquote", sec), cap = $("figcaption", sec), st = $(".stars", sec);
    var i = 0;
    function put(b) {
      if (im) { im.src = b.photo; im.alt = b.name ? b.name + ", a Sanjh Shringar bride" : "A Sanjh Shringar bride"; im.hidden = false; }
      if (bq) { bq.textContent = "“" + b.review.replace(/^["“]|["”]$/g, "") + "”"; bq.hidden = false; }
      var look = lookLink(b, P);
      if (cap) { cap.textContent = [b.name, look.name].filter(Boolean).join(" · "); cap.hidden = !cap.textContent; }
      if (st) { st.innerHTML = stars(b.rating || 5); st.hidden = !b.rating; st.setAttribute("aria-label", (b.rating || 5) + " out of 5 stars"); }
    }
    put(R[0]);
    sec.hidden = false; sec.removeAttribute("data-empty");
    var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (R.length > 1 && !reduce) setInterval(function () {
      i = (i + 1) % R.length;
      sec.classList.add("is-swapping");
      setTimeout(function () { put(R[i]); sec.classList.remove("is-swapping"); }, 350);
    }, 7000);
  }

  /* ==========================================================================
     BOOT (runs once products are known)
     ========================================================================== */
  function boot(P, C) {
    var LIVE = !!W;
    var wish = load("ss_wish", []);

    function byHandle(h) {
      if (!h) return null;
      var hs = slugify(h);
      return P.filter(function (p) { return p.h === h; })[0]
        || P.filter(function (p) { return slugify(p.name) === hs || p.h === hs; })[0]
        || P.filter(function (p) { return p.h.indexOf(hs) === 0 || hs.indexOf(p.h) === 0 || slugify(p.name).indexOf(hs) === 0; })[0]
        || null;
    }
    function inCol(p, c) { return !c || c === "all" || p.cols.indexOf(c) > -1; }
    function hasChoices(p) { return LIVE ? (p.options || []).length > 0 : (p.sizes || []).length > 0; }

    /* ---------- Cards ---------- */
    function card(p) {
      var wished = wish.indexOf(p.h) > -1;
      var off = p.was ? Math.round((1 - p.price / p.was) * 100) : 0;
      var tag = p.was ? '<span class="tag tag--sale">' + off + "% off</span>" : (p.tag ? '<span class="tag tag--gold">' + esc(p.tag) + "</span>" : "");
      var main = p.images[0] ? '<img class="card__img" src="' + esc(p.images[0]) + '" alt="' + esc(p.name) + '" loading="lazy">' : "";
      var hover = p.images[1] ? '<img class="card__img2" src="' + esc(p.images[1]) + '" alt="" loading="lazy">' : "";
      var quickLabel = LIVE && hasChoices(p) ? "Choose size" : "Quick add";
      var gone = !isAvailable(p);
      if (gone) tag = '<span class="tag tag--soldout">Sold out</span>';
      return '<article class="card' + (gone ? " card--soldout" : "") + '">' +
        '<div class="card__media">' + main + hover +
          '<div class="card__tags">' + tag + "</div>" +
          '<button class="card__wish" data-wish="' + esc(p.h) + '" aria-label="Save ' + esc(p.name) + ' to wishlist" aria-pressed="' + wished + '"><svg class="icon"><use href="#i-heart"/></svg></button>' +
          (gone ? "" : '<button class="btn btn--primary card__quick" data-quick="' + esc(p.h) + '">' + quickLabel + "</button>") +
        "</div>" +
        '<div class="card__body">' +
          '<h3 class="card__name"><a href="/product?p=' + encodeURIComponent(p.h) + '">' + esc(p.name) + "</a></h3>" +
          '<p class="card__meta">' + esc(p.occasion || "") + "</p>" +
          '<p class="price">' + inr(p.price) + (p.was ? " <s>" + inr(p.was) + '</s> <span class="save">Save ' + inr(p.was - p.price) + "</span>" : "") + "</p>" +
        "</div></article>";
    }

    // Product rows: the products picked in their CMS table (data-cms-picks), else their collection
    $$("[data-grid]").forEach(function (g) {
      picksP.then(function () {
        var c = g.getAttribute("data-collection"), n = countFor(g, C);
        var list = pickedFor(g, P);
        // A looping row shows every product picked in the CMS, in the order picked there
        if (list.length && g.hasAttribute("data-loop")) n = 24;
        if (!list.length) list = P.filter(function (p) { return inCol(p, c); });
        if (!list.length) { g.innerHTML = ""; hideSection(g); return; }
        g.innerHTML = list.slice(0, n).map(card).join("");
        if (g.hasAttribute("data-loop")) loopRail(g);
        observeReveals();
      });
    });

    /* ---------- Looping rail (The Wedding Edit) ----------
       When the cards don't all fit, a copy of them follows the originals and the row glides left forever:
       once it has moved one full set along it jumps back by that much, which looks the same. It stops while
       the pointer is on it, something in it has keyboard focus, it's off screen or the tab is hidden, and
       for a few seconds after a swipe or an arrow press. With reduced motion it never moves on its own.
       The arrows step one card back or forward, also looping. */
    function loopRail(rail) {
      var wrap = rail.closest(".rail-loop");
      var btns = wrap ? $$("[data-loop-dir]", wrap) : [];
      var originals = $$(":scope > .card", rail);
      var SPEED = 28;                         // pixels per second
      var pos = 0, setW = 0, last = 0, raf = 0, tween = null, holdUntil = 0, hover = false, focusIn = false, seen = true, wrote = -1;
      function step() { var c = originals[0]; return c ? c.getBoundingClientRect().width + parseFloat(getComputedStyle(rail).columnGap || 0) : 300; }
      function clearCopies() { $$(":scope > [data-loop-copy]", rail).forEach(function (el) { rail.removeChild(el); }); }
      function setup() {
        clearCopies();
        var fits = rail.scrollWidth <= rail.clientWidth + 2;
        btns.forEach(function (b) { b.hidden = fits; });
        rail.classList.toggle("is-looping", !fits);
        if (fits) { stop(); setW = 0; return; }
        setW = step() * originals.length;
        originals.forEach(function (el) {
          var k = el.cloneNode(true);
          k.setAttribute("data-loop-copy", ""); k.setAttribute("aria-hidden", "true");
          $$("a, button", k).forEach(function (f) { f.setAttribute("tabindex", "-1"); });
          rail.appendChild(k);
        });
        pos = rail.scrollLeft % setW;
        start();
      }
      function put() {
        pos = ((pos % setW) + setW) % setW;
        wrote = Math.round(pos);
        rail.scrollLeft = pos;
      }
      function moving() { return !reduceMotion && !hover && !focusIn && seen && !document.hidden && Date.now() > holdUntil; }
      function frame(t) {
        raf = requestAnimationFrame(frame);
        var dt = last ? Math.min((t - last) / 1000, 0.25) : 0; last = t;
        if (tween) {
          var k = Math.min((t - tween.t0) / tween.dur, 1), e = 1 - Math.pow(1 - k, 3);
          pos = tween.from + (tween.to - tween.from) * e;
          if (k >= 1) tween = null;
          put();
        } else if (moving()) { pos += SPEED * dt; put(); }
      }
      function start() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
      function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }
      // Arrows: one card back or forward, then a short pause before gliding again
      btns.forEach(function (b) {
        b.addEventListener("click", function () {
          if (!setW) return;
          var dir = +b.getAttribute("data-loop-dir"), s = step();
          var from = tween ? tween.to : pos;
          var to = Math.round(from / s) * s + dir * s;      // land on a card edge
          holdUntil = Date.now() + 4000;
          if (reduceMotion) { tween = null; pos = to; put(); return; }
          tween = { from: pos, to: to, t0: performance.now(), dur: 520 };
        });
      });
      // A swipe or trackpad scroll by the visitor: follow it, and wait before gliding again
      // Near either end it jumps a whole set (the copy looks the same), so a swipe never runs out of row.
      rail.addEventListener("scroll", function () {
        if (!setW || tween || Math.abs(rail.scrollLeft - wrote) <= 2) return;
        var x = rail.scrollLeft, max = rail.scrollWidth - rail.clientWidth;
        if (x > max - 40) x -= setW; else if (x < 40) x += setW;
        if (x !== rail.scrollLeft) { wrote = Math.round(x); rail.scrollLeft = x; }
        pos = x; holdUntil = Date.now() + 3000;
      }, { passive: true });
      rail.addEventListener("pointerdown", function () { holdUntil = Date.now() + 3000; tween = null; });
      rail.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") hover = true; });
      rail.addEventListener("pointerleave", function () { hover = false; });
      rail.addEventListener("focusin", function () { focusIn = true; });
      rail.addEventListener("focusout", function () { focusIn = false; });
      if ("IntersectionObserver" in window) new IntersectionObserver(function (en) { seen = en[0].isIntersecting; }).observe(rail);
      var rt; window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(setup, 200); });
      setup();
    }

    /* ---------- Wishlist (saved in this browser) ---------- */
    function updateWishUI() {
      var b = $("[data-wish-count]");
      if (b) { b.textContent = wish.length; b.hidden = wish.length === 0; }
      $$("[data-wish]").forEach(function (btn) { btn.setAttribute("aria-pressed", String(wish.indexOf(btn.getAttribute("data-wish")) > -1)); });
      var pw = $("[data-pdp-wish]");
      if (pw) pw.setAttribute("aria-pressed", String(wish.indexOf(pw.getAttribute("data-h")) > -1));
    }
    function toggleWish(h) {
      var i = wish.indexOf(h), p = byHandle(h);
      if (i > -1) { wish.splice(i, 1); showToast("Removed from your wishlist"); }
      else { wish.push(h); showToast((p ? p.name : "Item") + " saved to your wishlist"); }
      save("ss_wish", wish); updateWishUI();
      if (shopGrid && col === "wishlist") renderShop();
    }

    /* ======================================================================
       CART — one interface, two engines
       ====================================================================== */
    var local = load("ss_cart", []);
    var Cart = LIVE ? {
      view: function () { return W.getCart(); },
      add: function (p, sel, qty) { return W.addToCart(p.id, sel.variantId, qty); },
      qty: function (lineId, q) { return W.updateLine(lineId, q); },
      remove: function (lineId) { return W.removeLine(lineId); },
      checkout: function (addr, onStep) { return W.checkout(addr, onStep, coId); }
    } : {
      view: function () {
        var lines = local.map(function (i) {
          var p = byHandle(i.h); if (!p) return null;
          return { lineId: i.k, name: p.name, qty: i.q, total: p.price * i.q, desc: "Size: " + i.s + (i.x ? " · " + i.x : ""), image: p.images[0], slug: p.h };
        }).filter(Boolean);
        return Promise.resolve({ lines: lines, count: lines.reduce(function (s, l) { return s + l.qty; }, 0), subtotal: lines.reduce(function (s, l) { return s + l.total; }, 0) });
      },
      add: function (p, sel, qty) {
        var key = p.h + "|" + sel.label + "|" + (sel.extras || "");
        var line = local.filter(function (i) { return i.k === key; })[0];
        if (line) line.q += qty; else local.push({ k: key, h: p.h, s: sel.label, q: qty, x: sel.extras || "" });
        save("ss_cart", local); return this.view();
      },
      qty: function (lineId, q) {
        local = local.map(function (i) { if (i.k === lineId) i.q = q; return i; }).filter(function (i) { return i.q > 0; });
        save("ss_cart", local); return this.view();
      },
      remove: function (lineId) { local = local.filter(function (i) { return i.k !== lineId; }); save("ss_cart", local); return this.view(); },
      checkout: function () { return Promise.reject(new Error("demo")); }
    };

    var cartState = { lines: [], count: 0, subtotal: 0 }, busy = false;
    /* Pieces the customer has unticked in the bag (line ids). Everything is ticked unless unticked here;
       only ticked pieces go to checkout. Kept on this device. */
    var OFF_KEY = "ss_bag_off", bagOff = load(OFF_KEY, []);
    function picked() { return cartState.lines.filter(function (l) { return bagOff.indexOf(l.lineId) < 0; }); }
    function pickedIds() { var p = picked(); return p.length === cartState.lines.length ? null : p.map(function (l) { return l.lineId; }); }
    function pickedTotal() { return picked().reduce(function (s, l) { return s + l.total; }, 0); }
    var coId = "";   // the checkout the checkout page is paying for
    function setBusy(on) { busy = on; var b = $("[data-cart-body]"); if (b) b.classList.toggle("is-busy", on); }

    function renderCart(c) {
      if (CO_PAGE && c && cartState.id && c !== cartState) {
        // The bag changed while on the checkout page: re-read the totals (or say it's empty)
        setTimeout(function () { if (!c.lines.length) coMessage("Your bag is empty", "Add a piece you love, then come back to check out."); else refreshSummary(); }, 0);
      }
      cartState = c || cartState;
      // forget ticks for pieces no longer in the bag
      var live = cartState.lines.map(function (l) { return l.lineId; });
      var keepOff = bagOff.filter(function (id) { return live.indexOf(id) > -1; });
      if (keepOff.length !== bagOff.length) { bagOff = keepOff; save(OFF_KEY, bagOff); }
      var n = cartState.count, badge = $("[data-bag-count]");
      if (badge) { badge.textContent = n; badge.hidden = n === 0; }
      var body = $("[data-cart-body]"), foot = $("[data-cart-foot]");
      if (!body) return;
      if (!cartState.lines.length) {
        body.innerHTML = '<div class="cart__empty"><svg class="icon icon--lg"><use href="#i-bag"/></svg><p class="h3">Your bag is empty</p><p>Let’s find something beautiful for your celebration.</p><a class="btn btn--primary" href="/shop?c=bridal">Shop bridal</a><a class="link-arrow" href="/shop?c=bridesmaids">Or browse bridesmaids <svg class="icon"><use href="#i-arrow"/></svg></a></div>';
        foot.innerHTML = ""; return;
      }
      body.innerHTML = cartState.lines.map(function (l) {
        var lp = !l.slug && l.productId ? P.filter(function (x) { return x.id === l.productId; })[0] : null;
        var slug = l.slug || (lp && lp.h);
        var href = slug ? "/product?p=" + encodeURIComponent(slug) : "#";
        var on = bagOff.indexOf(l.lineId) < 0;
        return '<div class="cart__item' + (on ? "" : " is-off") + '"><div class="cart__pic"><a href="' + href + '">' + (l.image ? '<img src="' + esc(l.image) + '" alt="">' : "") + "</a>" +
          '<button type="button" class="cart__pick" data-pick="' + esc(l.lineId) + '" role="checkbox" aria-checked="' + on + '" aria-label="Include ' + esc(l.name) + ' in checkout"><svg class="icon"><use href="#i-check"/></svg></button></div><div class="cart__info">' +
          '<a class="cart__name" href="' + href + '">' + esc(l.name) + "</a>" +
          (l.desc ? '<span class="cart__meta">' + esc(l.desc) + "</span>" : "") +
          '<div class="cart__row"><div class="qty qty--sm"><button data-cq="' + esc(l.lineId) + '" data-q="' + (l.qty - 1) + '" aria-label="Decrease"><svg class="icon"><use href="#i-minus"/></svg></button><span>' + l.qty + '</span><button data-cq="' + esc(l.lineId) + '" data-q="' + (l.qty + 1) + '" aria-label="Increase"><svg class="icon"><use href="#i-plus"/></svg></button></div>' +
          "<strong>" + inr(l.total) + "</strong></div>" +
          '<button class="cart__remove" data-cr="' + esc(l.lineId) + '"><svg class="icon"><use href="#i-trash"/></svg> Remove</button></div></div>';
      }).join("");
      var sel = picked(), allOn = sel.length === cartState.lines.length;
      var waText = "Hi Sanjh Shringar, I'd like to order: " + sel.map(function (l) { return l.name + (l.desc ? " (" + l.desc + ")" : "") + " x" + l.qty; }).join(", ");
      // Checkout needs an account: signed out, the button goes to the login card, which comes back to this page.
      var signedIn = LIVE && W.isMember && W.isMember();
      foot.innerHTML =
        '<div class="cart__total"><span>Subtotal' + (allOn ? "" : ' <small>(' + sel.length + " of " + cartState.lines.length + " selected)</small>") + "</span><strong>" + inr(pickedTotal()) + "</strong></div>" +
        '<p class="cart__note">' + (LIVE ? "Shipping and taxes are calculated at checkout." : "Taxes included.") + " Custom sizing is free and confirmed with your stylist after you order.</p>" +
        (!sel.length ? '<button class="btn btn--primary btn--block" disabled>Select a piece to check out</button>'
          : !LIVE ? '<a class="btn btn--wa btn--block" href="' + WA + "?text=" + encodeURIComponent(waText) + '"><svg class="icon"><use href="#i-chat"/></svg> Order on WhatsApp</a>'
          : signedIn ? '<button class="btn btn--primary btn--block" data-checkout><svg class="icon"><use href="#i-shield"/></svg> Secure checkout</button>'
          : '<a class="btn btn--primary btn--block" href="' + loginHref() + '"><svg class="icon"><use href="#i-lock"/></svg> Log in to checkout</a>' +
            '<p class="cart__login-note">Log in or create an account to place your order. We\'ll bring you right back here.</p>');
    }
    // The login card's address for "come back to this page afterwards"
    function loginHref(back) {
      return "/account?back=" + encodeURIComponent(back || (location.pathname + location.search + "#bag"));
    }
    function refreshCart() { return Cart.view().then(renderCart).catch(function () { renderCart(); }); }
    document.addEventListener("click", function (e) {
      var t = e.target.closest && e.target.closest("[data-pick]");
      if (!t) return;
      e.preventDefault();
      var id = t.getAttribute("data-pick"), at = bagOff.indexOf(id);
      if (at > -1) bagOff.splice(at, 1); else bagOff.push(id);
      save(OFF_KEY, bagOff);
      renderCart();
      var again = $('[data-pick="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]'); if (again) again.focus();
      if (CO_PAGE && picked().length) refreshSummary();
    });

    /* ---------- Delivery details step (before the Wix payment page) ----------
       The address goes onto the Wix checkout, so Wix opens with it filled in.
       "Save this as my default address" keeps it on this device (to fill the form next time)
       and adds it to the Wix CMS collection SS_WIX.addressesCollection. */
    var ADDR_KEY = "ss_default_address", ADDR_SYNCED = "ss_default_address_synced", ADDR_ROW = "ss_default_address_row";
    var STATES = [["IN-AN","Andaman and Nicobar Islands"],["IN-AP","Andhra Pradesh"],["IN-AR","Arunachal Pradesh"],["IN-AS","Assam"],["IN-BR","Bihar"],
      ["IN-CH","Chandigarh"],["IN-CT","Chhattisgarh"],["IN-DN","Dadra and Nagar Haveli and Daman and Diu"],["IN-DL","Delhi"],["IN-GA","Goa"],
      ["IN-GJ","Gujarat"],["IN-HR","Haryana"],["IN-HP","Himachal Pradesh"],["IN-JK","Jammu and Kashmir"],["IN-JH","Jharkhand"],["IN-KA","Karnataka"],
      ["IN-KL","Kerala"],["IN-LA","Ladakh"],["IN-LD","Lakshadweep"],["IN-MP","Madhya Pradesh"],["IN-MH","Maharashtra"],["IN-MN","Manipur"],
      ["IN-ML","Meghalaya"],["IN-MZ","Mizoram"],["IN-NL","Nagaland"],["IN-OR","Odisha"],["IN-PY","Puducherry"],["IN-PB","Punjab"],
      ["IN-RJ","Rajasthan"],["IN-SK","Sikkim"],["IN-TN","Tamil Nadu"],["IN-TG","Telangana"],["IN-TR","Tripura"],["IN-UP","Uttar Pradesh"],
      ["IN-UT","Uttarakhand"],["IN-WB","West Bengal"]];
    var ADDR_FIELDS = [
      { k: "email", label: "Email", type: "email", auto: "email", full: true },
      { k: "firstName", label: "First name", auto: "given-name" },
      { k: "lastName", label: "Last name", auto: "family-name" },
      { k: "phone", label: "Phone", type: "tel", auto: "tel-national", full: true, prefix: "+91", pattern: "[0-9]{10}", hint: "10-digit mobile number" },
      { k: "line1", label: "Address", auto: "address-line1", full: true, placeholder: "House / flat no., building, street" },
      { k: "line2", label: "Area, landmark", auto: "address-line2", full: true, optional: true },
      { k: "city", label: "City", auto: "address-level2" },
      { k: "pin", label: "PIN code", auto: "postal-code", pattern: "[0-9]{6}", inputmode: "numeric" },
      { k: "state", label: "State", select: true, full: true }
    ];
    /* Order summary under the delivery form: the bag as Wix prices it (items, delivery, promo code, total),
       read from the Wix checkout. That total is what Razorpay charges. */
    var summaryCheckout = null;
    function renderSummary(k) {
      var box = $("[data-osum]");
      if (!box || !k) return;
      if (!summaryCheckout) track("begin_checkout", { currency: k.currency || "INR", value: k.total, items: k.items.map(function (i) { return gaItem({ name: i.name, unit: i.unit }, { item_id: i.sku || i.name, item_variant: i.desc.join(" · "), quantity: i.qty }); }) });
      summaryCheckout = k;
      var count = k.items.reduce(function (n, i) { return n + i.qty; }, 0);
      var applied = k.couponRefs || [];
      box.innerHTML = '<div class="osum__head"><h2 class="co__h" id="osum-h">Order summary <span class="osum__count">(' + count + (count === 1 ? " item" : " items") + ")</span></h2>" +
        '<button type="button" class="ship__link" data-co-editbag>Edit bag</button></div>' +
        '<ul class="osum__items">' + k.items.map(function (i) {
          return '<li class="osum__item">' + (i.image ? '<img src="' + esc(i.image) + '" alt="" loading="lazy">' : "<span></span>") +
            '<div><p class="osum__name">' + esc(i.name) + "</p>" + (i.desc.length ? '<p class="osum__meta">' + esc(i.desc.join(" · ")) + "</p>" : "") +
            (i.qty > 1 ? '<p class="osum__meta">Qty ' + i.qty + "</p>" : "") + "</div><strong>" + inr(i.total) + "</strong></li>";
        }).join("") + "</ul>" +
        '<div class="osum__promo">' + (applied.length
          ? applied.map(function (c) {
              return '<p class="osum__code"><svg class="icon"><use href="#i-check"/></svg><span><b>' + esc(c.code) + "</b> applied</span>" +
                '<button type="button" class="ship__link" data-coupon-remove="' + esc(c.id) + '">Remove</button></p>';
            }).join("")
          : '<div class="osum__form" data-coupon-form><label class="sr-only" for="osum-code">Promo code</label>' +
            '<input id="osum-code" data-coupon-input autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Enter a promo code">' +
            '<button type="button" class="btn btn--outline" data-coupon-apply>Apply</button></div>') +
        '<p class="osum__err" data-coupon-err role="alert"></p></div>' +
        '<dl class="osum__totals"><div><dt>Subtotal</dt><dd>' + inr(k.subtotal) + "</dd></div>" +
        "<div><dt>Delivery</dt><dd>" + (k.shipping ? inr(k.shipping) : "Free") + "</dd></div>" +
        (k.discount ? '<div class="osum__save"><dt>Discount</dt><dd>−' + inr(k.discount) + "</dd></div>" : "") +
        (k.tax && !k.taxIncluded ? "<div><dt>Tax</dt><dd>" + inr(k.tax) + "</dd></div>" : "") +
        '<div class="osum__total"><dt>Total</dt><dd>' + inr(k.total) + "</dd></div></dl>";
      var t = $("[data-ship-total]"); if (t) t.textContent = inr(k.total);
    }
    function couponBusy(on) { var box = $("[data-osum]"); if (box) box.classList.toggle("is-busy", on); }
    function applyPromo() {
      var input = $("[data-coupon-input]"), err = $("[data-coupon-err]");
      if (!input || !summaryCheckout) return;
      err.textContent = "";
      couponBusy(true);
      W.applyCoupon(summaryCheckout.checkoutId, input.value).then(function (k) {
        renderSummary(k); showToast("Promo code applied");
      }, function (e) {
        couponBusy(false); err.textContent = (e && e.message) || "Couldn't apply the code."; input.focus();
      }).then(function () { couponBusy(false); });
    }
    document.addEventListener("click", function (e) {
      var t = e.target.closest("[data-coupon-open],[data-coupon-apply],[data-coupon-remove],[data-co-editbag]");
      if (!t) return;
      if (t.hasAttribute("data-co-editbag")) { var bag = $("[data-open-cart]"); if (bag) bag.click(); return; }
      if (t.hasAttribute("data-coupon-open")) {
        var form = $("[data-coupon-form]"); if (!form) return;
        form.hidden = !form.hidden; t.setAttribute("aria-expanded", String(!form.hidden));
        if (!form.hidden) $("[data-coupon-input]").focus();
        return;
      }
      if (t.hasAttribute("data-coupon-apply")) { applyPromo(); return; }
      if (!summaryCheckout) return;
      couponBusy(true);
      W.removeCoupon(summaryCheckout.checkoutId, t.getAttribute("data-coupon-remove")).then(renderSummary, function () {
        showToast("Couldn't remove the code. Please try again.");
      }).then(function () { couponBusy(false); });
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && e.target.matches && e.target.matches("[data-coupon-input]")) { e.preventDefault(); applyPromo(); }
    });

    // One form field (used by the bag's delivery step and the account page). v = current values.
    function fieldHTML(f, v, pre) {
      var id = pre + f.k, val = esc(v[f.k] || "");
      var input = f.select
        ? '<select id="' + id + '" name="' + f.k + '" required autocomplete="address-level1"><option value="">Select your state</option>' +
            STATES.map(function (s) { return '<option value="' + s[0] + '"' + (v.state === s[0] ? " selected" : "") + ">" + s[1] + "</option>"; }).join("") + "</select>"
        : '<input id="' + id + '" name="' + f.k + '" type="' + (f.type || "text") + '" autocomplete="' + f.auto + '" value="' + val + '"' +
            (f.optional ? "" : " required") + (f.pattern ? ' pattern="' + f.pattern + '"' : "") + (f.inputmode ? ' inputmode="' + f.inputmode + '"' : "") +
            (f.type === "tel" ? ' inputmode="numeric" maxlength="10"' : "") + (f.placeholder ? ' placeholder="' + f.placeholder + '"' : "") +
            (f.readonly ? " readonly" : "") + ">";
      if (f.prefix) input = '<div class="ship__tel"><span>' + f.prefix + "</span>" + input + "</div>";
      return '<div class="f' + (f.full ? " f--full" : "") + '"><label for="' + id + '">' + f.label + (f.optional ? " <span>(optional)</span>" : "") + "</label>" +
        input + (f.hintText ? '<p class="f__hint">' + f.hintText + "</p>" : "") + '<p class="f__err"></p></div>';
    }
    function addrFields(keys) { return ADDR_FIELDS.filter(function (f) { return keys.indexOf(f.k) > -1; }); }
    // A signed-in customer's details and default address (the first address on their Wix account)
    function memberContact(me) { return { email: me.email, firstName: me.firstName, lastName: me.lastName, phone: me.phone }; }
    function memberDefault(me) {
      var a = me && me.addresses[0];
      return a ? Object.assign(memberContact(me), { line1: a.line1, line2: a.line2, city: a.city, pin: a.pin, state: a.state }) : null;
    }
    /* ---------- Checkout page (/checkout) ----------
       Like the Wix checkout page, minus its "Delivery method" and "Payment" steps: customer and delivery
       details on the left, the order summary with the promo code on the right, then "Continue to payment"
       opens Razorpay for the checkout's total. */
    var CO_PAGE = document.body.classList.contains("checkout-page") && !!document.querySelector("[data-co]"); // not /payment-cancelled, which only shares the look
    function renderAddressStep() {
      var box = $("[data-co-form]"), actions = $("[data-co-actions]");
      if (!box) return;
      var saved = acctMe ? memberDefault(acctMe) : load(ADDR_KEY, null), v = saved || (acctMe ? memberContact(acctMe) : {});
      // A complete saved address shows as a card only; the form opens with "Add new address" or "Edit".
      var useSaved = !!saved && ["firstName", "lastName", "line1", "city", "pin", "state"].every(function (k) { return saved[k]; }) &&
        /^[1-9][0-9]{5}$/.test(saved.pin) && STATES.some(function (x) { return x[0] === saved.state; }) &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(saved.email || "") && /^[6-9][0-9]{9}$/.test(saved.phone || "");
      var login = $("[data-co-login]"); if (login) login.hidden = !!acctMe;
      box.removeAttribute("aria-busy");
      box.innerHTML = '<form class="form ship co__form" id="ship-form" novalidate>' +
        '<section class="co__sec" aria-labelledby="co-delivery"><h2 class="co__h" id="co-delivery">Customer &amp; delivery details</h2>' +
          (useSaved ? (acctMe ? accountCard(saved) : savedCard(saved)) +
            '<button type="button" class="ship__add" data-ship-add><svg class="icon"><use href="#i-plus"/></svg> Add new address</button>' : "") +
          '<div class="ship__fields" data-ship-fields' + (useSaved ? " hidden" : "") + ">" +
          (useSaved ? '<button type="button" class="ship__link ship__use-saved" data-ship-use-saved>Use my saved address</button>' : "") +
          '<div class="form__grid">' + ["firstName", "lastName", "email", "phone", "line1", "line2", "city", "pin", "state"].map(function (k) {
            return fieldHTML(addrFields([k])[0], v, "ship-");
          }).join("") + "</div>" +
          '<p class="ship__note">Your order confirmation and updates go to this email and phone.</p>' +
          '<label class="check ship__save"><input type="checkbox" name="save" id="ship-save"' + (saved && !useSaved ? " checked" : "") + "> Save this as my default address</label></div>" +
          '<p class="ship__country"><svg class="icon"><use href="#i-truck"/></svg> Delivering within India · Free delivery</p></section>' +
        "</form>";
      actions.innerHTML =
        '<div class="co__total"><span>Total</span><strong data-ship-total>' + inr(pickedTotal()) + "</strong></div>" +
        '<button class="btn btn--primary btn--block co__pay" type="submit" form="ship-form"><svg class="icon"><use href="#i-shield"/></svg> Continue to payment</button>' +
        '<p class="co__pay-note"><svg class="icon"><use href="#i-shield"/></svg> You\'ll pay securely with Razorpay: UPI, cards, net banking or wallets.</p>';
    }
    function refreshSummary() {
      if (!cartState.id) return Promise.resolve();
      return W.checkoutFor(pickedIds()).then(function (id) { coId = id; return W.getCheckout(id); }).then(renderSummary, function () {
        var box = $("[data-osum]");
        if (box) box.innerHTML = '<h2 class="co__h">Order summary</h2><p class="osum__wait">We couldn\'t load your order summary. Please refresh the page.</p>';
      });
    }
    function coMessage(title, text) {
      var grid = $("[data-co-grid]"), msg = $("[data-co-msg]");
      if (grid) grid.hidden = true;
      if (msg) { msg.hidden = false; $("[data-co-msg-title]").textContent = title; $("[data-co-msg-text]").textContent = text; }
    }
    function initCheckoutPage() {
      if (!LIVE) { coMessage("Checkout is unavailable", "Please order on WhatsApp and we'll confirm everything with you."); return; }
      if (!(W.isMember && W.isMember())) { location.replace(loginHref("/secure-checkout")); return; }
      Promise.all([Cart.view(), meP]).then(function (r) {
        var c = r[0];
        if (!c || !c.lines || !c.lines.length) { coMessage("Your bag is empty", "Add a piece you love, then come back to check out."); return; }
        renderCart(c);
        if (!picked().length) { bagOff = []; save(OFF_KEY, bagOff); renderCart(); }
        renderAddressStep();
        refreshSummary();
      }, function () { coMessage("Checkout is unavailable", "We couldn't open your bag. Please refresh, or order on WhatsApp."); });
    }
    // The customer's own saved address: Edit puts them in the form (already filled in), Delete removes it
    // from this device and from Wix. Delete asks once more on the button itself (no pop-up).
    function savedCard(a) {
      var st = STATES.filter(function (x) { return x[0] === a.state; })[0];
      var lines = [[a.firstName, a.lastName].join(" ").trim(), [a.line1, a.line2].filter(Boolean).join(", "),
        [a.city, (st ? st[1] : "") + (a.pin ? " " + a.pin : "")].filter(Boolean).join(", "), a.phone ? "+91 " + a.phone : "", a.email || ""].filter(Boolean);
      return '<div class="ship__saved" data-ship-saved><p class="ship__saved-h">Your saved address</p>' +
        "<address>" + lines.map(esc).join("<br>") + "</address>" +
        '<div class="ship__saved-actions"><button type="button" class="ship__link" data-ship-edit>Edit</button>' +
        '<button type="button" class="ship__link ship__link--danger" data-ship-delete>Delete</button></div>' +
        "</div>";
    }
    function addrLines(a) {
      var st = STATES.filter(function (x) { return x[0] === a.state; })[0];
      return [[a.line1, a.line2].filter(Boolean).join(", "), [a.city, (st ? st[1] : "") + (a.pin ? " " + a.pin : "")].filter(Boolean).join(", ")].filter(Boolean);
    }
    // Signed in: the default address comes from the account; it's managed on /account#addresses.
    function accountCard(a) {
      return '<div class="ship__saved"><p class="ship__saved-h">Your default address</p>' +
        "<address>" + [[a.firstName, a.lastName].join(" ").trim()].concat(addrLines(a), a.phone ? ["+91 " + a.phone] : [], a.email ? [a.email] : []).filter(Boolean).map(esc).join("<br>") + "</address>" +
        '<div class="ship__saved-actions"><a class="ship__link" href="/account#addresses">Manage addresses</a></div>' +
        "</div>";
    }
    function deleteSavedAddress(btn) {
      if (!btn.hasAttribute("data-armed")) {
        btn.setAttribute("data-armed", ""); btn.textContent = "Tap again to delete";
        setTimeout(function () { if (btn.isConnected) { btn.removeAttribute("data-armed"); btn.textContent = "Delete"; } }, 4000);
        return;
      }
      var coll = (window.SS_WIX || {}).addressesCollection, row = load(ADDR_ROW, "");
      [ADDR_KEY, ADDR_SYNCED, ADDR_ROW].forEach(function (k) { try { localStorage.removeItem(k); } catch (e) { /* unavailable */ } });
      if (row && W && W.deleteAddress) W.deleteAddress(coll, row).catch(function (e) {
        console.warn("[Sanjh Shringar] Couldn't delete the saved address in Wix:", e && e.message);
      });
      renderAddressStep();
      showToast("Your saved address has been deleted");
    }
    document.addEventListener("click", function (e) {
      var t = e.target.closest && e.target.closest("[data-ship-edit],[data-ship-delete],[data-ship-add],[data-ship-use-saved]");
      if (!t) return;
      if (t.hasAttribute("data-ship-delete")) { deleteSavedAddress(t); return; }
      if (t.hasAttribute("data-ship-use-saved")) { renderAddressStep(); return; }
      // "Edit" opens the form filled in with the saved address; "Add new address" opens it empty.
      var fields = $("[data-ship-fields]"), card = $(".ship__saved"), add = $("[data-ship-add]");
      if (!fields) return;
      var fresh = t.hasAttribute("data-ship-add");
      if (fresh) $$("input:not([type=checkbox]), select", fields).forEach(function (el) {
        if (el.name === "email" || el.name === "phone") return;
        el.value = ""; el.setAttribute("aria-invalid", "false");
      });
      fields.hidden = false;
      if (card) card.hidden = true;
      if (add) add.hidden = true;
      var keep = $("#ship-save"); if (keep) keep.checked = !fresh;
      var first = $("input", fields);
      if (first) { try { first.focus({ preventScroll: true }); } catch (err) { first.focus(); } first.scrollIntoView({ block: "center", behavior: "smooth" }); }
    });
    function addrError(input) {
      var val = input.value.trim(), n = input.name;
      if (input.required && !val) return "Please fill this in.";
      if (n === "email" && val && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) return "Please enter a valid email.";
      if (n === "phone" && val && !/^[6-9][0-9]{9}$/.test(val)) return "Please enter a 10-digit mobile number.";
      if (n === "pin" && val && !/^[1-9][0-9]{5}$/.test(val)) return "Please enter a 6-digit PIN code.";
      return "";
    }
    function readAddress(form) {
      var bad = null, addr = {};
      $$("input:not([type=checkbox]), select", form).forEach(function (el) {
        if (el.name === "phone") el.value = el.value.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
        if (el.name === "pin") el.value = el.value.replace(/\D/g, "");
        var msg = addrError(el), err = el.closest(".f").querySelector(".f__err");
        err.textContent = msg; el.setAttribute("aria-invalid", msg ? "true" : "false");
        if (msg && !bad) bad = el;
        addr[el.name] = el.value.trim();
      });
      if (bad) { bad.focus(); return null; }
      var st = STATES.filter(function (s) { return s[0] === addr.state; })[0];
      addr.stateName = st ? st[1] : "";
      return addr;
    }
    function sameAddress(a, b) { return a.line1 === b.line1 && a.line2 === b.line2 && a.city === b.city && a.pin === b.pin && a.state === b.state; }
    // Put addr first (the default) in the member's Wix addresses; fill in missing name/phone on the account too.
    function saveToAccount(addr) {
      var list = [addr].concat(acctMe.addresses.filter(function (a) { return !sameAddress(a, addr); }));
      var patch = { addresses: list };
      if (!acctMe.firstName) patch.firstName = addr.firstName;
      if (!acctMe.lastName) patch.lastName = addr.lastName;
      if (!acctMe.phone) patch.phone = addr.phone;
      return W.updateMe(acctMe.id, patch).then(function (me) { if (me) acctMe = me; }, function (e) {
        console.warn("[Sanjh Shringar] Couldn't save the address to your account:", e && e.message);
      });
    }
    // Wait for the Wix save, but never hold the customer up for long.
    function withTimeout(p, ms) { return Promise.race([p, new Promise(function (r) { setTimeout(r, ms); })]); }
    function submitAddress(form) {
      var addr = readAddress(form);
      if (!addr) return;
      var btn = $("[form=ship-form][type=submit]"), keep = $("#ship-save");
      btn.disabled = true; btn.textContent = "Opening secure checkout…";
      var saving = Promise.resolve();
      if (keep && keep.checked && acctMe && W.updateMe) {
        saving = withTimeout(saveToAccount(addr), 5000);
      } else if (keep && keep.checked) {
        save(ADDR_KEY, addr);
        var sig = JSON.stringify(addr), coll = (window.SS_WIX || {}).addressesCollection;
        if (load(ADDR_SYNCED, "") !== sig && W && W.saveAddress && coll) {
          // Updates this customer's own row when they already have one, so edits don't pile up new rows
          saving = withTimeout(W.saveAddress(coll, addr, load(ADDR_ROW, "")).then(function (id) {
            if (id) save(ADDR_ROW, id);
            save(ADDR_SYNCED, sig);
          }, function (e) {
            console.warn("[Sanjh Shringar] Couldn't save the address to Wix:", e && e.message);
          }), 4000);
        }
      }
      saving.then(function () { return Cart.checkout(addr, function (msg) { btn.textContent = msg; }); }).catch(function (err) {
        showToast((err && err.message) || "Checkout is unavailable. Please order on WhatsApp.");
        btn.disabled = false; btn.innerHTML = '<svg class="icon"><use href="#i-shield"/></svg> Continue to payment';
      });
    }
    document.addEventListener("submit", function (e) {
      if (e.target.id !== "ship-form") return;
      e.preventDefault(); submitAddress(e.target);
    });
    document.addEventListener("input", function (e) {
      var el = e.target;
      if (!el.closest || !el.closest("#ship-form") || el.getAttribute("aria-invalid") !== "true") return;
      if (!addrError(el)) { el.setAttribute("aria-invalid", "false"); el.closest(".f").querySelector(".f__err").textContent = ""; }
    });

    /* ======================================================================
       ACCOUNT — Wix member login, orders, addresses, wishlist, profile
       ====================================================================== */
    var acctMe = null;
    var meP = LIVE && W.isMember && W.isMember() ? W.getMe().catch(function (e) { console.warn("[Sanjh Shringar] Account unavailable:", e && e.message); return null; }) : Promise.resolve(null);
    function markAccount(me) {
      var panel = $("[data-acct-menu-panel]");
      if (panel) {
        var back = encodeURIComponent(location.pathname + location.search);
        var item = function (hash, icon, label) { return '<a class="acct-menu__item" href="/account#' + hash + '"><svg class="icon"><use href="#i-' + icon + '"/></svg>' + label + "</a>"; };
        panel.innerHTML = me
          ? '<p class="acct-menu__hi">Hello, ' + esc(me.firstName || me.name || (me.email || "").split("@")[0] || "there") + "</p>" +
            (me.email ? '<p class="acct-menu__sub">' + esc(me.email) + "</p>" : "") +
            '<nav class="acct-menu__list" aria-label="Account">' + item("overview", "user", "My account") + item("orders", "bag", "My orders") +
            item("addresses", "pin", "Addresses") + item("wishlist", "heart", "Wishlist") + "</nav>" +
            '<button type="button" class="acct-menu__item acct-menu__out" data-menu-logout><svg class="icon"><use href="#i-arrow"/></svg>Log out</button>'
          : '<a class="acct-menu__item" href="/account?back=' + back + '">Log in</a>' +
            '<a class="acct-menu__item" href="/account?signup=1&amp;back=' + back + '">Sign up</a>';
        panel.classList.toggle("acct-menu__panel--out", !me);
      }
      $$("[data-acct-link]").forEach(function (a) {
        a.classList.toggle("is-in", !!me);
        a.setAttribute("aria-label", me ? "My account" : "Login or sign up");
        var lab = $("[data-acct-label]", a); if (lab) lab.textContent = me ? "My account" : "Login / Sign up";
      });
    }
    /* The sign-up tick "Email me about new arrivals and offers". Signing up can leave this page (email code, Google,
       ?back=…), so a tick waits here until that person is logged in, then it is saved in Wix. Not ticked = nothing
       is sent. email "" = Google sign-up (the address isn't known yet). */
    var NEWS_KEY = "ss-news-pending";
    function holdNews(on, email) {
      try {
        if (on) localStorage.setItem(NEWS_KEY, JSON.stringify({ email: String(email || "").trim().toLowerCase(), at: Date.now() }));
        else localStorage.removeItem(NEWS_KEY);
      } catch (e) { /* private mode */ }
    }
    var newsSending = null;   // the save under way (sent once; the profile setting waits for it)
    function sendHeldNews(me) {
      var p = load(NEWS_KEY, null);
      if (!p || !me || !W.newsletter || newsSending) return;
      if (Date.now() - p.at > 3600000 || (p.email && p.email !== String(me.email || "").toLowerCase())) { holdNews(false); return; }
      newsSending = W.newsletter(true).then(function () { holdNews(false); }, function (e) {
        console.warn("[Sanjh Shringar] Couldn't save the email updates choice yet:", e && e.message);
      });
    }
    meP.then(function (me) { acctMe = me; markAccount(me); sendHeldNews(me); });
    // Clicking anything in the account menu closes it (it stays shut until the mouse leaves the icon)
    var acctMenu = $("[data-acct-menu]");
    if (acctMenu) {
      acctMenu.addEventListener("click", function (e) {
        if (!e.target.closest("[data-acct-menu-panel] a, [data-acct-menu-panel] button")) return;
        acctMenu.classList.add("is-closed");
        if (document.activeElement && acctMenu.contains(document.activeElement)) document.activeElement.blur();
      });
      acctMenu.addEventListener("mouseleave", function () { acctMenu.classList.remove("is-closed"); });
      acctMenu.addEventListener("focusin", function (e) { if (e.target.matches("[data-acct-link]")) acctMenu.classList.remove("is-closed"); });
    }
    document.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-menu-logout]");
      if (!b || !LIVE || !W.logout) return;
      b.disabled = true; b.lastChild.textContent = "Logging out…";
      W.logout(location.pathname.indexOf("/account") === 0 || location.pathname.indexOf("/secure-checkout") === 0 ? "/" : location.pathname + location.search);
    });
    if (CO_PAGE) initCheckoutPage();
    document.addEventListener("ss:auth-changed", function () { if (!(W && W.isMember && W.isMember())) { acctMe = null; markAccount(null); } });
    function goLogin(mode, back) {
      if (!LIVE || !W.login) { showToast("Accounts are unavailable right now."); return Promise.resolve(); }
      return W.login(back == null ? location.pathname + location.search + location.hash : back, mode).catch(function (e) {
        showToast((e && e.message) || "Login is unavailable right now.");
        throw e;
      });
    }
    // "Log in" links elsewhere open our own login card at /account?back=<page>, which returns there afterwards

    var acctRoot = $("[data-acct]");
    if (acctRoot) (function () {
      var loading = $("[data-acct-loading]"), out = $("[data-acct-out]"), inn = $("[data-acct-in]"), panel = $("[data-acct-panel]");
      var errBox = $("[data-acct-error]"), ordersP = null;
      function view(which) { loading.hidden = which !== "loading"; out.hidden = which !== "out"; inn.hidden = which !== "in"; }
      function gateError(msg) { errBox.textContent = msg; errBox.hidden = !msg; }
      if (W && W.loadGoogle) W.loadGoogle().catch(function () { /* the button falls back to Wix's Google sign-in */ });
      $$("[data-acct-login]", out).forEach(function (b) {
        b.addEventListener("click", function () {
          var label = b.innerHTML, mode = b.getAttribute("data-acct-login"), back = new URLSearchParams(location.search).get("back") || "";
          var restore = function () { b.disabled = false; b.innerHTML = label; };
          b.disabled = true; if (!b.classList.contains("acct-social__btn")) b.textContent = "Opening secure login…";
          gateError("");
          var newsBox = $("[data-acct-news]", b.closest("[data-acct-view]"));   // only on the sign-up screens
          holdNews(!!(newsBox && newsBox.checked), "");
          if (mode === "google" && W && W.loginWithGoogle) {
            W.loginWithGoogle(back).then(function (res) {
              if (res && res.back) { location.replace(res.back); return; }
              restore();
              return finishDirectAuth(res);
            }).catch(function (e) { restore(); holdNews(false); if (e && !e.cancelled && e.message) gateError(e.message); });
            return;
          }
          goLogin(mode, back).catch(restore);
        });
      });
      // Both sign-up screens show the same tick
      $$("[data-acct-news]", out).forEach(function (box, i, all) {
        box.addEventListener("change", function () { all.forEach(function (o) { o.checked = box.checked; }); });
      });
      var verifyToken = "", lastEmail = "";
      // Code box: digits only, and it sends itself once all 6 are in (typed or pasted)
      var codeIn = $(".acct-verify__code", out), otp = $("[data-otp]", out);
      function paintOtp() {
        if (!codeIn || !otp) return;
        var d = codeIn.value;
        $$(".otp__slot", otp).forEach(function (s, i) {
          s.textContent = d[i] || "";
          s.classList.toggle("is-filled", !!d[i]);
          s.classList.toggle("is-active", i === Math.min(d.length, 5));
        });
      }
      if (codeIn) {
        codeIn.addEventListener("input", function () {
          var d = codeIn.value.replace(/\D/g, "").slice(0, 6);
          if (codeIn.value !== d) codeIn.value = d;
          paintOtp();
          var vf = codeIn.form, vb = vf && $("button[type=submit]", vf);
          if (d.length === 6 && vb && !vb.disabled) vf.requestSubmit ? vf.requestSubmit() : vb.click();
        });
        codeIn.addEventListener("focus", function () { otp.classList.add("is-focus"); paintOtp(); });
        codeIn.addEventListener("blur", function () { otp.classList.remove("is-focus"); });
      }
      var capBox = null;
      function showAuthView(name) {
        gateError("");
        $$("[data-acct-view]", out).forEach(function (v) { v.hidden = v.getAttribute("data-acct-view") !== name; });
        // The "I'm not a robot" box is drawn only when the email sign-up form opens
        var capEl = name === "signup-email" && $("[data-acct-captcha]", out);
        if (capEl && !capBox && W && W.captchaBox) {
          capBox = W.captchaBox(capEl);
          capBox.ready.catch(function (e) { capBox = null; gateError(e.message); });
        }
      }
      $$("[data-acct-switch]", out).forEach(function (b) {
        b.addEventListener("click", function () { showAuthView(b.getAttribute("data-acct-switch")); });
      });
      if (new URLSearchParams(location.search).has("signup")) showAuthView("signup");
      function finishDirectAuth(res) {
        if (res && res.handled) return;
        if (res && res.verify) {
          verifyToken = res.stateToken; showAuthView("verify");
          var vEmail = $("[data-acct-verify-email]", out), vCode = $(".acct-verify__code", out);
          if (vEmail && lastEmail) vEmail.textContent = lastEmail;
          if (vCode) { vCode.value = ""; paintOtp(); vCode.focus(); }
          return;
        }
        return W.getMe().then(function (me) {
          acctMe = me; markAccount(me);
          if (!me) { gateError("Signed in, but couldn't load your profile. Please refresh."); return; }
          var back = new URLSearchParams(location.search).get("back") || "";
          if (/^\/(?!\/)/.test(back) && back.indexOf("/account") !== 0) { location.replace(back); return; }
          sendHeldNews(me);
          view("in");
          route();
        });
      }
      function bindAuthForm(sel, handler) {
        var f = $(sel, out);
        if (!f) return;
        f.addEventListener("submit", function (e) {
          e.preventDefault(); gateError("");
          var em = f.querySelector("input[name=email]"); if (em && em.value) lastEmail = em.value.trim();
          var btn = $("button[type=submit]", f), orig = btn.textContent;
          btn.disabled = true; btn.textContent = "Please wait…";
          handler(new FormData(f)).then(finishDirectAuth).catch(function (err) {
            gateError((err && err.message) || "Something went wrong. Please try again.");
          }).then(function () { btn.disabled = false; btn.textContent = orig; });
        });
      }
      bindAuthForm("[data-acct-email-login]", function (d) { return W.loginWithEmail(d.get("email"), d.get("password")); });
      bindAuthForm("[data-acct-signup]", function (d) { holdNews(!!d.get("newsletter"), d.get("email")); return W.registerWithEmail({ firstName: d.get("firstName"), lastName: d.get("lastName"), email: d.get("email"), password: d.get("password"), captcha: capBox }); });
      bindAuthForm("[data-acct-forgot]", function (d) {
        var email = String(d.get("email") || "").trim();
        return W.sendPasswordReset(email).then(function () {
          $("[data-acct-forgot-email]", out).textContent = email;
          showAuthView("forgot-sent");
          return { handled: true };
        }, function (e) {
          throw new Error(e && e.code === "-19999" ? "We couldn't find an account with that email." : "We couldn't send the reset email. Please try again.");
        });
      });
      bindAuthForm("[data-acct-verify]", function (d) { return W.verifyEmailCode(verifyToken, d.get("code")); });
      if (!LIVE || !W.finishLogin) { $("[data-acct-loading-text]").textContent = "Accounts are unavailable right now. Please try again later."; return; }

      W.finishLogin(params).then(function (res) {
        if (!res) return meP;
        history.replaceState(null, "", "/account" + location.hash);
        if (res.back && res.back.indexOf("/account") !== 0) { location.replace(res.back); return new Promise(function () {}); }
        return W.getMe();
      }).then(function (me) {
        acctMe = me; markAccount(me);
        if (!me) {
          if (W.isMember()) gateError("We couldn't load your account. Please log in again.");
          view("out"); return;
        }
        sendHeldNews(me);
        view("in"); renderMe(); route();
      }).catch(function (e) {
        holdNews(false);
        gateError((e && e.message) || "Login didn't complete. Please try again.");
        history.replaceState(null, "", "/account");
        view("out");
      });

      $("[data-acct-logout]").addEventListener("click", function (e) {
        var b = e.currentTarget; b.disabled = true; b.lastChild.textContent = "Logging out…";
        W.logout("/");
      });
      window.addEventListener("hashchange", function () { if (acctMe) route(); });

      function renderMe() {
        var nm = acctMe.name || acctMe.email.split("@")[0];
        $("[data-acct-name]").textContent = nm || "Your account";
        $("[data-acct-email]").textContent = acctMe.email;
        var av = $("[data-acct-avatar]");
        av.innerHTML = acctMe.photo ? '<img src="' + esc(acctMe.photo) + '" alt="">' : esc((nm || "S").charAt(0).toUpperCase());
      }
      function route() {
        var tab = (location.hash || "#overview").slice(1);
        if (!TABS[tab]) tab = "overview";
        $$("[data-acct-tab]").forEach(function (a) { a.setAttribute("aria-current", a.getAttribute("data-acct-tab") === tab ? "page" : "false"); });
        TABS[tab]();
        document.title = (tab === "overview" ? "My Account" : tab.charAt(0).toUpperCase() + tab.slice(1)) + " | Sanjh Shringar";
      }
      function focusPanel() { if (window.innerWidth < 900) panel.scrollIntoView({ block: "start", behavior: "smooth" }); }
      function head(title, sub) { return '<header class="acct-head"><h1 class="h2">' + title + "</h1>" + (sub ? "<p>" + sub + "</p>" : "") + "</header>"; }
      function empty(icon, title, text, cta) {
        return '<div class="acct-empty"><svg class="icon icon--lg"><use href="#i-' + icon + '"/></svg><p class="h3">' + title + "</p><p>" + text + "</p>" + (cta || "") + "</div>";
      }
      function loadOrders() {
        if (!ordersP) ordersP = W.myOrders().catch(function (e) { ordersP = null; throw e; });
        return ordersP;
      }

      var TABS = {
        overview: function () {
          var first = acctMe.firstName || acctMe.name.split(" ")[0] || "";
          var def = acctMe.addresses[0];
          panel.innerHTML = head("Hello" + (first ? ", " + esc(first) : ""), "Everything about your orders and details, in one place.") +
            '<div class="acct-tiles">' +
              tile("orders", "bag", "Orders", "Track, view bills and reorder", "data-tile-orders") +
              tile("addresses", "pin", "Addresses", def ? esc(addrLines(def)[0] || "") : "Save addresses for faster checkout") +
              tile("wishlist", "heart", "Wishlist", wish.length ? wish.length + " saved look" + (wish.length > 1 ? "s" : "") : "Save the looks you love") +
              tile("profile", "user", "Profile details", "Name, phone and login email") +
            "</div>" +
            '<div class="acct-help"><div><strong>Need help with an order?</strong><span>Our stylists reply on WhatsApp, usually within the hour.</span></div>' +
              '<a class="btn btn--wa" href="' + WA + '"><svg class="icon"><use href="#i-chat"/></svg> Chat with us</a></div>';
          loadOrders().then(function (list) {
            var t = $("[data-tile-orders]", panel);
            if (t) t.textContent = list.length ? list.length + " order" + (list.length > 1 ? "s" : "") + " · latest " + fmtShort(list[0].date) : "No orders yet";
          }, function () {});
        },
        orders: function () {
          panel.innerHTML = head("Orders", "All the orders placed from your account.") + '<div class="acct-list" aria-busy="true"><div class="bill__skel"><span></span><span></span><span></span></div></div>';
          focusPanel();
          loadOrders().then(function (list) {
            var box = $(".acct-list", panel); if (!box) return;
            box.removeAttribute("aria-busy");
            box.innerHTML = list.length ? list.map(orderCard).join("")
              : empty("bag", "No orders yet", "When you place an order while logged in, it shows up here.", '<a class="btn btn--primary" href="/shop">Start shopping</a>');
          }, function () {
            var box = $(".acct-list", panel); if (!box) return;
            var last = load("ss-last-order", "");
            box.innerHTML = empty("bag", "We couldn't load your orders", "Please refresh in a moment." + (last ? " Your most recent bill is still available." : ""),
              (last ? '<a class="btn btn--outline" href="/order?orderId=' + encodeURIComponent(last) + '">View last bill</a>' : "") +
              '<button type="button" class="btn btn--primary" data-acct-retry>Try again</button>');
          });
        },
        addresses: function () { renderAddresses(); focusPanel(); },
        wishlist: function () {
          var items = wish.map(byHandle).filter(Boolean);
          panel.innerHTML = head("Wishlist", items.length ? items.length + " saved look" + (items.length > 1 ? "s" : "") : "") +
            (items.length ? '<div class="grid-products grid-products--3 acct-wish">' + items.map(card).join("") + "</div>"
              : empty("heart", "Your wishlist is empty", "Tap the heart on any look to save it here.", '<a class="btn btn--primary" href="/shop">Explore the collection</a>'));
          focusPanel();
        },
        profile: function () {
          var F = [
            { k: "email", label: "Login email", type: "email", auto: "email", full: true, readonly: true, hintText: "This is the email you log in with." },
            { k: "firstName", label: "First name", auto: "given-name" },
            { k: "lastName", label: "Last name", auto: "family-name" },
            { k: "phone", label: "Mobile number", type: "tel", auto: "tel-national", full: true, prefix: "+91" }
          ];
          panel.innerHTML = head("Profile details", "Used to fill in your checkout and to contact you about orders.") +
            '<form class="form acct-form" data-acct-profile novalidate><div class="form__grid">' + F.map(function (f) { return fieldHTML(f, acctMe, "pf-"); }).join("") + "</div>" +
            '<div class="acct-form__actions"><button class="btn btn--primary" type="submit">Save changes</button></div></form>' +
            '<section class="acct-prefs"><h2 class="h3">Email updates</h2>' +
            '<label class="check"><input type="checkbox" data-news-setting disabled> Email me about new arrivals and offers</label>' +
            '<p data-news-note role="status">Checking your setting…</p></section>';
          loadNewsSetting();
          focusPanel();
        }
      };
      var NEWS_NOTE = "Order updates are always sent, whatever you choose here.";
      function loadNewsSetting() {
        var box = $("[data-news-setting]", panel), note = $("[data-news-note]", panel);
        Promise.resolve(newsSending).then(function () { return W.newsletter(); }).then(function (on) { box.checked = on; box.disabled = false; note.textContent = NEWS_NOTE; }, function (e) {
          console.warn("[Sanjh Shringar] Email setting unavailable:", e && e.message);
          note.textContent = "We couldn't load this setting. Please try again later.";
        });
        box.addEventListener("change", function () {   // saves straight away
          var on = box.checked;
          box.disabled = true;
          holdNews(false);
          W.newsletter(on).then(function (now) {
            box.checked = now;
            showToast(now ? "You'll get our email updates" : "You won't get our email updates any more");
          }, function () {
            box.checked = !on; showToast("Couldn't save. Please try again.");
          }).then(function () { box.disabled = false; });
        });
      }
      function tile(tab, icon, title, sub, attr) {
        return '<a class="acct-tile" href="#' + tab + '"><svg class="icon"><use href="#i-' + icon + '"/></svg><strong>' + title + "</strong><span" + (attr ? " " + attr : "") + ">" + sub + "</span></a>";
      }
      function fmtShort(d) { var t = d ? new Date(d) : null; return t && !isNaN(t) ? t.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : ""; }
      function orderStatus(o) {
        if (o.status === "CANCELED" || o.paymentStatus === "DECLINED") return ["Cancelled", "is-bad"];
        if (/REFUNDED/.test(o.paymentStatus)) return ["Refunded", "is-bad"];
        if (o.fulfillment === "FULFILLED") return ["Shipped", "is-ok"];
        if (o.paid) return ["Confirmed", "is-ok"];
        return ["Payment pending", "is-warn"];
      }
      function orderCard(o) {
        var st = orderStatus(o), shown = o.items.slice(0, 3);
        return '<article class="acct-order"><header><div><strong>Order' + (o.number ? " #" + esc(o.number) : "") + "</strong><span>Placed " + fmtShort(o.date) + "</span></div>" +
          '<span class="acct-badge ' + st[1] + '">' + st[0] + "</span></header>" +
          '<ul class="acct-order__items">' + shown.map(function (i) {
            return "<li>" + (i.image ? '<img src="' + esc(i.image) + '" alt="" loading="lazy">' : '<span class="acct-order__ph"></span>') +
              "<div><strong>" + esc(i.name) + "</strong><span>" + esc(i.desc.join(" · ")) + (i.qty > 1 ? " · Qty " + i.qty : "") + "</span></div></li>";
          }).join("") + (o.items.length > shown.length ? '<li class="acct-order__more">+ ' + (o.items.length - shown.length) + " more</li>" : "") + "</ul>" +
          "<footer><span>Total <strong>" + inr(o.total) + "</strong></span>" +
          '<a class="link-arrow" href="/order?orderId=' + encodeURIComponent(o.id) + '">View bill <svg class="icon"><use href="#i-arrow"/></svg></a></footer></article>';
      }

      /* Addresses: the first one is the default (it fills in the checkout). */
      var editing = null; // index being edited, "new", or null
      function renderAddresses() {
        var list = acctMe.addresses;
        var form = function (v) {
          return '<form class="form acct-form acct-addr-form" data-acct-addr novalidate><h2 class="h3">' + (editing === "new" ? "Add a new address" : "Edit address") + "</h2>" +
            '<div class="form__grid">' + addrFields(["line1", "line2", "city", "pin", "state"]).map(function (f) { return fieldHTML(f, v, "ad-"); }).join("") + "</div>" +
            (editing === "new" || editing > 0 ? '<label class="check"><input type="checkbox" name="makeDefault"' + (!list.length ? " checked disabled" : "") + "> Make this my default address</label>" : "") +
            '<div class="acct-form__actions"><button class="btn btn--primary" type="submit">Save address</button><button class="btn btn--outline" type="button" data-addr-cancel>Cancel</button></div></form>';
        };
        panel.innerHTML = head("Addresses", "Your default address is filled in for you at checkout.") +
          (editing === "new" ? form({}) : "") +
          (list.length ? '<div class="acct-addrs">' + list.map(function (a, i) {
            if (editing === i) return form(a);
            return '<article class="acct-addr">' + (i === 0 ? '<span class="acct-badge is-ok">Default</span>' : "") +
              "<strong>" + esc(acctMe.name || "") + "</strong><address>" + addrLines(a).map(esc).join("<br>") + (acctMe.phone ? "<br>Mobile: +91 " + esc(acctMe.phone) : "") + "</address>" +
              '<div class="acct-addr__actions"><button type="button" class="ship__link" data-addr-edit="' + i + '">Edit</button>' +
              '<button type="button" class="ship__link ship__link--danger" data-addr-remove="' + i + '">Remove</button>' +
              (i > 0 ? '<button type="button" class="ship__link" data-addr-default="' + i + '">Make default</button>' : "") + "</div></article>";
          }).join("") + "</div>"
            : (editing === "new" ? "" : empty("pin", "No saved addresses", "Save an address and it's filled in for you at checkout.", ""))) +
          (editing === "new" ? "" : '<button type="button" class="btn btn--outline acct-add" data-addr-new><svg class="icon"><use href="#i-plus"/></svg> Add a new address</button>');
        var f = $("[data-acct-addr] input", panel); if (f) f.focus();
      }
      function saveAddresses(list, msg) {
        panel.classList.add("is-busy");
        return W.updateMe(acctMe.id, { addresses: list }).then(function (me) {
          if (me) acctMe = me; editing = null; renderAddresses(); showToast(msg);
        }, function (e) {
          showToast((e && e.message) || "Couldn't save. Please try again.");
        }).finally(function () { panel.classList.remove("is-busy"); });
      }

      panel.addEventListener("click", function (e) {
        var t = e.target.closest("[data-addr-new],[data-addr-edit],[data-addr-remove],[data-addr-default],[data-addr-cancel],[data-acct-retry]");
        if (!t || panel.classList.contains("is-busy")) return;
        var list = acctMe.addresses.slice();
        if (t.hasAttribute("data-acct-retry")) { route(); return; }
        if (t.hasAttribute("data-addr-new")) { editing = "new"; renderAddresses(); return; }
        if (t.hasAttribute("data-addr-cancel")) { editing = null; renderAddresses(); return; }
        if (t.hasAttribute("data-addr-edit")) { editing = +t.getAttribute("data-addr-edit"); renderAddresses(); return; }
        if (t.hasAttribute("data-addr-default")) {
          var i = +t.getAttribute("data-addr-default"), a = list.splice(i, 1)[0];
          saveAddresses([a].concat(list), "Default address updated"); return;
        }
        if (t.hasAttribute("data-addr-remove")) {
          if (!t.hasAttribute("data-armed")) {
            t.setAttribute("data-armed", ""); t.textContent = "Tap again to remove";
            setTimeout(function () { if (t.isConnected) { t.removeAttribute("data-armed"); t.textContent = "Remove"; } }, 4000);
            return;
          }
          list.splice(+t.getAttribute("data-addr-remove"), 1);
          saveAddresses(list, "Address removed");
        }
      });
      panel.addEventListener("submit", function (e) {
        e.preventDefault();
        if (panel.classList.contains("is-busy")) return;
        var form = e.target;
        var v = readAddress(form);
        if (!v) return;
        if (form.hasAttribute("data-acct-profile")) {
          var btn = $("button[type=submit]", form); btn.disabled = true; btn.textContent = "Saving…";
          W.updateMe(acctMe.id, { firstName: v.firstName, lastName: v.lastName, phone: v.phone }).then(function (me) {
            if (me) acctMe = me; renderMe(); showToast("Your profile has been saved");
          }, function (err) { showToast((err && err.message) || "Couldn't save. Please try again."); })
            .finally(function () { btn.disabled = false; btn.textContent = "Save changes"; });
          return;
        }
        var list = acctMe.addresses.slice(), def = $("[name=makeDefault]", form);
        if (editing === "new") {
          if (def && def.checked) list.unshift(v); else list.push(v);
        } else {
          list.splice(editing, 1);
          if (def && def.checked) list.unshift(v); else list.splice(editing, 0, v);
        }
        saveAddresses(list, "Address saved");
      });
      panel.addEventListener("input", function (e) {
        var el = e.target;
        if (el.getAttribute("aria-invalid") !== "true") return;
        if (!addrError(el)) { el.setAttribute("aria-invalid", "false"); el.closest(".f").querySelector(".f__err").textContent = ""; }
      });
    })();

    function addToBag(p, sel, qty) {
      if (busy) return Promise.resolve();
      setBusy(true);
      return Cart.add(p, sel, qty || 1).then(function (c) {
        renderCart(c);
        var n = qty || 1;
        track("add_to_cart", { currency: "INR", value: (Number(p.price) || 0) * n, items: [gaItem(p, { item_variant: sel.label, quantity: n })] });
        showToast(p.name + (sel.label ? " (" + sel.label + ")" : "") + " added to your bag");
      }).catch(function (e) {
        showToast(e && e.message && e.message !== "demo" ? e.message : "Couldn't add to bag. Please try again.");
        throw e;
      }).finally(function () { setBusy(false); });
    }

    function quickAdd(h) {
      var p = byHandle(h); if (!p) return;
      // Shop-list rows from Wix carry no options or variants, and Wix refuses an add without a
      // variant, so load the full product first (once) and decide from that.
      if (LIVE && !(p.variants || []).length && !p.fullLoaded) {
        if (busy) return;
        setBusy(true);
        W.loadProduct(p.h).then(function (full) {
          setBusy(false);
          if (!full) { location.href = "/product?p=" + encodeURIComponent(p.h); return; }
          p.options = full.options; p.variants = full.variants; p.sizes = full.sizes; p.soldOut = full.soldOut; p.fullLoaded = true;
          quickAdd(h);
        }, function () { setBusy(false); location.href = "/product?p=" + encodeURIComponent(p.h); });
        return;
      }
      if (LIVE && hasChoices(p)) { location.href = "/product?p=" + encodeURIComponent(p.h); return; }
      var size = (p.sizes || []).filter(function (s) { return (p.soldOut || []).indexOf(s) < 0; })[0] || "One size";
      var inStockV = LIVE && (p.variants || []).filter(function (v) { return v.inStock; })[0];
      var variantId = inStockV ? inStockV.id : undefined;
      addToBag(p, { label: size, variantId: variantId }).then(function () { openLayer(cartEl); }, function () {});
    }

    document.addEventListener("click", function (e) {
      var t = e.target.closest("[data-cq],[data-cr],[data-checkout],[data-wish],[data-quick],[data-ship-back]");
      if (!t) return;
      if (t.hasAttribute("data-ship-back")) { renderCart(); return; }
      if (t.hasAttribute("data-wish")) { e.preventDefault(); toggleWish(t.getAttribute("data-wish")); return; }
      if (t.hasAttribute("data-quick")) { e.preventDefault(); quickAdd(t.getAttribute("data-quick")); return; }
      if (busy) return;
      if (t.hasAttribute("data-checkout")) { location.href = W.isMember && W.isMember() ? "/secure-checkout" : loginHref("/secure-checkout"); return; }
      setBusy(true);
      var op = t.hasAttribute("data-cr") ? Cart.remove(t.getAttribute("data-cr")) : Cart.qty(t.getAttribute("data-cq"), +t.getAttribute("data-q"));
      op.then(renderCart).catch(function () { showToast("Couldn't update your bag. Please try again."); })
        .finally(function () { setBusy(false); });
    });

    /* ---------- Search ---------- */
    var sInput = $("#search-input"), sResults = $("[data-search-results]");
    function runSearch(q) {
      var items = hsItems(q);
      if (!items.length) { sResults.innerHTML = ""; return; }
      sResults.innerHTML = '<ul class="hsearch__list hsearch__list--panel" role="listbox" aria-label="Search suggestions">' + suggestionsHTML(items.map(function (it) { return { group: it.group, all: it.all, label: it.label, meta: it.meta, href: it.href }; }), "s-opt-") + "</ul>";
    }
    if (sInput) sInput.addEventListener("keydown", function (e) {
      if (e.key !== "Enter") return;
      e.preventDefault();
      var items = hsItems(sInput.value), pick = items.filter(function (it) { return it.all || it.group === "Price"; })[0] || items[0];
      if (pick) location.href = pick.href;
    });
    if (sInput) {
      sInput.addEventListener("input", function () { runSearch(sInput.value); });
      runSearch("");
      sInput.addEventListener("input", function () { var h = $("[data-hsearch]"); if (h) h.value = sInput.value; });
    }

    /* ---------- Header search bar (desktop / tablet landscape): suggestions as you type ----------
       Groups: Categories, Price, Products, then "See all results". Arrow keys move, Enter opens, Esc closes. */
    var hs = $("[data-hsearch]"), hsForm = $("[data-hsearch-form]"), hsBox = $("[data-hsearch-list]");
    function searchText(p) { return (p.name + " " + (p.occasion || "") + " " + (p.cols || []).join(" ") + " " + (p.catNames || []).join(" ") + " " + (p.desc || "")).toLowerCase(); }
    function matchesQuery(p, q) { return q.split(/\s+/).every(function (w) { return !w || searchText(p).indexOf(w) > -1; }); }
    // "under 5000", "below 5k", "5000", "₹2,500", "3000-8000", "above 10k"
    function priceFromQuery(q) {
      var t = q.replace(/[₹,]|rs\.?|inr/gi, " ").toLowerCase();
      var num = function (x) { var m = /^(\d+(?:\.\d+)?)\s*(k)?$/.exec(x.trim()); return m ? Math.round(+m[1] * (m[2] ? 1000 : 1)) : NaN; };
      var m = /(\d+(?:\.\d+)?\s*k?)\s*(?:-|to)\s*(\d+(?:\.\d+)?\s*k?)/.exec(t);
      if (m) { var lo = num(m[1]), hi = num(m[2]); if (hi > lo) return { min: lo, max: hi, rest: t.replace(m[0], " ").trim() }; }
      m = /(above|over|more than|from|\bmin)\s*(\d+(?:\.\d+)?\s*k?)/.exec(t);
      if (m) return { min: num(m[2]), max: 999999, rest: t.replace(m[0], " ").trim() };
      m = /(?:(under|below|less than|upto|up to|within|max)\s*)?(\d+(?:\.\d+)?\s*k?)\b/.exec(t);
      if (m && num(m[2]) >= 100) return { min: 0, max: num(m[2]), rest: t.replace(m[0], " ").trim() };
      return null;
    }
    function priceLabel(r) { return r.min === 0 ? "Under " + inr(r.max) : r.max >= 999999 ? inr(r.min) + " & above" : inr(r.min) + " – " + inr(r.max); }
    function allCategories() {
      return menuCollections(dynCols);
    }
    function hsItems(raw) {
      var q = raw.trim().toLowerCase(), out = [];
      if (!q) return out;
      var pr = priceFromQuery(q), words = pr ? pr.rest : q;
      allCategories().filter(function (c) { return words && (c.label.toLowerCase().indexOf(words) > -1 || c.key.replace(/-/g, " ").indexOf(words) > -1); }).slice(0, 4)
        .forEach(function (c) {
          var n = P.filter(function (p) { return (p.cols || []).indexOf(c.key) > -1; }).length;
          out.push({ group: "Categories", label: c.label, meta: n ? n + (n > 1 ? " pieces" : " piece") : "", href: "/shop?c=" + encodeURIComponent(c.key) });
        });
      if (pr) {
        var inRange = P.filter(function (p) { return p.price >= pr.min && p.price <= pr.max && (!words || matchesQuery(p, words)); });
        out.push({ group: "Price", label: (words ? '"' + words + '" ' : "") + priceLabel(pr), meta: inRange.length + (inRange.length === 1 ? " piece" : " pieces"),
          href: "/shop?price=" + pr.min + "-" + pr.max + (words ? "&q=" + encodeURIComponent(words) : "") });
      } else if (/^(price|cheap|budget|afford)/.test(q)) {
        [{ min: 0, max: 3000 }, { min: 3000, max: 10000 }, { min: 10000, max: 999999 }].forEach(function (r) {
          out.push({ group: "Price", label: priceLabel(r), meta: "", href: "/shop?price=" + r.min + "-" + r.max });
        });
      }
      var hits = P.filter(function (p) { return (!words || matchesQuery(p, words)) && (!pr || (p.price >= pr.min && p.price <= pr.max)); });
      hits.slice(0, 6).forEach(function (p) {
        out.push({ group: "Products", label: p.name, meta: inr(p.price), img: p.images && p.images[0], href: "/product?p=" + encodeURIComponent(p.h) });
      });
      out.push({ group: "", all: true, label: hits.length ? (hits.length === 1 ? 'See 1 result for "' : 'See all ' + hits.length + ' results for "') + raw.trim() + '"' : 'No matches for "' + raw.trim() + '" · see all pieces',
        href: hits.length ? "/shop?q=" + encodeURIComponent(words || q) + (pr ? "&price=" + pr.min + "-" + pr.max : "") : "/shop" });
      return out;
    }
    function suggestionsHTML(list, idp) {
      var last = null;
      return list.map(function (it, i) {
        var head = it.group && it.group !== last ? '<li class="hsearch__group" role="presentation">' + it.group + "</li>" : "";
        last = it.group;
        return head + '<li role="option" id="' + idp + i + '" class="hsearch__item' + (it.all ? " hsearch__item--all" : "") + '" aria-selected="false"><a href="' + esc(it.href) + '"' + (idp === "hs-opt-" ? ' tabindex="-1"' : "") + ">" +
          (it.img ? '<img src="' + esc(it.img) + '" alt="" loading="lazy">' : "") +
          '<span class="hsearch__label">' + esc(it.label) + "</span>" + (it.meta ? '<span class="hsearch__meta">' + esc(it.meta) + "</span>" : "") + "</a></li>";
      }).join("");
    }
    if (hs && hsBox) {
      var hsList = [], hsAt = -1;
      var hsClose = function () { hsBox.hidden = true; hs.setAttribute("aria-expanded", "false"); hs.removeAttribute("aria-activedescendant"); hsAt = -1; };
      var hsRender = function () {
        hsList = hsItems(hs.value); hsAt = -1;
        if (!hsList.length) { hsClose(); return; }
        hsBox.innerHTML = suggestionsHTML(hsList, "hs-opt-");
        hsBox.hidden = false; hs.setAttribute("aria-expanded", "true");
      };
      var hsMove = function (d) {
        if (hsBox.hidden || !hsList.length) return;
        var n = hsList.length + 1;                      // -1 (back in the box) .. last item
        hsAt = ((hsAt + 1 + d) % n + n) % n - 1;
        $$(".hsearch__item", hsBox).forEach(function (li, i) { li.setAttribute("aria-selected", String(i === hsAt)); });
        if (hsAt > -1) { hs.setAttribute("aria-activedescendant", "hs-opt-" + hsAt); var el = $("#hs-opt-" + hsAt); if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest" }); }
      };
      hs.addEventListener("input", hsRender);
      hs.addEventListener("focus", function () { if (hs.value.trim()) hsRender(); });
      hs.addEventListener("keydown", function (e) {
        if (e.key === "ArrowDown") { e.preventDefault(); if (hsBox.hidden) hsRender(); else hsMove(1); }
        else if (e.key === "ArrowUp") { e.preventDefault(); hsMove(-1); }
        else if (e.key === "Escape") { hsClose(); }
      });
      hsForm.addEventListener("submit", function (e) {
        e.preventDefault();
        var q = hs.value.trim(); if (!q) return;
        var pick = hsAt > -1 ? hsList[hsAt] : null;
        if (!pick) { var items = hsItems(q); pick = items.filter(function (it) { return it.all || it.group === "Price"; })[0] || items[0]; }
        if (pick) location.href = pick.href;
      });
      document.addEventListener("click", function (e) { if (!hsForm.contains(e.target)) hsClose(); });
      hsForm.addEventListener("focusout", function (e) { if (!hsForm.contains(e.relatedTarget)) setTimeout(function () { if (!hsForm.contains(document.activeElement)) hsClose(); }, 120); });
      if (params.get("q") && /^\/shop/.test(location.pathname)) hs.value = params.get("q");
    }

    /* ---------- Shop page ---------- */
    var shopGrid = $("[data-shop-grid]");
    var col = params.get("c") || "all";
    var shopQ = (params.get("q") || "").trim().toLowerCase();
    var urlPrice = /^\d+-\d+$/.test(params.get("price") || "") ? params.get("price") : "";
    var state = { sizes: [], price: urlPrice || "all", sale: false, sort: "featured" };
    // "Featured" = the order the products are arranged in, in this category in the Wix dashboard
    var featuredIds = null;
    function renderShop() {
      if (!shopGrid) return;
      var list = col === "wishlist" ? P.filter(function (p) { return wish.indexOf(p.h) > -1; })
        : P.filter(function (p) { return inCol(p, col); });
      if (shopQ) list = list.filter(function (p) { return matchesQuery(p, shopQ); });
      if (state.sizes.length) list = list.filter(function (p) { return state.sizes.some(function (s) { return (p.sizes || []).indexOf(s) > -1 && (p.soldOut || []).indexOf(s) < 0; }); });
      if (state.price !== "all") { var r = state.price.split("-"); list = list.filter(function (p) { return p.price >= +r[0] && (r[0] === "0" || +r[1] >= 999999 ? p.price <= +r[1] : p.price < +r[1]); }); }
      if (state.sale) list = list.filter(function (p) { return p.was; });
      var s = state.sort;
      list = list.slice().sort(function (a, b) {
        if (s === "price-asc") return a.price - b.price;
        if (s === "price-desc") return b.price - a.price;
        if (s === "discount") return ((b.was || b.price) - b.price) - ((a.was || a.price) - a.price);
        if (s === "name") return a.name.localeCompare(b.name);
        return 0;
      });
      if (s === "featured" && featuredIds && W && W.inOrder) list = W.inOrder(list, featuredIds);
      shopGrid.innerHTML = list.map(card).join("");
      $("[data-shop-count]").textContent = list.length + (list.length === 1 ? " piece" : " pieces") + (shopQ ? ' for "' + params.get("q").trim() + '"' : "");
      $("[data-shop-empty]").hidden = list.length > 0;
      if (col === "wishlist" && !list.length) {
        $("[data-empty-title]").textContent = "Your wishlist is waiting";
        $("[data-empty-text]").textContent = "Tap the heart on any outfit to save it here.";
      }
      updateWishUI();
    }
    if (shopGrid) {
      var allSizes = [];
      P.forEach(function (p) { (p.sizes || []).forEach(function (s) { if (!/custom/i.test(s) && allSizes.indexOf(s) < 0) allSizes.push(s); }); });
      var order = ["XS", "S", "M", "L", "XL", "XXL"];
      allSizes.sort(function (a, b) { return order.indexOf(a.toUpperCase()) - order.indexOf(b.toUpperCase()); });
      $("[data-filter-sizes]").innerHTML = allSizes.map(function (s) {
        return '<label class="chip"><input type="checkbox" name="fsize" value="' + esc(s) + '"><span>' + esc(s) + "</span></label>";
      }).join("");
      $$("input[name=fsize]").forEach(function (i) { i.addEventListener("change", function () { state.sizes = $$("input[name=fsize]:checked").map(function (x) { return x.value; }); renderShop(); }); });
      if (urlPrice && !$("input[name=price][value='" + urlPrice + "']")) {
        var pg = $("input[name=price]").closest("label").parentNode, rr = urlPrice.split("-").map(Number);
        var lab = document.createElement("label"); lab.className = "check";
        lab.innerHTML = '<input type="radio" name="price" value="' + urlPrice + '"> <span>' + esc(priceLabel({ min: rr[0], max: rr[1] })) + "</span>";
        pg.appendChild(lab);
      }
      if (urlPrice) { var pick0 = $("input[name=price][value='" + urlPrice + "']"); if (pick0) pick0.checked = true; }
      if (shopQ) setShopMeta({ title: 'Search: "' + params.get("q").trim() + '"' });
      $$("input[name=price]").forEach(function (i) { i.addEventListener("change", function () { state.price = i.value; renderShop(); }); });
      $("input[name=sale]").addEventListener("change", function (e) { state.sale = e.target.checked; renderShop(); });
      $("[data-shop-sort]").addEventListener("change", function (e) { state.sort = e.target.value; renderShop(); });
      $("[data-clear-filters]").addEventListener("click", function () {
        var defPrice = "all";
        state = { sizes: [], price: defPrice, sale: false, sort: state.sort };
        $$("input[name=fsize], input[name=sale]").forEach(function (i) { i.checked = false; });
        $("input[name=price][value='" + defPrice + "']").checked = true;
        renderShop();
      });
      renderShop();
      if (W && W.collectionOrder && col !== "all" && col !== "wishlist") {
        W.collectionOrder(col).then(function (ids) { if (ids.length) { featuredIds = ids; renderShop(); } }).catch(function () { /* keep the store order */ });
      }
    }

    /* ---------- Product page ---------- */
    function isAvailable(p) {
      if (!p) return false;
      if (p.inStock === false || p.quantity === 0) return false;
      if (p.variants && p.variants.length && !p.variants.some(function (v) { return v.inStock; })) return false;
      if (p.sizes && p.sizes.length && p.sizes.every(function (s) { return (p.soldOut || []).indexOf(s) > -1; })) return false;
      return true;
    }

    if ($("[data-pdp-name]")) {
      var slug = params.get("p");
      var base = slug ? byHandle(slug) : P[0];
      var pdpP = LIVE && (base || slug)
        ? W.loadProduct(base ? base.h : slug).then(function (full) {
            if (!full) return base || null;
            return base ? Object.assign({}, base, full, { cols: base.cols.length ? base.cols : full.cols }) : full;
          }).catch(function () { return base || null; })
        : Promise.resolve(base || null);
      // Panels below the photos: the product's "Product Details" row from the Wix CMS always comes
      // first (rich text), then its Info Sections (Customisation, Shipping & delivery, Care…), then any
      // bold heading in its description that those don't cover
      var detailsP = LIVE && W.loadProductDetails
        ? W.loadProductDetails((window.SS_WIX || {}).detailsCollection).catch(function (e) {
            console.warn("[Sanjh Shringar] Product Details unavailable:", e.message); return {};
          })
        : Promise.resolve({});
      Promise.all([pdpP, detailsP]).then(function (r) {
        var prod = r[0], html = prod && r[1] && r[1][prod.id];
        if (html) {
          var tmp = document.createElement("div"); tmp.innerHTML = html;
          prod.sections = [{ title: "Product Details", html: html, blocks: [{ title: "", text: tmp.textContent }] }]
            .concat((prod.sections || []).filter(function (s) { return !/^product\s*details?\b/i.test(String(s.title || "").trim()); }));
        }
        renderPdp(prod);
      });
    }

    // Description: short preview with "View more" (Wix bold headings become labelled lines)
    function renderDesc(p) {
      var box = $("[data-pdp-desc-wrap]"), body = $("[data-pdp-desc]"), more = $("[data-pdp-more]");
      if (!box) return;
      var blocks = p.intro ? p.intro : (p.descBlocks && p.descBlocks.length) ? p.descBlocks : (p.desc ? [{ title: "", text: p.desc }] : []);
      box.hidden = !blocks.length;
      if (!blocks.length) return;
      var PREVIEW_WORDS = 10;
      var words = blocks.map(function (b) { return (b.title ? b.title + ": " : "") + b.text; }).join(" ").split(/\s+/).filter(Boolean);
      var full = blocks.map(function (b) {
        return b.title ? '<p class="pdp-desc__item"><strong>' + esc(b.title) + "</strong> " + esc(b.text) + "</p>" : "<p>" + esc(b.text) + "</p>";
      }).join("");
      // Short text (a couple of words over the limit) is simply shown in full
      var short = words.length <= PREVIEW_WORDS + 2;
      var preview = "<p>" + esc(words.slice(0, PREVIEW_WORDS).join(" ").replace(/[\s,;:.–-]+$/, "")) + "…</p>";
      function draw(open) {
        body.innerHTML = short || open ? full : preview;
        box.classList.toggle("is-open", !!open);
        more.textContent = open ? "View less" : "View more";
        more.setAttribute("aria-expanded", String(!!open));
      }
      more.hidden = short;
      draw(false);
      more.onclick = function () { draw(!box.classList.contains("is-open")); };
    }

    // Detail panels: one per section the product has in Wix; none -> the block is hidden
    function renderSections(p) {
      var acc = $("[data-pdp-acc]");
      if (!acc) return;
      var secs = p.sections || [];
      acc.hidden = !secs.length;
      acc.innerHTML = secs.map(function (s, i) {
        // Info Sections keep their Wix formatting (already cleaned to bold/italic/underline/lists/links)
        var body = s.html || s.blocks.map(function (b) {
          return "<p>" + (b.title ? "<strong>" + esc(b.title) + ":</strong> " : "") + esc(b.text) + "</p>";
        }).join("");
        return "<details" + (i === 0 ? " open" : "") + "><summary>" + esc(s.title) +
          ' <svg class="icon"><use href="#i-chev"/></svg></summary><div>' + body + "</div></details>";
      }).join("");
    }

    function renderPdp(p) {
      var skel = $("[data-pdp-skel]");
      var wrap = $("[data-pdp-wrap]");
      var empty = $("[data-pdp-empty]");
      var stickyWrap = $("[data-sticky-wrap]");
      var relWrap = $("[data-related-wrap]");
      if (skel) skel.hidden = true;

      if (!p) {
        if (wrap) wrap.hidden = true;
        if (stickyWrap) stickyWrap.hidden = true;
        if (empty) {
          empty.hidden = false;
          var outOfStock = !!p;
          $("[data-pdp-crumb]").textContent = outOfStock ? p.name : "Not found";
          $("[data-pdp-empty-title]").textContent = outOfStock ? "Currently out of stock" : "Product not found";
          $("[data-pdp-empty-text]").textContent = outOfStock
            ? p.name + " is currently sold out. Browse similar pieces or ask a stylist about restock & custom orders."
            : "We couldn't find that piece. Browse the collection or message our stylists for help.";
          var waBtn = $("[data-pdp-empty-wa]");
          if (waBtn) waBtn.href = WA + "?text=" + encodeURIComponent(outOfStock ? "Hi Sanjh Shringar, is " + p.name + " available for a custom order?" : "Hi Sanjh Shringar, I'm looking for an outfit.");
          document.title = (outOfStock ? p.name : "Product not found") + " | Sanjh Shringar";
        }
        var avail = P.filter(isAvailable).slice(0, 4);
        if (relWrap) relWrap.hidden = !avail.length;
        if (avail.length && $("[data-related]")) $("[data-related]").innerHTML = avail.map(card).join("");
        return;
      }

      if (empty) empty.hidden = true;
      if (wrap) wrap.hidden = false;
      if (stickyWrap) stickyWrap.hidden = false;
      // The server already wrote the product's (or colour's) title; only fill it in if it didn't
      if (/^Product \|/.test(document.title)) document.title = p.name + " | Sanjh Shringar";
      if (renderPdp.tracked !== p) { renderPdp.tracked = p; track("view_item", { currency: "INR", value: Number(p.price) || 0, items: [gaItem(p)] }); }
      var colKey = p.cols[0] || "all";
      $("[data-pdp-col]").textContent = (colInfo(colKey) || ALL_COLS).title;
      $("[data-pdp-col]").href = "/shop" + (colKey === "all" ? "" : "?c=" + encodeURIComponent(colKey));
      $("[data-pdp-crumb]").textContent = p.name;
      $("[data-pdp-occasion]").textContent = p.occasion || "";
      $("[data-pdp-name]").textContent = p.name;
      renderDesc(p);
      renderSections(p);
      $("[data-pdp-tags]").innerHTML = p.tag && !p.was ? '<span class="tag tag--gold">' + esc(p.tag) + "</span>" : "";

      function showPrice(price, was) {
        var off = was ? Math.round((1 - price / was) * 100) : 0;
        $("[data-pdp-price]").innerHTML = "<strong>" + inr(price) + "</strong>" + (was ? "<s>" + inr(was) + '</s><span class="tag tag--sale">' + off + "% off</span>" : "") + "<small>" + (LIVE ? "Shipping calculated at checkout" : "Inclusive of all taxes") + " · Free custom sizing</small>";
        $("[data-sticky-price]").textContent = inr(price);
      }
      showPrice(p.price, p.was);

      // Gallery
      var cur = 0, allImgs = p.images.length ? p.images : [""], imgs = allImgs;
      var mainImg = $("[data-pdp-main]"), zoom = null; // zoom: set below, told whenever the photo changes
      function show(i) {
        cur = (i + imgs.length) % imgs.length;
        mainImg.src = imgs[cur]; mainImg.alt = p.name + ", image " + (cur + 1) + " of " + imgs.length;
        $$("[data-pdp-thumbs] .gallery__thumb").forEach(function (t, k) { t.setAttribute("aria-current", String(k === cur)); });
        if (zoom) zoom.changed();
      }
      // (Re)build the gallery: all photos, or only the chosen colour's photos
      function setGallery(list) {
        imgs = list.length ? list : allImgs;
        $("[data-pdp-thumbs]").innerHTML = imgs.map(function (src, i) { return '<button class="gallery__thumb" data-i="' + i + '" aria-label="Show image ' + (i + 1) + '"><img src="' + esc(src) + '" alt=""></button>'; }).join("");
        $$(".gallery__nav, .gallery__thumbs").forEach(function (el) { el.hidden = imgs.length < 2; });
        $$("[data-pdp-thumbs] .gallery__thumb").forEach(function (t) { t.addEventListener("click", function () { show(+t.getAttribute("data-i")); }); });
        show(0);
      }
      setGallery(allImgs);
      $$("[data-gal]").forEach(function (b) { b.addEventListener("click", function () { show(cur + +b.getAttribute("data-gal")); }); });
      var sx = null;
      mainImg.parentNode.addEventListener("touchstart", function (e) { sx = e.touches[0].clientX; }, { passive: true });
      mainImg.parentNode.addEventListener("touchend", function (e) { if (sx === null) return; var dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 40) show(cur + (dx < 0 ? 1 : -1)); sx = null; });
      zoom = photoZoom(mainImg, {
        src: function () { return imgs[cur]; },
        label: function () { return (cur + 1) + " / " + imgs.length; },
        many: function () { return imgs.length > 1; },
        go: function (d) { show(cur + d); }
      });

      // Options → chips (generic: works for Wix options and the local catalogue)
      var opts = LIVE ? (p.options || []) : [
        { id: "size", name: "Size", choices: (p.sizes || []).map(function (s) { return { id: s, name: s, inStock: (p.soldOut || []).indexOf(s) < 0 }; }).concat([{ id: "Custom", name: "Custom (free)", inStock: true }]) }
      ].concat(p.colors ? [{ id: "color", name: "Colour", choices: p.colors.map(function (c) { return { id: c, name: c, inStock: true }; }) }] : []);
      var sel = {};
      $("[data-pdp-colors-wrap]").hidden = true;
      $("[data-pdp-sizes]").innerHTML = opts.map(function (o) {
        // Colour options show round swatches (the colour set in Wix) with the chosen colour's name beside the label
        return '<div class="opt-group" data-opt="' + esc(o.id) + '">' + '<p class="opt-group__name">' + esc(o.name) +
          (o.swatch ? ': <b class="opt-group__value" data-opt-value></b>' : "") + "</p>" +
          '<div class="chips">' + o.choices.map(function (c) {
            var out = !c.inStock;   // refreshChoices() below adds what's sold out per variant
            // The swatch shows the colour's first linked photo in a circle; with no photo, the colour set in Wix
            var photo = LIVE && (o.swatch || /colou?r/i.test(o.name)) && c.media && c.media[0];
            var sw = photo || (o.swatch && c.color);
            var look = photo ? "background-image:url(" + JSON.stringify(photo) + ")" : "background:" + c.color;
            return '<label class="chip' + (out ? " chip--out" : "") + (sw ? " chip--swatch" + (photo ? " chip--photo" : "") : (/custom/i.test(c.name) || c.name.length > 4 ? " chip--wide" : "")) +
              '"' + (sw ? ' title="' + esc(c.name) + '"' : "") + '><input type="radio" name="opt-' + esc(o.id) + '" value="' + esc(c.id) + '" data-name="' + esc(c.name) + '"' +
              (sw ? ' aria-label="' + esc(c.name) + (out ? " (sold out)" : "") + '"' : "") + (out ? " disabled" : "") + ">" +
              (sw ? '<span style="' + esc(look) + '" aria-hidden="true"></span>'
                  : "<span>" + esc(c.name) + (out ? '<span class="sr-only"> (sold out)</span>' : "") + "</span>") + "</label>";
          }).join("") + "</div></div>";
      }).join("");
      if (!opts.length) $(".opt").hidden = true;
      var customBox = $("#custom-box");
      if (LIVE) $$("#custom-box .chip").forEach(function (el) { el.hidden = true; });

      // Add to bag is disabled when the product, or the chosen option, is out of stock
      var soldOutAll = !isAvailable(p);
      function setAddState(v) {
        var out = soldOutAll || !!(v && !v.inStock);
        var label = soldOutAll ? "Sold out" : out ? (opts.length === 1 ? "Sold out in this " + String(opts[0].name || "option").toLowerCase() : "Sold out in this combination") : "Add to bag";
        [$("[data-pdp-add]"), $("[data-sticky-add]")].forEach(function (b) {
          if (!b) return;
          b.disabled = out; b.setAttribute("aria-disabled", String(out));
          b.classList.toggle("is-soldout", out);
        });
        var l = $("[data-pdp-add-label]"); if (l) l.textContent = label;
        var sb = $("[data-sticky-add]"); if (sb) sb.textContent = label;
      }
      if (soldOutAll) {
        // Whole piece sold out: say so on the photo, by the price and in one clear notice
        $("[data-pdp-wrap]").classList.add("pdp--soldout");
        $("[data-pdp-tags]").insertAdjacentHTML("afterbegin", '<span class="tag tag--soldout">Sold out</span>');
        $("[data-pdp-price] strong").insertAdjacentHTML("afterend", '<span class="stock-pill">Sold out</span>');
        $$("[data-pdp-sizes] input").forEach(function (r) { r.disabled = true; r.closest(".chip").classList.remove("chip--out"); });
        var atc = $("#main-atc"), note = $("[data-stock-note]");
        if (atc && note) {
          note.className = "stock-out";
          note.hidden = false;
          note.innerHTML = '<div class="stock-out__head"><svg class="icon" aria-hidden="true"><use href="#i-bag"/></svg><strong>Sold out</strong></div>' +
            "<p>Want it? We can restock it or make it for you.</p>" +
            '<div class="stock-out__actions"><a class="btn btn--primary" href="' + WA + "?text=" +
            encodeURIComponent("Hi Sanjh Shringar, is " + p.name + " available again, or as a custom order?") +
            '"><svg class="icon" aria-hidden="true"><use href="#i-chat"/></svg> Ask for restock</a></div>';
          atc.parentNode.insertBefore(note, atc);
          var w = $("[data-pdp-wish]"); if (w) $(".stock-out__actions", note).appendChild(w);
        }
      }
      setAddState(null);

      // Colour is the only option that changes the photos (Size, Sleeves... never do)
      var isColour = function (o) { return !!o && (o.swatch || /colou?r|shade/i.test(o.name || "")); };
      var optById = {};
      opts.forEach(function (o) { optById[o.id] = o; });

      // Photos for the chosen colour: its linked photos in Wix, or all photos when none are linked
      function photosFor() {
        var o = opts.filter(function (x) { return isColour(x) && sel[x.id]; })[0];
        var c = o && o.choices.filter(function (x) { return x.id === sel[o.id]; })[0];
        return c && c.media && c.media.length ? c.media : allImgs;
      }

      // Can this choice be bought? (Wix variant stock.) A colour is struck out only when it's sold out in
      // every size, so a shopper can always switch colour. Sizes (and other options) are struck out when
      // they're sold out in the chosen colour.
      function choiceOpen(o, c) {
        if (!c.inStock) return false;
        if (!LIVE || !(p.variants || []).length) return true;
        var colourPicks = isColour(o) ? [] : opts.filter(function (x) { return isColour(x) && sel[x.id]; });
        return p.variants.some(function (v) {
          return v.inStock && v.choiceIds[o.id] === c.id &&
            colourPicks.every(function (x) { return v.choiceIds[x.id] === sel[x.id]; });
        });
      }
      // Strike out every choice that's sold out with the current picks (e.g. sizes sold out in the
      // chosen colour). A pick that just became unavailable is cleared, and the message names it.
      function refreshChoices(lastId) {
        if (soldOutAll) return "";
        var dropped = [];
        $$("[data-pdp-sizes] input").forEach(function (inp) {
          var o = optById[inp.name.slice(4)], c = o && o.choices.filter(function (x) { return x.id === inp.value; })[0];
          if (!c) return;
          var open = choiceOpen(o, c), chip = inp.closest(".chip"), sr = $(".sr-only", chip);
          chip.classList.toggle("chip--out", !open);
          inp.disabled = !open;
          if (inp.hasAttribute("aria-label")) inp.setAttribute("aria-label", c.name + (open ? "" : " (sold out)"));
          else if (!open && !sr) $("span", chip).insertAdjacentHTML("beforeend", '<span class="sr-only"> (sold out)</span>');
          else if (open && sr) sr.parentNode.removeChild(sr);
          if (!open && inp.checked && o.id !== lastId) {
            inp.checked = false; delete sel[o.id]; dropped.push(c.name);
            var shown = $("[data-opt-value]", inp.closest(".opt-group")); if (shown) shown.textContent = "";
          }
        });
        if (!dropped.length) return "";
        var picked = lastId && $("input[name='opt-" + lastId + "']:checked");
        return dropped.join(", ") + " isn't available" + (picked ? " in " + picked.getAttribute("data-name") : "") + ". Please choose again.";
      }

      function variantFor() {
        if (!LIVE) return null;
        if (!opts.length) return (p.variants || [])[0] || null;
        if (opts.some(function (o) { return !sel[o.id]; })) return null;
        return (p.variants || []).filter(function (v) { return opts.every(function (o) { return v.choiceIds[o.id] === sel[o.id]; }); })[0] || null;
      }
      function onPick(r, quiet) {
        var oid = r.name.slice(4);
        sel[oid] = r.value;
        var shown = $("[data-opt-value]", r.closest(".opt-group"));
        if (shown) shown.textContent = r.getAttribute("data-name");
        var note = LIVE ? refreshChoices(oid) : "";
        if (LIVE && isColour(optById[oid])) {
          setGallery(photosFor());
          // The address becomes this colour's page (…&colour=Emerald), so a copied or shared link opens it
          if (!quiet) try {
            var u = new URL(location.href), key = String(optById[oid].name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
            ["colour", "color", key].forEach(function (k) { u.searchParams.delete(k); });
            u.searchParams.set(key || "colour", r.getAttribute("data-name"));
            history.replaceState(history.state, "", u.pathname + u.search + u.hash);
            document.title = p.name + " – " + r.getAttribute("data-name") + " | Sanjh Shringar";
          } catch (e) { /* old browser: the address just stays */ }
        }
        $("[data-size-error]").textContent = note;
        customBox.classList.toggle("is-open", $$("[data-pdp-sizes] input:checked").some(function (x) { return /custom/i.test(x.getAttribute("data-name")); }));
        var v = variantFor();
        setAddState(v);
        if (v) { showPrice(v.price, p.was && v.price < p.was ? p.was : null); if (!v.inStock) $("[data-size-error]").textContent = "This combination is sold out. Try another, or ask a stylist."; }
      }
      $$("[data-pdp-sizes] input").forEach(function (r) { r.addEventListener("change", function () { onPick(r); }); });
      if (LIVE) refreshChoices("");

      // A link like /product?p=...&colour=Emerald&size=M opens with those picked (Google's variant links use this)
      if (LIVE) opts.forEach(function (o) {
        var key = String(o.name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
        var want = params.get(key) || (isColour(o) ? params.get("colour") || params.get("color") : null);
        if (!want) return;
        var same = function (a, b) { return String(a).toLowerCase().replace(/[^a-z0-9]/g, "") === String(b).toLowerCase().replace(/[^a-z0-9]/g, ""); };
        var r = $$("[data-pdp-sizes] input[name='opt-" + o.id + "']").filter(function (x) { return same(x.getAttribute("data-name"), want); })[0];
        if (r && !r.disabled) { r.checked = true; onPick(r); }
      });
      // With photos linked to colours in Wix, the page opens on one colour rather than every colour's photos:
      // the colour of the main photo, else the first one in stock. The address stays the plain product page.
      if (LIVE) opts.filter(function (o) { return isColour(o) && !sel[o.id] && o.choices.some(function (c) { return c.media && c.media.length; }); })
        .forEach(function (o) {
          var inputs = $$("[data-pdp-sizes] input[name='opt-" + o.id + "']").filter(function (x) { return !x.disabled; });
          var byId = function (id) { return inputs.filter(function (x) { return x.value === id; })[0]; };
          var main = o.choices.filter(function (c) { return c.media && c.media.indexOf(allImgs[0]) > -1 && byId(c.id); })[0];
          var first = o.choices.filter(function (c) { return c.inStock && c.media && c.media.length && byId(c.id); })[0];
          var r = byId((main || first || {}).id);
          if (r) { r.checked = true; onPick(r, true); }
        });

      function addPdp() {
        if (soldOutAll) return;
        var missing = opts.filter(function (o) { return !sel[o.id]; })[0];
        if (missing) {
          $("[data-size-error]").textContent = "Please choose a " + missing.name.toLowerCase() + (/size/i.test(missing.name) ? ", or pick Custom for a perfect fit." : ".");
          $("[data-pdp-sizes]").scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
          return;
        }
        var labels = $$("[data-pdp-sizes] input:checked").map(function (x) { return x.getAttribute("data-name"); });
        var extras = [];
        if (!LIVE && $("input[name=sleeves]").checked && /custom/i.test(labels.join())) extras.push("Sleeves");
        if (!LIVE && $("input[name=lining]").checked && /custom/i.test(labels.join())) extras.push("Lining");
        var v = variantFor();
        if (LIVE && opts.length && !v) { $("[data-size-error]").textContent = "That combination isn't available."; return; }
        if (v && !v.inStock) { $("[data-size-error]").textContent = "This combination is sold out."; return; }
        addToBag(p, { label: labels.join(" / "), variantId: v ? v.id : undefined, extras: extras.join(", ") }, Math.max(1, +$("#qty").value || 1))
          .then(function () { openLayer(cartEl); }, function () {});
      }
      $("[data-pdp-add]").addEventListener("click", addPdp);
      $("[data-sticky-add]").addEventListener("click", addPdp);
      var pw = $("[data-pdp-wish]"); pw.setAttribute("data-h", p.h);
      pw.addEventListener("click", function () { toggleWish(p.h); });

      $("[data-pdp-wa]").href = WA + "?text=" + encodeURIComponent("Hi Sanjh Shringar, I'm interested in the " + p.name + " (" + inr(p.price) + ").");
      $("[data-pdp-video]").href = WA + "?text=" + encodeURIComponent("Hi, I'd like a video call to see the " + p.name + ".");
      $("[data-sticky-img]").src = imgs[0];
      $("[data-sticky-name]").textContent = p.name;

      var related = P.filter(function (x) { return isAvailable(x) && x.h !== p.h && x.cols.some(function (c) { return p.cols.indexOf(c) > -1; }); });
      if (related.length < 4) related = related.concat(P.filter(function (x) { return isAvailable(x) && x.h !== p.h && related.indexOf(x) < 0; }));
      if (relWrap) relWrap.hidden = !related.length;
      $("[data-related]").innerHTML = related.slice(0, 4).map(card).join("");
      updateWishUI();

      $$("[data-qty]").forEach(function (b) {
        b.addEventListener("click", function () {
          var input = $("#qty");
          input.value = Math.max(1, Math.min(20, (parseInt(input.value, 10) || 1) + parseInt(b.getAttribute("data-qty"), 10)));
        });
      });
      var sizeModal = $("#size-guide");
      $$("[data-open-size]").forEach(function (b) { b.addEventListener("click", function () { if (sizeModal.showModal) sizeModal.showModal(); }); });
      $$("[data-close-size]").forEach(function (b) { b.addEventListener("click", function () { sizeModal.close(); }); });
      var sticky = $(".sticky-atc"), mainAtc = $("#main-atc");
      if (sticky && "IntersectionObserver" in window) {
        new IntersectionObserver(function (en) { sticky.classList.toggle("is-show", !en[0].isIntersecting && en[0].boundingClientRect.top < 0); }).observe(mainAtc);
      }
    }

    refreshCart();
    // Back from "Log in to checkout" (…#bag): open the bag over the page they were on
    if (location.hash === "#bag") {
      history.replaceState(history.state, "", location.pathname + location.search);
      var openBag = $("[data-open-cart]");
      if (openBag) setTimeout(function () { openBag.click(); }, 0);
    }
    document.addEventListener("ss:cart-changed", refreshCart);
    // Back from Wix checkout: the browser may restore this page with "Opening secure checkout…" frozen
    window.addEventListener("pageshow", function (e) { if (e.persisted) refreshCart(); });
    updateWishUI();
    observeReveals();
  }

  /* ==========================================================================
     STATIC FEATURES (no product data needed)
     ========================================================================== */

  // Homepage reels from the Wix CMS "Reels" collection: one card per reel, in Sort Order.
  // The cover comes live from Instagram via /reel-cover/<id>; the card opens the reel on Instagram.
  var reelsGrid = $("[data-reels-grid]");
  if (reelsGrid) {
    var reelsId = (window.SS_WIX || {}).reelsCollection;
    (W && W.loadReels && reelsId ? W.loadReels(reelsId) : Promise.resolve([])).catch(function (e) {
      console.warn("[Sanjh Shringar] Reels unavailable:", e && e.message); return [];
    }).then(function (list) {
      reelsGrid.innerHTML = list.map(function (r) {
        var name = r.title || "Sanjh Shringar reel";
        return '<div class="reel-slot"><a class="reel" href="' + esc(r.link) + '" target="_blank" rel="noopener" aria-label="Watch on Instagram: ' + esc(name) + '">' +
          '<img src="/reel-cover/' + esc(r.id) + '" alt="' + esc(name) + '" width="720" height="1280" loading="lazy" decoding="async">' +
          '<span class="reel__play" aria-hidden="true"></span></a></div>';
      }).join("");
      reelsGrid.hidden = !list.length;
      // If a cover can't load, try again twice (Instagram is sometimes slow to hand it over),
      // then hide the broken image so the card stays clean
      $$("img", reelsGrid).forEach(function (img) {
        var tries = 0, base = img.getAttribute("src");
        img.addEventListener("error", function () {
          if (tries < 2) { tries++; setTimeout(function () { img.src = base + "?retry=" + tries; }, 1200 * tries); }
          else img.style.visibility = "hidden";
        });
        img.addEventListener("load", function () { img.style.visibility = ""; });
      });
    });
  }
  // "Copy @handle" button, so a customer can paste it when tagging us
  $$("[data-copy-handle]").forEach(function (b) {
    b.addEventListener("click", function () {
      var h = b.getAttribute("data-copy-handle"), label = $("span", b), was = label.textContent;
      var done = function () { label.textContent = "Copied, now tag us!"; setTimeout(function () { label.textContent = was; }, 2200); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(h).then(done, function () { window.open("https://www.instagram.com/sanjhshringar/", "_blank", "noopener"); });
      else window.open("https://www.instagram.com/sanjhshringar/", "_blank", "noopener");
    });
  });

  // Help & Policies: highlight the side-menu link of the section being read
  var polNav = $(".policies__nav");
  if (polNav && "IntersectionObserver" in window) {
    var polLinks = $$("a", polNav);
    var setActive = function (id) {
      polLinks.forEach(function (a) {
        var on = a.getAttribute("href") === "#" + id;
        a.classList.toggle("is-active", on);
        if (on) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
      });
    };
    var seen = {};
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { seen[e.target.id] = e.isIntersecting; });
      var first = polLinks.map(function (a) { return a.getAttribute("href").slice(1); }).filter(function (id) { return seen[id]; })[0];
      if (first) setActive(first);
    }, { rootMargin: "-140px 0px -55% 0px" });
    $$(".policies__body section[id]").forEach(function (sec) { io.observe(sec); });
    setActive((location.hash || "#size-guide").slice(1));
  }

  // Wedding-date checker: every order is delivered within a week (7 days from ordering).
  var DELIVERY_DAYS = 7, BUFFER_DAYS = 3;
  var dateForm = $("#date-check");
  if (dateForm) {
    var dateInput = $("input[type=date]", dateForm);
    var today = new Date(); today.setHours(0, 0, 0, 0);
    dateInput.min = today.toISOString().slice(0, 10);
    dateForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var out = $(".date-check__out", dateForm);
      if (!dateInput.value) { out.className = "date-check__out is-warn"; out.textContent = "Please pick your function date first."; return; }
      var wedding = new Date(dateInput.value + "T00:00:00");
      var ready = new Date(today); ready.setDate(ready.getDate() + DELIVERY_DAYS);
      var days = Math.round((wedding - ready) / 86400000);
      var fmt = ready.toLocaleDateString("en-IN", { day: "numeric", month: "long" });
      if (days >= BUFFER_DAYS) { out.className = "date-check__out is-ok"; out.textContent = "Lovely, you're on time. It can reach you by " + fmt + "."; }
      else if (days >= 0) { out.className = "date-check__out is-warn"; out.textContent = "It's close, but possible. Message us on WhatsApp."; }
      else { out.className = "date-check__out is-warn"; out.textContent = "That's very soon. Message us and we'll check ready pieces."; }
    });
  }

  // Newsletter → email to the store (a static site can't write to Wix contacts directly)
  var join = $("#join-form");
  if (join) {
    join.addEventListener("submit", function (e) {
      e.preventDefault();
      var input = $("input[type=email]", join), msg = $(".form-msg", join);
      var ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.value.trim());
      input.setAttribute("aria-invalid", String(!ok));
      if (!ok) { msg.className = "form-msg is-error"; msg.textContent = "Please enter a valid email, for example name@example.com"; return; }
      msg.className = "form-msg is-ok"; msg.textContent = "Thank you! Opening your email app to confirm…";
      location.href = "mailto:" + EMAIL + "?subject=" + encodeURIComponent("Join the Sanjh Circle") + "&body=" + encodeURIComponent("Please add me to the Sanjh Circle: " + input.value.trim());
      join.reset();
    });
  }

  // Styling-call booking → WhatsApp message with all details
  var book = $("#book-form");
  if (book) {
    book.addEventListener("submit", function (e) {
      e.preventDefault();
      var ok = true;
      $$("[required]", book).forEach(function (f) {
        var err = f.parentNode.querySelector(".f__err");
        var bad = !f.value.trim() || (f.type === "tel" && f.value.replace(/\D/g, "").length < 10);
        f.setAttribute("aria-invalid", String(bad));
        if (err) err.textContent = bad ? (f.type === "tel" ? "Please enter a valid 10-digit number." : "This field is required.") : "";
        if (bad && ok) { f.focus(); ok = false; }
      });
      var msg = $(".form-msg", book);
      if (!ok) { msg.className = "form-msg form-msg--dark is-error"; msg.textContent = "Please fix the highlighted fields."; return; }
      var d = new FormData(book);
      var text = "Hi Sanjh Shringar! I'd like to book a free styling call.\nName: " + d.get("name") + "\nPhone: " + d.get("phone") +
        (d.get("date") ? "\nFunction date: " + d.get("date") : "") + "\nShopping for: " + d.get("for") + (d.get("note") ? "\nNotes: " + d.get("note") : "");
      msg.className = "form-msg form-msg--dark is-ok"; msg.textContent = "Opening WhatsApp to send your request…";
      window.open(WA + "?text=" + encodeURIComponent(text), "_blank", "noopener");
      book.reset();
    });
  }

  // Order page (/order). Wix sends the buyer here:
  //   ?orderId=…            after paying            -> the bill
  //   ?checkout=cancelled   (older links) -> moved to /payment-cancelled
  var billEl = $("[data-bill]");
  if (billEl) renderOrderPage(billEl);

  function amountInWords(n) {
    var ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen",
      "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
    var tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
    function two(x) { return x < 20 ? ones[x] : tens[Math.floor(x / 10)] + (x % 10 ? " " + ones[x % 10] : ""); }
    function three(x) { return (x >= 100 ? ones[Math.floor(x / 100)] + " Hundred" + (x % 100 ? " " : "") : "") + two(x % 100); }
    function words(x) { // Indian grouping: crore, lakh, thousand
      var out = [], crore = Math.floor(x / 1e7); x %= 1e7;
      if (crore) out.push(words(crore) + " Crore");
      var lakh = Math.floor(x / 1e5); x %= 1e5;
      if (lakh) out.push(two(lakh) + " Lakh");
      var th = Math.floor(x / 1000); x %= 1000;
      if (th) out.push(two(th) + " Thousand");
      if (x) out.push(three(x));
      return out.join(" ");
    }
    var rupees = Math.floor(n), paise = Math.round((n - rupees) * 100);
    return "Rupees " + (words(rupees) || "Zero") + (paise ? " and " + two(paise) + " Paise" : "") + " Only";
  }

  // The order is placed, so empty the bag it came from (once per order).
  function clearBagAfter(o) {
    var KEY = "ss-cleared-orders", done = load(KEY, []);
    if (!W.clearCart || done.indexOf(o.id) > -1) return;
    var placed = Date.parse(o.date) || 0;
    // Without the checkout id, only clear right after the order (not when an old bill is reopened)
    if (!o.checkoutId && Date.now() - placed > 6 * 3600000) return;
    W.clearCart(o.checkoutId).then(function () {
      done.push(o.id); save(KEY, done.slice(-20));
      save("ss_bag_off", []);
      document.dispatchEvent(new Event("ss:cart-changed"));
    }).catch(function () { /* the bag stays; nothing else depends on it */ });
  }

  function renderOrderPage(bill) {
    var params = new URLSearchParams(location.search);
    var heroEl = $("[data-order-hero]"), msgEl = $("[data-order-msg]");
    var money2 = function (n) { return "₹" + Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); };
    var fmtDate = function (d) { return d && !isNaN(d) ? d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) : ""; };
    var fmtTime = function (d) { return d && !isNaN(d) ? d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : ""; };

    function fail(title, text) {
      bill.hidden = true; heroEl.hidden = true;
      $("[data-order-msg-title]").textContent = title;
      $("[data-order-msg-text]").textContent = text;
      msgEl.hidden = false;
    }
    function hero(o) { // { icon, cancel, eyebrow, title (html), lead, actions (html) }
      var seal = $(".order__seal", heroEl);
      seal.classList.toggle("order__seal--cancel", !!o.cancel);
      $("use", seal).setAttribute("href", o.icon);
      $("[data-order-eyebrow]").textContent = o.eyebrow;
      $("[data-order-title]").innerHTML = o.title;
      $("[data-order-lead]").textContent = o.lead;
      $("[data-order-actions]").innerHTML = o.actions;
      heroEl.hidden = false;
    }
    function party(label, p) {
      if (!p || (!p.name && !p.lines.length)) return "";
      return '<div class="bill__party"><h3>' + label + "</h3>" +
        (p.name ? "<strong>" + esc(p.name) + "</strong>" : "") + (p.company ? "<span>" + esc(p.company) + "</span>" : "") +
        p.lines.map(function (l) { return "<span>" + esc(l) + "</span>"; }).join("") +
        (p.phone ? '<span class="bill__muted">' + esc(p.phone) + "</span>" : "") + "</div>";
    }
    function partiesOf(o) {
      var bt = o.billTo, st = o.shipTo;
      var same = st && JSON.stringify(st.lines) === JSON.stringify(bt.lines) && st.name === bt.name;
      var html = same ? party("Billed &amp; delivered to", bt) : party("Billed to", bt) + (st ? party("Deliver to", st) : "");
      if (o.email || o.shipMethod) html += '<div class="bill__party">' +
        (o.email ? "<h3>Contact</h3><span>" + esc(o.email) + "</span>" : "") +
        (o.shipMethod ? '<h3 class="bill__sub">Delivery</h3><span>' + esc(o.shipMethod) + "</span>" : "") +
        (o.deliveryTime ? '<span class="bill__muted">' + esc(o.deliveryTime) + "</span>" : "") + "</div>";
      return html;
    }
    function rowsOf(items) {
      return items.map(function (it, i) {
        return "<tr>" +
          '<td class="bill__n">' + String(i + 1).padStart(2, "0") + "</td>" +
          '<td><div class="bill__item">' + (it.image ? '<img src="' + esc(it.image) + '" alt="" width="56" height="70" loading="lazy">' : "") +
          "<div><strong>" + esc(it.name) + "</strong>" +
          (it.desc.length ? "<span>" + it.desc.map(esc).join(" · ") + "</span>" : "") +
          (it.sku ? '<span class="bill__muted">SKU ' + esc(it.sku) + "</span>" : "") + "</div></div></td>" +
          '<td class="bill__num">' + it.qty + "</td>" +
          '<td class="bill__num">' + money2(it.unit) + "</td>" +
          '<td class="bill__num bill__amt">' + money2(it.total) + "</td></tr>";
      }).join("");
    }
    function sumLines(o) {
      return '<div><dt>Subtotal</dt><dd>' + money2(o.subtotal) + "</dd></div>" +
        (o.discount ? '<div class="bill__save"><dt>Discount' + (o.coupons.length ? ' <span class="bill__code">' + esc(o.coupons.join(", ")) + "</span>" : "") +
          "</dt><dd>− " + money2(o.discount) + "</dd></div>" : "") +
        (o.shipping || o.shipMethod ? "<div><dt>Shipping</dt><dd>" + (o.shipping ? money2(o.shipping) : "Free") + "</dd></div>" : "") +
        (o.tax ? "<div><dt>Tax" + (o.taxIncluded ? " (included)" : "") + "</dt><dd>" + money2(o.tax) + "</dd></div>" : "");
    }
    function stamp(word, date) { return '<div class="bill__stamp" aria-hidden="true"><span>' + word + "</span><small>" + esc(date) + "</small></div>"; }
    // One sheet layout for bills and cancellation slips
    function sheet(x) {
      bill.classList.toggle("bill--cancelled", !!x.cancelled);
      bill.innerHTML =
        '<div class="bill__paper">' +
          '<header class="bill__head">' +
            '<img class="bill__logo" src="/assets/logo.png" alt="Sanjh Shringar">' +
            '<div class="bill__titles"><span class="bill__kicker">' + x.kicker + "</span><h2>" + x.title + "</h2></div>" +
          "</header>" +
          '<div class="bill__rule" aria-hidden="true"><span></span><svg class="icon"><use href="#i-lotus"/></svg><span></span></div>' +
          '<dl class="bill__meta">' + x.meta.filter(Boolean).map(function (m) { return "<div><dt>" + m[0] + "</dt><dd>" + m[1] + "</dd></div>"; }).join("") + "</dl>" +
          (x.parties ? '<div class="bill__parties">' + x.parties + "</div>" : "") +
          '<div class="bill__table"><table>' +
            '<thead><tr><th class="bill__n">#</th><th>Item</th><th class="bill__num">Qty</th><th class="bill__num">Price</th><th class="bill__num">Amount</th></tr></thead>' +
            "<tbody>" + rowsOf(x.items) + "</tbody></table></div>" +
          '<div class="bill__bottom"><div class="bill__words">' + x.left + '</div><dl class="bill__sum">' + x.sums + "</dl></div>" +
          '<footer class="bill__foot">' + x.foot + "</footer>" +
        "</div>";
      bill.removeAttribute("aria-busy");
      bill.classList.add("is-ready");
    }

    if (!W || !W.getOrder) { fail("Orders are offline", "We can't load orders right now. Please check your confirmation email."); return; }

    // Delegated: buttons inside the hero are re-rendered per view
    heroEl.addEventListener("click", function (e) {
      var t = e.target.closest("[data-order-print],[data-order-retry],[data-order-bag]");
      if (!t) return;
      if (t.hasAttribute("data-order-print")) { window.print(); return; }
      if (t.hasAttribute("data-order-bag")) { var b = $("[data-open-cart]"); if (b) b.click(); return; }
      t.disabled = true; t.textContent = "Opening secure checkout…";
      W.checkout(null, function (msg) { t.textContent = msg; }).catch(function (err) {
        t.disabled = false; t.innerHTML = '<svg class="icon"><use href="#i-shield"/></svg> Try payment again';
        showToast(err && err.message ? err.message : "Checkout is unavailable right now. Please try again.");
      });
    });

    // Older links to the cancelled view: it has its own page now
    if (params.get("checkout") === "cancelled") {
      location.replace("/payment-cancelled" + (params.get("via") ? "?via=" + encodeURIComponent(params.get("via")) : ""));
      return;
    }
    showOrder();

    /* ---------- Paid / pending / cancelled order: the bill ---------- */
    function showOrder() {
      var LAST = "ss-last-order";
      // Just paid with Razorpay: record the order with the server (the bill skeleton shows meanwhile), then show the bill
      var payId = params.get("paid") === "razorpay" && !params.get("orderId") ? params.get("pay") : "";
      if (payId) {
        var resp = W.paidReply && W.paidReply(payId);
        var wait = resp ? W.confirmPayment(resp, 6) : Promise.reject(new Error(""));
        wait.then(function (j) {
          W.forgetPaidReply(); save(LAST, j.orderId);
          if (j.code === "DUPLICATE_PAYMENT") showToast(j.error || "This bag was already paid for. Your second payment will be refunded.");
          params.set("orderId", j.orderId); params.delete("pay");
          try { history.replaceState(null, "", "/order?orderId=" + encodeURIComponent(j.orderId) + "&paid=razorpay"); } catch (e) { /* old browser */ }
          showOrder();
        }, function (e) {
          fail("Payment received", (e && e.message) || ("Your payment went through. We'll email your order confirmation shortly; your payment reference is " + payId + "."));
        });
        return;
      }
      var id = params.get("orderId") || params.get("order") || load(LAST, "");
      if (!id) { fail("No order to show", "Once you complete a purchase, your bill will appear here."); return; }
      // Straight after a Razorpay payment Wix may take a moment to mark the order Paid: look again a few times
      var justPaid = params.get("paid") === "razorpay";
      var getPaid = function (tries) {
        return W.getOrder(id).then(function (o) {
          if (!justPaid || o.paymentStatus === "PAID" || tries <= 1) return o;
          return new Promise(function (r) { setTimeout(r, 1500); }).then(function () { return getPaid(tries - 1); });
        });
      };
      getPaid(5).then(function (o) {
        save(LAST, o.id);
        try { localStorage.removeItem(W.pendingKey); } catch (e) { /* unavailable */ }
        var cancelled = o.status === "CANCELED" || o.paymentStatus === "CANCELED" || o.paymentStatus === "DECLINED";
        var refunded = /REFUNDED/.test(o.paymentStatus);
        if (!cancelled) clearBagAfter(o);
        // Count each paid order once, right after paying (not when an old bill is opened from the account);
        // GA also ignores a repeat of the same transaction_id
        var GA_SENT = "ss.ga.purchases", sent = load(GA_SENT, []);
        var fresh = justPaid || (o.date && Date.now() - new Date(o.date).getTime() < 864e5);
        if (!cancelled && o.paid && fresh && sent.indexOf(o.id) < 0) {
          track("purchase", { transaction_id: o.number || o.id, currency: o.currency || "INR", value: o.total, tax: o.tax, shipping: o.shipping,
            coupon: o.coupons.join(","), items: o.items.map(function (i) { return gaItem({ name: i.name, unit: i.unit }, { item_id: i.sku || i.name, item_variant: i.desc.join(" · "), quantity: i.qty }); }) });
          sent.push(o.id); save(GA_SENT, sent.slice(-20));
        }
        var STATUS = { PAID: "Paid", PARTIALLY_PAID: "Partly paid", PENDING: "Payment pending", NOT_PAID: "Payment pending",
          AUTHORIZED: "Authorised", FULLY_REFUNDED: "Refunded", PARTIALLY_REFUNDED: "Partly refunded", CANCELED: "Cancelled", DECLINED: "Declined" };
        var statusText = cancelled && o.paymentStatus !== "DECLINED" ? (refunded ? "Cancelled · refunded" : "Cancelled")
          : STATUS[o.paymentStatus] || (o.paymentStatus ? o.paymentStatus.toLowerCase().replace(/_/g, " ") : "Received");
        var when = o.date ? new Date(o.date) : null, dateStr = fmtDate(when), timeStr = fmtTime(when);
        var num = o.number ? "#" + o.number : "";
        var first = (o.billTo.firstName || (o.shipTo && o.shipTo.firstName) || "").trim();
        document.title = (cancelled ? "Cancelled order " : "Bill ") + num + " | Sanjh Shringar";

        var printBtn = '<button type="button" class="btn btn--primary" data-order-print><svg class="icon"><use href="#i-download"/></svg> Download ' + (cancelled ? "record" : "bill") + "</button>";
        if (cancelled) {
          hero({ icon: "#i-x", cancel: true, eyebrow: o.paymentStatus === "DECLINED" ? "Payment declined" : "Order cancelled",
            title: "This order was <em>cancelled</em>.",
            lead: "Order " + num + " is no longer active. " + (o.paymentStatus === "PAID" ? "Your payment will be refunded to the original payment method."
              : refunded ? "Your payment has been refunded to the original payment method." : "No payment was taken for it."),
            actions: printBtn + '<a class="btn btn--outline" href="/shop">Continue shopping</a>' });
        } else {
          hero({ icon: "#i-check", eyebrow: o.paid ? "Payment successful" : "Order received",
            title: "Thank you" + (first ? ", <em>" + esc(first) + "</em>" : "") + ".",
            lead: (o.paid ? "Your order " + num + " is confirmed and paid. " : "We've received your order " + num + ". Your payment is still being confirmed. ") +
              (o.email ? "A copy of this bill is on its way to " + o.email + "." : "Keep this bill for your records."),
            actions: printBtn + '<a class="btn btn--outline" href="/shop">Continue shopping</a>' });
        }

        var pill = '<span class="bill__status' + (cancelled ? " is-cancel" : o.paid ? " is-paid" : "") + '">' + esc(statusText) + "</span>";
        sheet({
          cancelled: cancelled, kicker: cancelled ? "Order record" : "Bill of sale", title: cancelled ? "Cancelled" : "Invoice",
          meta: [num && ["Bill no.", esc(num)], dateStr && ["Date", dateStr + (timeStr ? '<span class="bill__muted"> · ' + timeStr + "</span>" : "")], ["Payment", pill]],
          parties: partiesOf(o), items: o.items,
          left: (cancelled ? stamp("Cancelled", dateStr) : o.paid ? stamp("Paid", dateStr) : "") +
            "<h3>Amount in words</h3><p>" + amountInWords(o.total) + "</p>" +
            (o.note ? '<h3 class="bill__sub">Your note</h3><p class="bill__note">' + esc(o.note) + "</p>" : ""),
          sums: sumLines(o) + (cancelled
            ? '<div class="bill__struck"><dt>Order total</dt><dd>' + money2(o.total) + '</dd></div><div class="bill__total is-zero"><dt>' +
              (o.paymentStatus === "PAID" ? "To be refunded" : refunded ? "Refunded" : "Amount charged") + "</dt><dd>" + money2(o.paymentStatus === "PAID" || refunded ? o.total : 0) + "</dd></div>"
            : '<div class="bill__total"><dt>Total ' + (o.paid ? "paid" : "due") + "</dt><dd>" + money2(o.total) + "</dd></div>"),
          foot: cancelled
            ? '<p class="bill__thanks">We hope to dress you <em>another day</em>.</p><p class="bill__muted">Questions about this order? Message us and quote ' + esc(num) + ". " + esc(location.host) + "</p>"
            : '<p class="bill__thanks">With love, from our atelier to your <em>golden hour</em>.</p><p class="bill__muted">This is a computer-generated bill and needs no signature. ' + esc(location.host) + "</p>"
        });
      }).catch(function (e) {
        if (e && (e.status === 404 || e.status === 403)) save(LAST, "");
        fail("We couldn't open this bill", e && (e.status === 404 || e.status === 403)
          ? "This order isn't available on this device. Your confirmation email has the full bill."
          : "Something went wrong while loading your order. Please refresh the page, or check your confirmation email.");
      });
    }

  }

  /* Payment cancelled (/payment-cancelled): the customer closed the Razorpay window, or left Wix's payment
     page, without paying (?via=razorpay | bag). One card in the checkout layout: what happened, Retry
     payment, the items. Each attempt is noted once in the CMS ("Checkout Cancellations"). */
  var payCancel = $("[data-paycancel]");
  if (payCancel) renderPaymentCancelled(payCancel);

  function renderPaymentCancelled(root) {
    var via = new URLSearchParams(location.search).get("via") || "";
    var card = $("[data-paycancel-card]", root), title = $("[data-paycancel-title]", root), text = $("[data-paycancel-text]", root);
    var actions = $("[data-paycancel-actions]", root), summary = $("[data-paycancel-summary]", root), retry = $("[data-paycancel-retry]", root);
    var money = function (n) { return "₹" + Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); };
    var wa = $("[data-paycancel-wa]", root);
    wa.href = WA + "?text=" + encodeURIComponent("Hi Sanjh Shringar, I had trouble paying for my order.");
    function done(t, msg, showBack) {
      title.textContent = t; text.textContent = msg; card.removeAttribute("aria-busy");
      if (showBack) { actions.hidden = false; retry.hidden = true; $(".paycancel__back", root).textContent = "Continue shopping"; $(".paycancel__back", root).href = "/shop"; }
    }
    if (!W || !W.getCheckout) { done("Payment cancelled", "No money was taken.", true); return; }
    var pending = load(W.pendingKey, null);
    var idP = pending && pending.id ? Promise.resolve(pending.id) : W.getCart().then(function (c) { return c.id; });
    idP.then(function (id) {
      if (!id) { done("No payment in progress", "There's nothing waiting to be paid. Your bag is ready whenever you are.", true); return; }
      return W.getCheckout(id).then(function (k) {
        if (k.completed) {
          try { localStorage.removeItem(W.pendingKey); } catch (e) { /* unavailable */ }
          done("Your order went through", "This payment was completed, so your order is placed. Your confirmation email has the bill.", true);
          return;
        }
        if (!k.items.length) { done("No payment in progress", "Your bag is empty, so there's nothing waiting to be paid.", true); return; }
        var ref = "SS-" + String(k.id).replace(/-/g, "").slice(0, 8).toUpperCase(), value = k.total || k.subtotal;
        title.textContent = "Payment cancelled";
        text.textContent = "Your order wasn't placed.";
        actions.hidden = false;
        wa.href = WA + "?text=" + encodeURIComponent("Hi Sanjh Shringar, I had trouble paying for my order (ref " + ref + ").");
        summary.innerHTML =
          '<ul class="paycancel__items">' + k.items.map(function (it) {
            return "<li>" + (it.image ? '<img src="' + esc(it.image) + '" alt="" width="44" height="56" loading="lazy">' : "") +
              "<div><strong>" + esc(it.name) + "</strong><span>" + it.desc.map(esc).concat(it.qty > 1 ? ["Qty " + it.qty] : []).join(" · ") + "</span></div>" +
              "<b>" + money(it.total) + "</b></li>";
          }).join("") + "</ul>";
        summary.hidden = false;
        card.removeAttribute("aria-busy");
        noteCancellation(k, pending, ref, value, via);
      });
    }).catch(function (e) {
      if (e && e.status === 404) { done("Payment cancelled", "That checkout has expired. Your bag is ready whenever you are.", true); return; }
      done("Payment cancelled", "No money was taken. Please refresh the page to see your bag.", true);
    });

    retry.addEventListener("click", function () {
      var label = retry.innerHTML;
      retry.disabled = true; $("span", retry).textContent = "Opening secure payment…";
      W.checkout(null, function (msg) { $("span", retry).textContent = msg; }).catch(function (err) {
        retry.disabled = false; retry.innerHTML = label;
        showToast(err && err.message ? err.message : "Payment is unavailable right now. Please try again.");
      });
    });
  }

  // Note the cancelled attempt in the Wix CMS (once per attempt; a reload doesn't add another row)
  function noteCancellation(k, pending, ref, value, via) {
    var KEY = "ss-cancel-logged", logged = load(KEY, []), now = new Date();
    var attempt = k.id + "@" + (pending && pending.at || "");
    if (logged.indexOf(attempt) > -1) return;
    var col = (window.SS_WIX || {}).cancellationsCollection;
    W.recordCancellation(col, {
      title: ref,
      reference: ref,
      checkoutId: k.id,
      reason: via === "bag" ? "Went back to the bag from checkout"
        : via === "razorpay" ? "Closed the Razorpay payment window without paying" : "Left the payment page without paying",
      email: k.email || "",
      name: k.billTo.name || (k.shipTo && k.shipTo.name) || "",
      phone: k.billTo.phone || (k.shipTo && k.shipTo.phone) || "",
      items: k.items.map(function (it) { return it.name + (it.desc.length ? " (" + it.desc.join(", ") + ")" : "") + " × " + it.qty; }).join("; "),
      itemCount: k.items.reduce(function (n, it) { return n + it.qty; }, 0),
      amount: value,
      currency: k.currency || "INR",
      startedAt: pending && pending.at ? new Date(pending.at).toISOString() : "",
      cancelledAt: now.toISOString()
    }).then(function () {
      logged.push(attempt); save(KEY, logged.slice(-30));
    }).catch(function (e) {
      if (window.console) console.warn("Cancelled payment not recorded in Wix CMS (" + (col || "no collection set") + "):", e && e.message);
    });
  }

  // Reveal on scroll
  function observeReveals() {
    var reveals = $$(".reveal:not(.is-in)");
    if (!reduceMotion && "IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); } });
      }, { rootMargin: "0px 0px -8% 0px", threshold: 0.06 });
      reveals.forEach(function (el) { el.style.transitionDelay = (el.dataset.delay || 0) + "ms"; io.observe(el); });
    } else {
      reveals.forEach(function (el) { el.classList.add("is-in"); });
    }
  }
  observeReveals();
})();
