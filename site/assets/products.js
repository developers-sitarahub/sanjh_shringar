/* ==========================================================================
   SANJH SHRINGAR — Product catalogue (managed by Wix Stores)
   No built-in product data; all products, prices, sizes and photos are
   loaded live from Wix Stores via assets/wix.js.
   ========================================================================== */
/* The site's own collections, in menu order. nav = shorter menu label; note = small tag in the mobile menu.
   A category made in the Wix dashboard that isn't one of these is added to the menu after them, by itself. */
window.SS_COLLECTIONS = {
  "all":          { title: "All Collections",        eyebrow: "The full wardrobe",      intro: "Every piece, made to your measurements." },
  "bridal":       { title: "The Bride",               note: "Wedding", eyebrow: "The Wedding Collection", intro: "Heirloom lehengas for the pheras and beyond." },
  "bridesmaids":  { title: "Bridesmaids",             eyebrow: "The Bridal Circle",      intro: "Soft palettes for your favourite people." },
  "modest":       { title: "The Modest Edit",         nav: "Modest Edit", eyebrow: "Covered with grace",     intro: "Capes, jackets and high necks, with sleeves on request." },
  "lehengas":     { title: "Lehengas",                eyebrow: "Shop by category",       intro: "Festive pastels to bridal reds." },
  "sarees":       { title: "Drape Sarees",            eyebrow: "Shop by category",       intro: "Pre-draped, ready in minutes." },
  "indo-western": { title: "Indo-Western",            eyebrow: "Shop by category",       intro: "For sangeet, cocktail and reception nights." },
  "blouses":      { title: "Designer Blouses",        eyebrow: "Shop by category",       intro: "Statement blouses to style your way." },
  "under-3k":     { title: "Lehengas Under ₹3k",      eyebrow: "Festive, for less",      intro: "Embroidered lehengas, up to 50% off." }
};

window.SS_PRODUCTS = [];
