# Sanjh Shringar: store manager's handbook

This handbook is for whoever runs the store day to day. Everything you need is in the **Wix
dashboard**. You never touch code, upload files or "publish" the website: whatever you save in Wix
shows on **www.sanjhshringar.com** by itself within about 5 minutes.

> **Check a change straight away:** add `?fresh` to the end of the address, e.g.
> `www.sanjhshringar.com/?fresh` or `www.sanjhshringar.com/product?p=maroon-floral-lehenga&fresh`.

---

## 0. Getting access (done once by the owner)

The owner gives the manager their own login. Never share the owner's password.

1. Owner opens the Wix dashboard of the site **"Sanjh Shringar Bridal Lehengas"**.
2. **Settings → Roles & Permissions → + Invite People.**
3. Type the manager's email and pick a role:

   | Role | Good for |
   |---|---|
   | **Store Manager** | Products, stock, orders, coupons. Recommended for a day-to-day manager. |
   | **Back Office Manager** | Everything above **plus** the CMS (homepage, brides, reels, product details). Pick this if the manager also edits the homepage. |
   | **Admin (Co-Owner)** | Everything, including billing and site settings. Only for a partner. |

   If a role doesn't fit, choose **Create a role** and tick only Stores, eCommerce/Orders, Coupons
   and CMS.
4. **Send Invite.** The manager accepts it from their email and logs in at **manage.wix.com** with
   their own Wix account. The site appears in their site list.

To remove a manager later: **Settings → Roles & Permissions → ⋯ next to their name → Remove**.

---

## 1. Where things live

| What you want to change | Where in Wix |
|---|---|
| Products, photos, prices, sizes, colours, stock | **Catalog → Store Products** |
| Which category/collection a product is in | **Store Products → Categories** |
| The fold-out panels on a product page (details, care, shipping…) | **CMS → Product Details** |
| Homepage top banner: pictures, link, headline + button | **CMS → Homepage Content** |
| Which products appear on the homepage | **Store Products → Categories → "Homepage …"** |
| Bride / customer photos and reviews | **CMS → Brides** |
| Instagram reels on the homepage | **CMS → Reels** |
| Orders, payments, shipping status | **Sales → Orders** |
| Discount codes | **Marketing → Coupons** |
| Customers who left without paying | **CMS → Checkout Cancellations** and **eCommerce → Abandoned Carts** |
| Customers' saved delivery addresses | **CMS → Saved Addresses** (view only) |
| Customer accounts | **Customers & Leads → Contacts / Site Members** |

Size chart, About, Contact and Policies page text are fixed in the website itself. Ask the developer
to change those.

---

## 2. Adding a new product (step by step)

### Step 1 – Create the product
1. **Catalog → Store Products → + New Product → Physical product.**
2. **Name**: what customers see, e.g. `Emerald Mirror-Work Lehenga`.
3. **Description**: start with 1–3 plain sentences about the outfit (the website shows the first
   10 words with "View more").
4. **Photos**: upload. **The first photo is the main photo** on shop pages and Google. Portrait
   photos (4:5) on a plain background look best. Upload 4–8 photos: front, back, close-up of the
   work, on a model.
5. **Price**: the selling price.
   - **On sale?** Use the **On sale / Discount** setting: the website shows the old price struck
     through automatically.
6. **Ribbon** (optional): short label such as `New`, `Bestseller`, `Sale`. Shows as a tag on the card.

### Step 2 – Sizes and colours
1. **Product options → Add Options → `Size`** with choices `XS, S, M, L, XL, XXL`
   (use exactly these so they match the size chart).
2. **Colours** (only if the same design comes in several colours):
   add an option named `Colour`, shown as **Color swatches**, one choice per colour.
   Then **Connect images to choices** so each colour shows its own photos; the first linked photo
   becomes the colour's circle. Full details: `ADD-COLOURS.md`.
   - If each colour is really a different design or price, make separate products instead.
3. Turn on **Manage pricing and inventory for each product variant** and fill in stock for each
   size (and colour). A size with stock **0** is crossed out on the website.

### Step 3 – Put it in a category
In the product's **Categories** box (or **Store Products → Categories**), add it to its collection.
The website's menu collections use these Wix categories:

| Website collection | Wix category name |
|---|---|
| Bridal | `Bridal` |
| Bridesmaids | `Bridesmaids` |
| Modest Edit | `Modest Edit` |
| Lehengas | `Lehengas` |
| Sarees | `Drape Sarees` |
| Indo-Western | `Indo Western` |
| Designer Blouses | `Designer Blouses` |
| Under ₹3k | `Under 3k` |

A product may be in several categories (e.g. `Lehengas` **and** `Bridal`). Don't rename these
categories without telling the developer: the website looks them up by name.

