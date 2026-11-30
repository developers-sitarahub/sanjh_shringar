# Record cancelled payments in Wix

When a customer reaches the Wix payment page and leaves without paying, the website
shows them a "Payment cancelled" page and saves a row about it in your Wix CMS. You
can then see who almost ordered, what was in their bag and how much it was worth,
and follow up with them.

The website needs a CMS collection to save these rows in. Set it up once:

1. In the Wix dashboard, open **CMS** and click **Create Collection**.
2. Name it **Checkout Cancellations**. Check that the collection ID is
   `CheckoutCancellations` (Wix fills it in from the name).
3. Open the collection's **Permissions**:
   - **Who can add content:** Anyone
   - **Who can view content:** Admin (so customers can't read each other's rows)
   - **Who can update / delete content:** Admin
4. Save. That's all: the next cancelled payment will appear as a new row.

## What each row holds

| Field | Example |
|---|---|
| Title / reference | SS-3F2A91C0 (the customer sees this reference too) |
| reason | Left the payment page without paying · or · Went back to the bag from checkout |
| name, email, phone | Only if the customer typed them on the Wix checkout before leaving |
| items | Maroon Floral Lehenga (Size: M) × 1 |
| itemCount | 1 |
| amount, currency | 14665, INR |
| startedAt, cancelledAt | When they went to pay, and when they came back |
| checkoutId | The Wix checkout ID |

Wix adds the extra fields to the collection on its own the first time a row arrives.
To see them as columns, open the collection and choose **Manage fields → show hidden fields**.

Wix also keeps its own list of unpaid checkouts under **eCommerce → Abandoned Carts**,
which can send reminder emails automatically.
