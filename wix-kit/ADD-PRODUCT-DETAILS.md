# Product details: one column per detail

Every product page has fold-out panels below the photos. Their titles **and** the text inside
them come from the CMS collection **Product Details** (Wix dashboard → **CMS → Product Details**).
The website writes none of this text itself. It is already set up with a row for each product.

| Product | Details & craftsmanship | Customisation options | Shipping & delivery | Care instructions | Exchanges & alterations |
|---|---|---|---|---|---|
| *(picked from your store)* | *(write here)* | Free custom sizing. | Delivered within a week. | Dry clean only. | *(write here)* |

- **One row per product.** The **Product** column is a dropdown of your Wix Stores products.
  It links the row to the product, so renaming the product in Wix Stores doesn't break anything.
  It is never shown as a panel.
- **One column per panel.** The column name is the panel title on the website and the column
  order is the panel order. Rename a column in Wix and the panel title changes on the site.
- **Empty cell = that panel is hidden** for that product. The website never fills it in.
- **New panel?** Add a Text column (for example "Fabric & work"); it appears on every product
  that has text in it.
- When a product has a row here, **only** this row is used for its panels.

## Adding a new product

1. **Wix Stores:** create the product as usual.
2. **CMS → Product Details → Add item:** pick the new product in the **Product** dropdown and
   write the details. Leave a cell empty to hide that panel.

New products are not added to Product Details on their own. Until you add the row, the product
page shows panels from its Wix Stores info sections or bold titles in its description, or no panels.

## Editing details

- **Change a detail:** edit the cell. Visitors see it within 5 minutes; to check it yourself straight away, open the page with `?fresh` at the end of the address (e.g. `www.sanjhshringar.com/?fresh`).
- **Line breaks:** press Enter inside a cell to start a new paragraph in the panel.

## If the collection ever has to be rebuilt

`product-details-import.csv` in this folder has the current text, one row per product, with the
product's name in the **Product** column.

1. **CMS → Create Collection → Import from CSV**, name it **Product Details** (collection ID
   `ProductDetails`). Import the **Product** column as Text for now.
2. **Permissions:** Who can view content → **Anyone**. Add, update and delete → **Admin**.
3. Delete the imported Product text column, then **+ Add Field → Reference**, name it
   **Product**, referenced collection **Stores → Products**, and pick the product in each row.
4. Delete the **Title** field if Wix added one; the Product column is enough.

Store-wide rules (exchanges, shipping times, size chart) live on the Help & Policies page,
which every product page links to.
