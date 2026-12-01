# Customer accounts (login, orders, addresses)

The website has a **My account** page at `/account`, opened from the person icon in the header.
Customers log in or create an account on Wix's secure login page and come straight back. Once
logged in they see:

- **Overview**: quick links to everything below.
- **Orders**: every order placed while logged in, with its status and a link to the bill.
- **Addresses**: add, edit, remove and choose a default address. The default address fills in the
  checkout for them on any device.
- **Wishlist**: the looks they saved with the heart.
- **Profile**: name and mobile number. The login email is shown but not changed here.
- **Logout**.

Accounts are ordinary Wix site members, so you see them in **Contacts** and **Site Members** in the
Wix dashboard, with their saved addresses on their contact card.

When a customer logs in, anything already in their bag moves into their account's bag.

## Setting it up (once)

Wix only sends customers back to addresses you allow. Until you do this, the Login button shows a
Wix error page ("Invalid redirect URI").

1. In the Wix dashboard, go to **Settings → Headless Settings**.
2. Open the OAuth app the website uses (Client ID `55821327-443f-4bf7-a684-860c1c89ced4`).
3. Under **Allowed authorization redirect URIs** (sometimes shown as **Login redirect URL**), add:
   - `https://www.sanjhshringar.com/account`
   - `https://headless-zcfqyqbshtl-developers567-140d.wix-site-host.com/account`
   - `http://127.0.0.1:8090/account` (only for testing on your computer)
4. Save.
5. Optional: in **Settings → Member Signup**, check who may sign up (everyone) and turn on
   **Google** or **Facebook** login if you want those buttons on the login page.

## Good to know

- Login is with email and password, plus Google/Facebook if you turn them on. Wix's login page
  has no mobile-number login with an SMS code. That would need an SMS provider and can be added
  later.
- Guests can still check out without an account. Their "Save this as my default address" works
  as before (`SAVED-ADDRESSES.md`).
