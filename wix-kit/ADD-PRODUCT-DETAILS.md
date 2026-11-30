# Product details: one column per detail

Every product page has fold-out panels below the photos (for example **Customisation**,
**Shipping**, **Care**). They come from a CMS collection called **Product Details**, which
works like a spreadsheet:

| Title (product name) | Customisation | Modest options | Group orders | Shipping | Care |
|---|---|---|---|---|---|
| Blue Floral Corset Style Lehenga | Free custom sizing. | | | Made-to-order: dispatched in about 3 weeks. | Dry clean only. |
| Peach Floral Lehenga | | | Ordering for 4+ bridesmaids? Message us for group pricing. | Confirm lead time. | Dry clean only. |

- **One row per product.** The Title column is the product's name, exactly as in Wix Stores.
- **One column per detail.** The column name is the panel title on the website, and the
  column order is the panel order.
- **Empty cell = no panel** for that product.
- **New detail type?** Add a column (for example "Fabric & work"), fill it in for the
  products that need it, and it appears on those product pages.

## Set it up once (about 5 minutes)

The file `product-details-import.csv` in this folder already holds the details of all 16
current products, taken from their descriptions.

1. Wix dashboard → **CMS** → **Create Collection** → choose **Import from CSV** and pick
   `wix-kit/product-details-import.csv`.
2. Name the collection **Product Details**. Check that its collection ID is
   `ProductDetails`. Wix fills it in from the name; change it if it differs.
3. Keep the columns as **Text** (or Rich text if you want bold words inside a panel).
4. **Permissions:** Who can view content → **Anyone**. Add, update and delete → **Admin**.
5. Save. Open any product page on the website; the panels now come from this table.

Optional: add a **Reference** column pointing to **Stores → Products**. A row is then linked
to its product even if you later rename the product.

## Adding or editing details later

- **New product:** add a row, type the product's name in Title and fill in its columns.
- **Change a detail:** edit the cell. The website shows it straight away.
- **Line breaks:** press Enter inside a cell to start a new paragraph in the panel.

## Other places the website still reads (backup)

If a product has no row in Product Details, or a column is empty, the website also looks at:

1. the product's **Additional info sections** in Wix Stores, then
2. **bold titles** in the product description (a bold line, then the text on the next line).

A Product Details column always wins over an info section or description title with the same
name, so nothing shows twice. Once the collection is set up you can delete the bold parts
from the descriptions and keep just the opening sentences there.

Store-wide rules (exchanges, shipping times, size chart) live on the Help & Policies page,
which every product page links to.
