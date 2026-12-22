"""Assemble html/*.html from src/partials + src/pages.

The pages are not in site/ (the folder Wix serves as plain files): Wix would send them before the
server code runs, and the server code must see every page request (clean URLs, SEO, country block).
tools/build_worker.py embeds them in server/entry.mjs; tools/serve.py serves them locally.

Usage:  python tools/build.py
Each page in src/pages starts with a header block:
    TITLE: ...
    DESC: ...
    BODY: body-class
    ROBOTS: noindex, follow        (optional; default lets search engines index the page)
    LAYOUT: checkout               (optional; slim checkout header and footer instead of the shop's)
    ---
The page's canonical address is SITE_URL + its clean path (/, /shop, /about ...).
Product and collection pages get their own title, description, canonical and
structured data from the server (tools/build_worker.py), per product.
"""
import html
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / "src", ROOT / "html"

SITE_URL = "https://www.sanjhshringar.com"   # the live domain; every canonical address and sitemap entry uses it
BRAND = "Sanjh Shringar"
LOGO = SITE_URL + "/assets/logo.png"
INDEX = "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1"


def part(name: str) -> str:
    return (SRC / "partials" / name).read_text(encoding="utf-8")


def jsonld(data) -> str:
    """A JSON-LD <script> block, safe to put inside HTML."""
    body = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    return f'  <script type="application/ld+json">{body}</script>\n'


def home_jsonld() -> str:
    """Who the shop is, for Google's knowledge panel."""
    return jsonld({
        "@context": "https://schema.org",
        "@graph": [
            {"@type": "Organization", "@id": SITE_URL + "/#org", "name": BRAND, "url": SITE_URL + "/", "logo": LOGO,
             "telephone": "+918329732924", "email": "sanjhshringarofficial@gmail.com",
             "contactPoint": {"@type": "ContactPoint", "telephone": "+918329732924", "contactType": "customer service",
                              "areaServed": "IN", "availableLanguage": ["en", "hi"]}},
            {"@type": "WebSite", "@id": SITE_URL + "/#site", "name": BRAND, "url": SITE_URL + "/",
             "inLanguage": "en-IN", "publisher": {"@id": SITE_URL + "/#org"}},
        ],
    })


def head_for(head: str, name: str, meta: dict) -> str:
    path = "/" if name == "index" else "/" + name
    values = {
        "TITLE": html.escape(meta["TITLE"]),
        "DESC": html.escape(meta["DESC"]),
        "BODYCLASS": meta.get("BODY", ""),
        "ROBOTS": meta.get("ROBOTS", INDEX),
        "CANONICAL": SITE_URL + path,
        "OGIMAGE": LOGO,
        "JSONLD": home_jsonld() if name == "index" else "",
    }
    for key, value in values.items():
        head = head.replace("{{" + key + "}}", value)
    return head


def build() -> None:
    head, sprite, header, footer = part("head.html"), part("sprite.html"), part("header.html"), part("footer.html")
    OUT.mkdir(exist_ok=True)
    for page in sorted((SRC / "pages").glob("*.html")):
        raw = page.read_text(encoding="utf-8")
        meta_block, body = raw.split("\n---\n", 1)
        meta = dict(line.split(": ", 1) for line in meta_block.strip().splitlines())
        top, bottom = header, footer
        if meta.get("LAYOUT") == "checkout":
            # Slim bar instead of the shop's header and footer; the bag, menu and search drawers stay
            # (the page scripts expect them), and so do the toast and scripts.
            top = part("header-checkout.html") + header[header.index("<!-- Mobile menu drawer -->"):]
            bottom = "</main>\n" + part("footer-checkout.html") + footer[footer.index('<div class="toast"'):]
        html_out = head_for(head, page.stem, meta) + "\n" + sprite + top + '\n<main id="main">\n' + body + bottom
        (OUT / page.name).write_text(html_out.replace("\r\n", "\n"), encoding="utf-8", newline="\n")
        print("built", page.name)


if __name__ == "__main__":
    build()
    import build_worker  # clean-URL worker embeds the freshly built pages
    build_worker.build()
