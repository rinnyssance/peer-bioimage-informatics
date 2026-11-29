"""Stateless loopback-only scientific API. Never writes uploaded images."""
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from segment import segment, ENGINE_VERSION

PORT = 4174
ORIGINS = {f"http://{host}:{port}" for host in ["localhost", "127.0.0.1"] for port in [4173, 4183]}
BUSY = threading.BoundedSemaphore(1)


class Handler(BaseHTTPRequestHandler):
    def reply(self, status, value):
        data = json.dumps(value, allow_nan=False).encode()
        self.send_response(status)
        if self.headers.get("Origin") in ORIGINS:
            self.send_header("Access-Control-Allow-Origin", self.headers["Origin"])
            self.send_header("Vary", "Origin")
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        try:
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def allowed(self):
        return (self.headers.get("Host") in {f"localhost:{PORT}", f"127.0.0.1:{PORT}"}
                and (not self.headers.get("Origin") or self.headers["Origin"] in ORIGINS))

    def do_OPTIONS(self):
        if not self.allowed():
            return self.reply(403, {"error": "Origin or host is not approved"})
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", self.headers.get("Origin", "http://127.0.0.1:4183"))
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self):
        if not self.allowed():
            return self.reply(403, {"error": "Origin or host is not approved"})
        self.reply(200 if self.path == "/health" else 404,
                   {"engine": ENGINE_VERSION, "local_only": True, "stateless": True} if self.path == "/health" else {"error": "Not found"})

    def do_POST(self):
        if not self.allowed():
            return self.reply(403, {"error": "Origin or host is not approved"})
        if self.path != "/segment":
            return self.reply(404, {"error": "Not found"})
        if self.headers.get("Content-Type") != "application/json":
            return self.reply(415, {"error": "JSON content type required"})
        if not BUSY.acquire(blocking=False):
            return self.reply(429, {"error": "Engine is processing another still frame. Try again shortly."})
        try:
            self.connection.settimeout(20)
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 18_000_000:
                return self.reply(413, {"error": "Request must be within 18 MB"})
            payload = json.loads(self.rfile.read(size))
            if not isinstance(payload, dict):
                raise ValueError("Expected a JSON object")
            self.reply(200, segment(payload))
        except Exception as error:
            self.reply(400, {"error": str(error)[:500]})
        finally:
            BUSY.release()

    def log_message(self, format, *args):
        # Log only route/status, never request bodies or images.
        print(format % args, flush=True)


if __name__ == "__main__":
    print(f"Peer {ENGINE_VERSION}: http://127.0.0.1:{PORT}; CPU, no weights, no uploads saved", flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
