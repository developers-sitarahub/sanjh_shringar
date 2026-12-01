# Instagram reels on the homepage

The **"See it move"** section on the homepage shows reels from the CMS collection **Reels**
(Wix dashboard → **CMS → Reels**). You paste a reel's link and the website does the rest. It shows
the reel's cover picture straight from Instagram, and tapping the cover opens the reel on Instagram.

| Title | Reel Link | Sort Order | Show |
|---|---|---|---|
| My mind 24/7 | https://www.instagram.com/reel/DeG7mGTqC60/ | 1 | ✔ |
| Bridal dreams woven into every detail | https://www.instagram.com/reel/Dd6gIDYKSGO/ | 2 | ✔ |

- **Reel Link:** in Instagram, open the reel, tap **Share → Copy link**, and paste it here. Any
  Instagram reel or post link works, including the long ones with `?igsh=…` at the end.
- **Sort Order:** 1 shows first, then 2, 3 and so on. Rows without a number go last.
- **Show:** untick it to hide a reel without deleting it.
- **Title:** only for you, and for people using screen readers. It is not shown on the cards.
- **Cover:** the website uses the reel's own Instagram cover. If you change the cover in Instagram,
  the website follows within a day.
- **How many:** the section shows every reel that has Show ticked. Three or six look best on a
  computer. On a phone, people swipe through them.
- **No reels with Show ticked:** the card row is hidden. The heading and the "Be our next reel"
  box stay.

## Adding a reel (for example a customer's)

1. **CMS → Reels → Add item.**
2. Paste the link in **Reel Link**, type a **Sort Order** number, and keep **Show** ticked.
3. Save. The reel appears on the homepage. Visitors see it within 5 minutes; to check it yourself straight away, open the page with `?fresh` at the end of the address (e.g. `www.sanjhshringar.com/?fresh`).

For a customer's reel, the reel must be public. Only feature it once the customer has agreed.

## Setting it up (once)

1. **CMS → Create Collection → Import from CSV.** Choose `reels-import.csv` from this folder and
   name the collection **Reels** (collection ID `Reels`).
2. Check the field types: **Reel Link** is URL (or Text), **Sort Order** is Number, and **Show**
   is Boolean.
3. **Permissions:** Who can view content → **Anyone**. Add, update and delete → **Admin**.
4. Refresh the homepage. The three reels appear in order.

To move the whole section or hide it, use `reels.order` and `reels.show` rows in Homepage Content
(see `EDIT-HOMEPAGE.md`).
