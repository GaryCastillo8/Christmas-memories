"""Local preview launcher for FIRE SPACE — Christmas Memories.

Double-click OPEN-PREVIEW.cmd (or run `python open_preview.py`) in the
project folder. It starts a tiny local web server and opens the design
preview in your browser. Browsers cannot run the site's ES modules when
index.html is opened directly as a file, which is why this launcher exists.

Use Ctrl+C in this window to stop the server.
"""

import http.server
import os
import socketserver
import sys
import threading
import webbrowser

ROOT = os.path.dirname(os.path.abspath(__file__))
HOST = "127.0.0.1"


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        # Local previews should never be cached; edits show up on refresh.
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
        self.send_header("Pragma", "no-cache")
        super().end_headers()

    def log_message(self, fmt, *args):
        # Keep the console quiet and friendly for non-technical users.
        pass


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def pick_server():
    last_error = None
    for port in range(8123, 8131):
        try:
            return Server((HOST, port), Handler), port
        except OSError as error:
            last_error = error
    raise last_error


def main():
    try:
        httpd, port = pick_server()
    except OSError as error:
        print("No se pudo iniciar el servidor local:", error)
        print("Cierra la otra ventana de vista previa e inténtalo de nuevo.")
        return 1

    preview = "--live" not in sys.argv
    url = f"http://{HOST}:{port}/index.html" + ("?preview=1" if preview else "")
    admin = f"http://{HOST}:{port}/admin.html" + ("?preview=1" if preview else "")

    print("")
    print("  FIRE SPACE — Recuerdos de Navidad")
    print("  ------------------------------------------------------------")
    print(f"  Sitio:    {url}")
    print(f"  Estudio:  {admin}")
    if preview:
        print("  Código de vista previa: FIRE-DEMO-2026")
    print("")
    print("  Deja esta ventana abierta mientras navegas.")
    print("  Pulsa Ctrl+C (o cierra la ventana) para detener el servidor.")
    print("")

    threading.Timer(0.9, lambda: webbrowser.open(url)).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor local detenido. ¡Feliz Navidad!")
    finally:
        httpd.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
