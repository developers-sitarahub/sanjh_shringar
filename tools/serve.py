"""Local preview with the same clean URLs as the live site.

    python tools/serve.py            -> http://127.0.0.1:8090
    /shop?c=bridal -> html/shop.html, / -> html/index.html, files -> site/, unknown -> 404

Mirrors server/entry.mjs so links behave locally exactly as on Wix.
"""
import http.server
import sys
import re
import socketserver
import urllib.request
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / "site"   # assets
HTML = Path(__file__).resolve().parent.parent / "html"   # built pages (tools/build.py)
PAGES = {"shop", "product", "about", "contact", "policies", "order", "account", "secure-checkout", "payment-cancelled"}
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8090  # python tools/serve.py [port]


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SITE), **kwargs)

    def do_GET(self):
        path, _, query = self.path.partition("?")
        path, _, _frag = path.partition("#")
        reel = re.fullmatch(r"/reel-cover/([A-Za-z0-9_-]{5,40})/?", path)
        if reel:  # same as server/entry.mjs: pass the reel's cover through from Instagram
            try:
                req = urllib.request.Request(f"https://www.instagram.com/p/{reel[1]}/media/?size=l", headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req, timeout=15) as r:
                    body, ctype = r.read(), r.headers.get("Content-Type", "")
                if not ctype.startswith("image/"):
                    raise ValueError("no cover")
                self.send_response(200)
                self.send_header("Content-Type", ctype)
                self.send_header("Cache-Control", "public, max-age=86400")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
            except Exception:
                self.send_error(404, "Reel cover not found")
            return
        name = path.strip("/") or "index"
        old = re.fullmatch(r"([a-z-]+)\.html", name)
        if old and (old[1] in PAGES or old[1] == "index"):  # same as server/entry.mjs: old .html links move
            self.send_response(301)
            self.send_header("Location", ("/" if old[1] == "index" else "/" + old[1]) + (f"?{query}" if query else ""))
            self.end_headers()
            return
        if name in PAGES or name == "index":
            body = (HTML / f"{name}.html").read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if not (SITE / path.lstrip("/")).exists():
            self.send_error(404, "Page not found")
            return
        super().do_GET()


if __name__ == "__main__":
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.ThreadingTCPServer(("127.0.0.1", PORT), Handler) as httpd:
        print(f"Serving site/ with clean URLs on http://127.0.0.1:{PORT}  (Ctrl+C to stop)")
        httpd.serve_forever()
