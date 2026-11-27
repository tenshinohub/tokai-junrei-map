from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit


MAP_DIRECTORY = Path(__file__).resolve().parent.parent / "map"


class MapPreviewHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(MAP_DIRECTORY), **kwargs)

    def translate_path(self, path):
        request_path = urlsplit(path).path
        if request_path in {"/", "/map", "/map/"}:
            return str(MAP_DIRECTORY / "index.html")
        if not request_path.startswith("/map/"):
            return super().translate_path("/__not_found__")
        return super().translate_path(request_path[len("/map") :])


if __name__ == "__main__":
    server = ThreadingHTTPServer(("0.0.0.0", 8765), MapPreviewHandler)
    print("LAN preview server listening on port 8765 (map folder only).", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
