# Product details: one column per detail

Every product page has five fold-out panels below the photos. Their titles **and** the text
inside them come from a CMS collection called **Product Details**, which works like a
spreadsheet. The website writes none of this text itself.

| Title (product name) | Details & craftsmanship | Customisation options | Shipping & delivery | Care instructions | Exchanges & alterations |
|---|---|---|---|---|---|
| Blue Floral Corset Style Lehenga | *(write here)* | Free custom sizing. | Made-to-order: dispatched in about 3 weeks. | Dry clean only. | *(write here)* |

- **One row per product.** The Title column is the product's name, exactly as in Wix Stores.
- **One column per panel.** The column name is the panel title on the website and the column
  order is the panel order. Rename a column in Wix and the panel title changes on the site.
- **Empty cell = that panel is hidden** for that product. The website never fills it in.
- **New panel?** Add a column (for example "Fabric & work"); it appears on every product
  that has text in it.
- When a product has a row here, **only** this row is used for its panels.

> **Already done (30 Nov 2026):** the Product Details collection exists in Wix (ID `ProductDetails`,
> visitors can read it), with all 16 products imported and each row's **Product** already picked.
> You only need to write **Details & craftsmanship** and **Exchanges & alterations**.
> The steps below are kept for reference, e.g. if the collection is ever rebuilt.

## Set it up once (about 5 minutes)

The file `product-details-import.csv` in this folder already has the five columns and a row
for each of the 16 current products. The text that was in their descriptions has been moved
into the matching column (Customisation / Modest options / Group orders → Customisation
options, Shipping → Shipping & delivery, Care → Care instructions). **Details & craftsmanship**
and **Exchanges & alterations** are empty: write those in Wix for each product.

1. Wix dashboard → **CMS** → **Create Collection** → choose **Import from CSV** and pick
   `wix-kit/product-details-import.csv`.
2. Name the collection **Product Details**. Check that its collection ID is
   `ProductDetails`. Wix fills it in from the name; change it if it differs.
3. Keep the columns as **Text** (or Rich text if you want bold words inside a panel).
4. **Permissions:** Who can view content → **Anyone**. Add, update and delete → **Admin**.
5. Save.

### Link each row to its product (the Product dropdown)

6. In the Product Details collection, click **+ Add Field** (or **Manage Fields → Add field**).
7. Choose the field type **Reference**.
8. Field name: **Product**. "Referenced collection": **Stores → Products**. Save the field.
9. Drag the new **Product** column so it sits right after **Title** (it is not shown on the
   website, it only links the row, so its place doesn't change the panels).
10. In each row, click the **Product** cell and pick the product from the dropdown.
    16 rows, a few seconds each.
11. Open any product page on the website; its panels now come from this table.

Once a row has its Product picked, the link survives renaming the product in Wix Stores.
The Title column then is just a label for you. Keep the product's name in it anyway: if a
row's Product is ever left empty, the website matches the row by that name instead.

## Adding a new product later

1. **Wix Stores:** create the product as usual.
2. **CMS → Product Details → Add item:** pick the new product in the **Product** dropdown,
   type its name in **Title**, and write the five details. Leave a cell empty to hide that panel.

New products are not added to Product Details on their own. Until you add the row, the
product page shows panels from bold titles in its description, or no panels.

## Editing details later

- **Change a detail:** edit the cell. The website shows it straight away.
- **Line breaks:** press Enter inside a cell to start a new paragraph in the panel.

## Other places the website still reads (backup)

Only if a product has no row in Product Details, the website takes its panels from:

1. the product's **Additional info sections** in Wix Stores, then
2. **bold titles** in the product description (a bold line, then the text on the next line).

As soon as a product has a row in Product Details, these are ignored for its panels, so nothing
shows twice. Once the collection is set up you can delete the bold parts from the
descriptions and keep just the opening sentences there.

Store-wide rules (exchanges, shipping times, size chart) live on the Help & Policies page,
which every product page links to.
