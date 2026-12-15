/* ==========================================================================
   WIX CONNECTION SETTINGS
   Paste your Wix Headless OAuth "Client ID" below (it is public, not a secret).
   Wix dashboard → Settings → Headless Settings → OAuth apps → copy Client ID.
   Leave it empty to run the site on the built-in demo catalogue.
   ========================================================================== */
window.SS_WIX = {
  clientId: "55821327-443f-4bf7-a684-860c1c89ced4",

  /* ID of the Wix CMS collection with the homepage text and photos
     (Title = key, Text, Image, Link). Shown in the CMS as "Homepage Content". */
  contentCollection: "Import1",

  /* ID of the Wix CMS collection with your brides' photos (not products).
     Shown on the homepage (#SanjhShringarBride row) and the Our Story page. */
  bridesCollection: "Brides",

  /* ID of the Wix CMS collection with the Instagram reels shown on the homepage ("See it move").
     One row per reel: Reel Link, Sort Order, Show. Shown in the CMS as "Reels". */
  reelsCollection: "Reels",

  /* ID of the Wix CMS collection with each product's own details (one row per product: Product =
     the product, Product Details = rich text). Shown first among the dropdowns below the photos.
     Shown in the CMS as "Product Details". */
  detailsCollection: "ProductDetails",

  /* ID of the Wix CMS collection with the homepage banners (they slide one after another).
     One row per banner: Image, Link (where a click goes), Sort Order, Show, Title (describes the
     picture for Google / screen readers). Shown in the CMS as "Home Banners". */
  bannersCollection: "HomeBanners",

  /* ID of the Wix CMS collection with the homepage lookbook ("Tradition, rewritten").
     One row: Heading (the title; *word* = italic) and Products (pick any products from the store,
     in the order they should show; the first 5 are used). Shown in the CMS as "Homepage Lookbook". */
  lookbookCollection: "Lookbook",

  /* ID of the Wix CMS collection with the menu bar items shown after "Collection" (also in the
     mobile menu). One row per item: Title (the words shown), Category (a Wix Stores category name,
     e.g. New Drops) or Link (e.g. /about), Sort Order, Show. No rows = the built-in menu. */
  navbarCollection: "Navbar",

  /* ID of the Wix CMS collection that records payments buyers cancelled
     (left the Wix payment page without paying). "Anyone" must be allowed to add items.
     */
  cancellationsCollection: "CheckoutCancellations",

  /* ID of the Wix CMS collection that keeps the delivery addresses customers save as their
     default in the bag ("Save this as my default address"). "Anyone" must be allowed to add items;
     only Admin may view them. */
  addressesCollection: "SavedAddresses",

  /* Map the site's collections to your Wix Stores category names
     (matching ignores case, spaces and symbols). */
  categories: {
    "bridal":       ["Bridal", "Wedding Collection"],
    "bridesmaids":  ["Bridesmaids"],
    "modest":       ["Modest Edit"],
    "lehengas":     ["Lehengas"],
    "sarees":       ["Drape Sarees", "Sarees"],
    "indo-western": ["Indo Western", "Indo-Western"],
    "blouses":      ["Designer Blouses", "Blouses"],
    "under-3k":     ["Under 3k", "Under ₹3k", "Lehengas Under 3k"]
  }
};
