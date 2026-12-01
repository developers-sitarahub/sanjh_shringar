# Saved delivery addresses

When a customer taps **Secure checkout** in the bag, the website first asks for their delivery
details. Just above **Continue to payment** there is a tick box: **Save this as my default address**.

- The Wix payment page then opens with the address already filled in, whether or not they tick it.
- If they tick it, the address is:
  - remembered on their phone or computer, so the form is filled in for them next time;
  - added as a row to the CMS collection **Saved Addresses**, so you have it in Wix.
- Each customer has **one** saved address. When they change it, their own row is updated; no new row
  is added and nothing is added on later orders with the same address.
- **Customers can edit or delete it themselves.** The Delivery details step shows "Your saved address"
  with **Edit** (change it in the form, keep the box ticked) and **Delete** (removes it from their
  device and deletes their row in Wix).

## Setting it up (once)

1. In the Wix dashboard, open **CMS** and click **Create Collection**.
2. Name it **Saved Addresses**. Check that the collection ID is `SavedAddresses`.
3. Add these fields. The **field key** must be exactly as written; the name can be anything.

   | Field name | Field key | Type |
   |---|---|---|
   | Title (already there) | `title` | Text: the customer's name |
   | Email | `email` | Text |
   | Phone | `phone` | Text |
   | Address Line | `addressLine` | Text |
   | Address Line 2 | `addressLine2` | Text |
   | City | `city` | Text |
   | State | `state` | Text |
   | PIN Code | `pinCode` | Text |
   | Country | `country` | Text |
   | Saved On | `savedOn` | Text |

4. Open the collection's **Permissions** (already set up on 1 Dec 2026):
   - **Who can add content:** Anyone
   - **Who can view content:** Admin. Customers must never be able to read each other's addresses.
   - **Who can update / delete content:** Anyone. This is what lets customers edit and delete their
     own address. Because nobody but you can view the collection, no one can find another person's
     row; each customer's browser only knows the id of the row it saved.
5. Save. The next address a customer saves appears as a new row.

## Good to know

- Until the collection exists, the tick box still remembers the address on the customer's
  device, and checkout still works. Only the Wix row is missing.
- The address is filled in for the customer on the same phone or computer they saved it on.
  Filling it in on any device needs customer log-in, which the website doesn't have yet.
