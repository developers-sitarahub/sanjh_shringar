# Customer accounts (login, sign up, forgot password)

The website has a **My account** page at `/account`, opened from the person icon in the header.
Customers log in or sign up on the website's own login card, with Google, Facebook or email and
password. Once logged in they see:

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

Wix only sends customers back to web addresses you have allowed. This covers coming back after
logging in **and** coming back after resetting a password. Wix checks the address letter for
letter, including any `/` at the end, so copy the addresses below exactly.

1. In the Wix dashboard, go to **Settings → Development & integrations → Headless Settings**.
2. Under **Headless clients**, find the OAuth app the website uses (Client ID
   `55821327-443f-4bf7-a684-860c1c89ced4`). Click the **⋯** (More Actions) button next to it,
   then **Settings**, then the **URLs** section.
3. Under **Allowed authorization redirect URIs**, use **Add Redirect URI** to make sure each of
   these is listed. Add any that are missing:
   - `https://www.sanjhshringar.com/account`
   - `https://headless-zcfqyqbshtl-developers567-140d.wix-site-host.com/account`
   - `http://127.0.0.1:8090/account` (only for testing on your computer)
4. Save.
5. Optional: in **Settings → Member Signup**, check who may sign up (everyone) and turn on
   **Google** and **Facebook** login so those buttons work.

If login already works on the live site, steps 1–4 are probably already done. Open the list
anyway and check that all the addresses are there, spelled exactly as above.

## Forgot password

On the login card, **Log in with Email → Forgot password?** asks for the customer's email.

1. If no account uses that email, the card says so.
2. Otherwise Wix emails a reset link and the card shows **Check Your Inbox**.
3. The link opens a password page hosted by Wix, where the customer chooses a new password.
4. Wix then sends them back to `/account` on the site they started from, and they log in with the
   new password.

Step 4 only works if that site's `/account` address is in the list from step 3 of the setup
above. If it is missing, Wix shows an error after the password is changed. The new password still
works, but the customer has to go back to the site on their own.

The reset email itself is written and sent by Wix. The website cannot change its wording or the
sender.

### Test it once (about 2 minutes)

1. On the live site, open `/account` → **Log in with Email** → **Forgot password?**
2. Enter the email of an account you own and press **Reset Password**. The card should show
   **Check Your Inbox**.
3. Open the email from Wix and click the link. Set a new password.
4. You should land back on `/account` on the same site. Log in with the new password.

If step 4 shows a Wix error instead, check the redirect address list in the setup steps.

## Good to know

- There is no login by mobile number with an SMS code. That would need an SMS provider and can be
  added later.
- Guests can still check out without an account. Their "Save this as my default address" works
  as before (`SAVED-ADDRESSES.md`).
