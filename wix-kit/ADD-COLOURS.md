# Selling one design in several colours

Add the colours as an option on **one product** in Wix. The product page shows each colour as a small
circle with that colour's first photo in it, and picking a colour shows that colour's photos.

## Steps (Wix dashboard)

1. **Catalog → Store Products** → open the product (or **+ New Product**).
2. **Product options → Add Options**:
   - Option name: `Colour`
   - Shown in store as: **Color swatches** (this is what makes the site show circles)
   - Add each colour: give it a clear name (`Maroon`, `Emerald`, `Blush Pink`) and pick its colour.
3. Keep or add the `Size` option as usual.
4. Turn on **Manage pricing and inventory for each product variant**, then set price and stock for
   each colour + size row. A colour that is out of stock in every size shows faded and can't be picked.
5. **Photos per colour:** in the product's media, use **Connect images to choices** and link each
   colour's photos to it. The **first** linked photo is the one shown in the colour's circle, so link
   a clear front view first. A colour with no linked photo shows a plain circle in its colour instead.
6. **Save.** The site picks it up within 5 minutes (add `?fresh` to the page address to check at once).

## How the page behaves

- Before a colour is picked, the gallery shows all the product's photos.
- After picking a colour, it shows only the photos linked to that colour. If no photos are linked to
  it, all photos stay. Only the Colour option changes photos: picking a size never does.
- The chosen colour's name appears next to the "Colour" label.
- **Sizes are struck out per colour.** After picking a colour, every size that's out of stock in that
  colour (in step 4's table) is crossed out and can't be picked. If the shopper had already picked a
  size that this colour doesn't have, it's cleared and the page says so ("L isn't available in Emerald").
- A colour is crossed out only when it's sold out in every size, so shoppers can always switch colour.
- Picking a colour changes the page address to that colour's page (`...&colour=Emerald`), so a copied
  or shared link opens the same colour.

## Search (SEO): every colour gets its own page

All of this is automatic, from what's in Wix:

- **Product page** (`/product?p=coloured-lehenga`): the product's own title and description, as for
  every product.
- **Colour pages** (`/product?p=coloured-lehenga&colour=Emerald`): one per colour, each with
  - its own title: "Coloured Lehenga – Emerald | Sanjh Shringar"
  - its own description, starting "Coloured Lehenga in Emerald.", with that colour's price
  - its own canonical address, so Google can list it separately (e.g. for "emerald lehenga")
  - its own share picture (the colour's first photo) and stock (in stock if any size is)
  - its own entry in the sitemap
- **Sizes don't get pages.** A colour + size link (`...&colour=Emerald&size=M`) opens with the size
  picked but counts as the colour's page for Google, because sizes don't change what people search for.
- Google's product data lists every colour + size with its own price, stock, SKU and photo.

**Tip:** colour pages share the product's description, so Google may treat them as near-duplicates and
show only one. Naming the colour in the product's description, or writing a line about each colour,
helps each colour page rank on its own.
- The bag and checkout get the exact colour + size the customer picked.

## When to use separate products instead

If each colour is really a different design (different embroidery, cut or price), make separate
products: each gets its own name, description and photos, which ranks better than colour pages that
share one description.
