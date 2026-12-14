"""
Lokale testserver voor RTI Compare.

Doet twee dingen:
1. Serveert de bestanden van deze map op http://localhost:8000
2. Haalt bestanden van S3 op via /proxy/<host>/<pad>, zodat de browser
   geen CORS nodig heeft (de browser praat alleen met localhost).

Starten:  python server.py      (Mac: python3 server.py)
Stoppen:  Ctrl+C in het terminalvenster
"""

import http.server
import os
import socketserver
import sys
import urllib.error
import urllib.request
import webbrowser

PORT = 8000
ROOT = os.path.dirname(os.path.abspath(__file__))

# Alleen deze hosts mogen via de proxy worden opgehaald (geen open proxy).
ALLOWED_HOST_SUFFIXES = (".amazonaws.com",)

# Headers die we van S3 doorgeven aan de browser.
PASS_HEADERS = ("Content-Type", "Content-Length", "Content-Range", "Accept-Ranges",
                "ETag", "Last-Modified", "Cache-Control")


class Handler(http.server.SimpleHTTPRequestHandler):
    # Windows leest MIME-types soms verkeerd uit het register (.js als text/plain),
    # waardoor de browser de scripts weigert. Daarom vast instellen.
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "application/javascript",
        ".mjs": "application/javascript",
        ".css": "text/css",
        ".svg": "image/svg+xml",
        ".json": "application/json",
        ".html": "text/html",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        # Eigen bestanden niet cachen, zodat aanpassingen direct zichtbaar zijn.
        if not self.path.startswith("/proxy/"):
            self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        if self.path.startswith("/proxy/"):
            return self.proxy("GET")
        return super().do_GET()

    def do_HEAD(self):
        if self.path.startswith("/proxy/"):
            return self.proxy("HEAD")
        return super().do_HEAD()

    def proxy(self, method):
        rest = self.path[len("/proxy/"):]
        if rest == "__ping":
            body = b"ok"
            self.send_response(200)
            self.send_header("Content-Type", "text/plain")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            if method == "GET":
                self.wfile.write(body)
            return

        host = rest.split("/", 1)[0]
        if not host.endswith(ALLOWED_HOST_SUFFIXES):
            self.send_error(403, "Host not allowed: " + host)
            return

        req = urllib.request.Request("https://" + rest, method=method)
        if self.headers.get("Range"):
            req.add_header("Range", self.headers["Range"])

        try:
            resp = urllib.request.urlopen(req, timeout=60)
        except urllib.error.HTTPError as e:
            resp = e  # 403/404 enz. gewoon doorgeven aan de browser
        except Exception as e:
            self.send_error(502, "Could not reach S3: " + str(e))
            return

        try:
            self.send_response(resp.status)
            for h in PASS_HEADERS:
                if resp.headers.get(h):
                    self.send_header(h, resp.headers[h])
            self.end_headers()
            if method == "GET":
                while True:
                    chunk = resp.read(64 * 1024)
                    if not chunk:
                        break
                    self.wfile.write(chunk)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass  # browser heeft het verzoek afgebroken; geen probleem
        finally:
            resp.close()

    def log_message(self, fmt, *args):
        # Alleen fouten loggen, anders loopt het venster vol met tegelverzoeken.
        if len(args) > 1 and str(args[1]).startswith(("4", "5")):
            sys.stderr.write("%s\n" % (fmt % args))


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def main():
    try:
        httpd = Server(("127.0.0.1", PORT), Handler)
    except OSError:
        print(f"Port {PORT} is already in use. Is the server perhaps already running in another window?")
        input("Press Enter to close...")
        return
    url = f"http://localhost:{PORT}/"
    print(f"RTI Compare is running at {url}")
    print("Keep this window open. To stop: Ctrl+C or close the window")
    if "--no-browser" not in sys.argv:
        webbrowser.open(url)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
