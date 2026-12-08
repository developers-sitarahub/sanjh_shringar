# Changing the homepage from Wix

From Wix you change the **products** on the homepage and the **banner**. The wording (headings, buttons,
links), which sections show, their order and how many products each shows are fixed in the site's code;
ask your developer to change those.

You never need to re-upload or deploy the site. Visitors see changes within 5 minutes; to check
yourself straight away, open the page with `?fresh` at the end of the address
(e.g. `www.sanjhshringar.com/?fresh`).

| What | Where in Wix |
|---|---|
| Top banner pictures and where a click goes | **CMS → Homepage Content** (2 rows, below) |
| Products in each homepage section | **Store Products → Categories → "Homepage …"** (below) |
| Bride and customer photos and reviews | **CMS → Brides** (see `ADD-BRIDE-PHOTOS.md`) |
| Instagram reels in "See it move" | **CMS → Reels** (see `ADD-REELS.md`) |

## 1. Top banner (CMS → Homepage Content)

The collection has just two rows. Don't rename their **Title**.

| Row (Title) | Column | What to put |
|---|---|---|
| `hero.image` | Image | Desktop banner, exactly **3000 × 1500 px**. Put the words inside the picture, and keep words and the logo at least 100 px from every edge. |
| `hero.image` | Link | Where a click on the banner goes, e.g. `/shop?c=bridal`. Empty = the Bridal collection. |
| `hero.mobile` | Image | Phone banner, exactly **1080 × 1350 px**: the same picture and words arranged tall. Keep words at least 60 px from every edge. Empty = phones show the desktop banner, smaller. |

Save both as JPG under about 400 KB so the page loads fast. With no `hero.image`, the first product in
the **Homepage Hero** category is shown instead.

Other rows in this collection are not used by the site.

## 2. Choosing homepage products (Store categories)

In **Store Products → Categories**, add or remove products in these categories:

| Category | Homepage section | Shows | If empty |
|---|---|---|---|
| Homepage Hero | Stand-in for the banner when `hero.image` has no picture | first product | first Bridal product |
| Homepage Wedding Edit | "The Wedding Edit" row | up to 8 | Bridal products |
| Homepage Bridal Circle | "One palette. Your whole circle." round photos | up to 5 | Bridesmaids products |
| Homepage Lookbook | "Tradition, rewritten" collage | up to 5 | All products |

A product can be in a homepage category and its normal category at the same time. Prices, names and
photos always come from the product itself.

The five big tiles near the top (The Bride, Bridesmaids, Modest Edit, Cocktail, Under ₹3k) show a photo
of a product from that collection.
