import http.server, socket, sys, time

PASTA, LOG = sys.argv[1], sys.argv[2]


class Pedido(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.webmanifest': 'application/manifest+json', '.js': 'text/javascript'}

    def __init__(self, *a, **k):
        super().__init__(*a, directory=PASTA, **k)

    def do_POST(self):
        corpo = self.rfile.read(int(self.headers.get('content-length', 0))).decode('utf8', 'replace')
        with open(LOG, 'a') as f:
            f.write(f'{time.time():.3f} {corpo}\n')
        self.send_response(204)
        self.end_headers()

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, *a):
        pass


class Servidor(http.server.ThreadingHTTPServer):
    address_family = socket.AF_INET6

    def server_bind(self):
        self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
        super().server_bind()


Servidor(('::', 8080), Pedido).serve_forever()