### Step 4 – Product page panels
**CMS → Product Details → + Add Item**, pick the product in the **Product** dropdown, and write each
panel (Details & craftsmanship, Customisation options, Shipping & delivery, Care instructions,
Exchanges & alterations). An empty cell hides that panel. New products are **not** added here by
themselves, so don't skip this step. Details: `ADD-PRODUCT-DETAILS.md`.

### Step 5 – SEO (optional but worth it)
In the product's **SEO** section, check the page URL (e.g. `emerald-mirror-work-lehenga`) and write
a search description. Pick the URL once and don't change it later: old links and Google results
would break.

### Step 6 – Make it visible and check
1. Make sure **Show in online store / Visible** is on, then **Save**.
2. Open `www.sanjhshringar.com/shop?fresh` and the product page. Check photos, price, sizes, panels.
3. Google Shopping picks it up by itself within a day (the product feed is automatic).

### Checklist
- [ ] Name, description, 4+ photos (best one first)
- [ ] Price (and sale price if any)
- [ ] Size option XS–XXL with stock per size
- [ ] Colour swatches + photos connected (if several colours)
- [ ] In the right category
- [ ] Row in **CMS → Product Details**
- [ ] Visible, saved, checked with `?fresh`

---

## 3. Everyday jobs

### Editing a product
Open it in **Store Products**, change, **Save**. Live within 5 minutes.

### Stock
- **Sold out in one size:** set that size's stock to 0 (the size is crossed out).
- **Sold out completely:** set all stock to 0, or switch **Visible** off to hide the product.
- Don't delete a product that has orders; hide it instead.

### Orders
1. **Sales → Orders** shows every paid order.
2. When you ship: open the order → **Mark as Fulfilled** and add the courier tracking number. Wix
   emails the customer.
3. Refunds and cancellations: from the order page (**More actions → Refund / Cancel**).
4. Customers see their bill at `/order` and their orders in **My account** on the website.

### Discount codes
**Marketing → Coupons → + New Coupon**: choose % or ₹ off, the code (e.g. `FESTIVE10`), dates and
which products. Customers type the code at checkout.

### Following up on unpaid checkouts
- **CMS → Checkout Cancellations**: everyone who reached the payment page and left: name, phone,
  items and amount (if they typed them). Call or WhatsApp them.
- **eCommerce → Abandoned Carts**: Wix's own list; it can send reminder emails automatically.

---

## 4. Homepage

| To change | Do this | Guide |
|---|---|---|
| Top banner (pictures, click link, optional headline + button) | **CMS → Homepage Content**: rows `hero.image`, `hero.mobile`, `hero.title`, `hero.button`; tick **Show text & button on banner** to show the words (never rename the **Title**) | `EDIT-HOMEPAGE.md` |
| Featured dress when there's no banner picture | Put it **first** in category **Homepage Hero** | `EDIT-HOMEPAGE.md` |
| Wedding Edit row / Bridal circle / Lookbook | Add products to categories **Homepage Wedding Edit / Homepage Bridal Circle / Homepage Lookbook** | `EDIT-HOMEPAGE.md` |
| Bride photos and reviews | **CMS → Brides → + Add Item** | `ADD-BRIDE-PHOTOS.md` |
| Instagram reels | **CMS → Reels → + Add Item**, paste the reel link | `ADD-REELS.md` |

Headings, button words, links, section order and how many products each section shows are set in
the site's code: ask the developer to change them.

Only post customer photos, reviews and reels the customer has agreed to share.

---

## 5. Rules that keep the website working

1. **Don't rename** CMS collections (Homepage Content, Product Details, Brides, Reels, Checkout
   Cancellations, Saved Addresses), the `hero.*` rows in Homepage Content, or the store categories
   in section 2 step 3.
2. **Don't change permissions** on CMS collections. Saved Addresses and Checkout Cancellations hold
   customers' personal data and must stay **Admin-only to view**.
3. **Don't install Wix templates, editors or apps** on this site. It is a "headless" site: the design
   lives in code, not in the Wix Editor.
4. **Empty = hidden.** The website never invents text or photos. If something is missing on the
   site, the Wix field is empty.
5. Changes are live within 5 minutes; use `?fresh` to check immediately.

## 6. When something looks wrong

| Problem | Likely cause |
|---|---|
| New product isn't on the site | **Visible** is off, it isn't in a category, or wait 5 min / use `?fresh` |
| Product page has no detail panels | No row in **CMS → Product Details** |
| Colour shows a plain circle | No photo connected to that colour choice |
| A size can't be picked | Its stock is 0 |
| Homepage section disappeared | Its category/collection is empty (reviews and the bride row need entries in CMS → Brides) |
| Old price not struck through | Use Wix's sale/discount setting, not a different price in the name |

Anything else (site design, size chart, policy pages, errors): contact the developer.
