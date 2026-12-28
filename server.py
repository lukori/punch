"""Passes the micro:bit's lines to the browser as they arrive.
Run: python3 server.py   Punch: http://localhost:8765/punch   Portals: http://localhost:8765/portal   Hit monitor: http://localhost:8765/monitor"""
import queue
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import serial
from flash import find_port

PORT = 8765
ROOT = Path(__file__).parent
FILES = {'/': ('index.html', 'text/html'), '/monitor': ('monitor.html', 'text/html'), '/game': ('game.html', 'text/html'),
         '/portal/': ('portal/index.html', 'text/html'), '/space/pixel.html': ('space/pixel.html', 'text/html')}
FILES.update({'/' + n: (n, 'text/javascript') for n in (
    'hits.mjs', 'rhythm.mjs', 'input.mjs', 'sound.mjs', 'fighters.mjs', 'space/voyage.mjs', 'space/duo.mjs', 'space/world.mjs', 'space/ink.mjs',
    'space/score.mjs', 'fight/impact.mjs', 'fight/bout.mjs', 'fight/lesson.mjs', 'fight/figure.mjs', 'fight/stage.mjs', 'fight/look.mjs', 'vendor/three.module.js')})
MOVED = {'/punch': '/', '/punch/': '/', '/fight': '/', '/fight/': '/', '/portal': '/portal/', '/space': '/portal/', '/space/': '/portal/', '/space-pixel': '/space/pixel.html'}
OFF = '!off'          # sent when the micro:bit is not connected
clients = set()
lock = threading.Lock()


def publish(line):
    with lock:
        for q in clients:
            q.put(line)


def read_serial():
    while True:
        try:
            port = find_port()
            if not port:
                raise OSError('no micro:bit')
            with serial.Serial(port, 115200, timeout=2, exclusive=True) as s:
                while True:
                    publish(s.readline().decode(errors='replace').strip() or OFF)
        except OSError:
            publish(OFF)
            time.sleep(1)


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        path = self.path.split('?')[0]
        if path == '/events':
            return self.events()
        if path in MOVED:
            self.send_response(302)
            self.send_header('Location', MOVED[path] + self.path[len(path):])
            self.send_header('Content-Length', '0')
            return self.end_headers()
        if path not in FILES:
            return self.send_error(404)
        name, kind = FILES[path]
        body = (ROOT / name).read_bytes()
        self.send_response(200)
        self.send_header('Content-Type', kind + '; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):       # the game's timing log, for tuning
        size = int(self.headers.get('Content-Length') or 0)
        if self.path != '/log' or size > 200000:
            return self.send_error(404)
        (ROOT / 'logs').mkdir(exist_ok=True)
        (ROOT / 'logs/last.txt').write_bytes(self.rfile.read(size))
        self.send_response(204)
        self.end_headers()

    def events(self):
        self.send_response(200)
        self.send_header('Content-Type', 'text/event-stream')
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        q = queue.Queue()
        with lock:
            clients.add(q)
        try:
            while True:
                self.wfile.write(('data: %s\n\n' % q.get()).encode())
                self.wfile.flush()
        except OSError:
            pass
        finally:
            with lock:
                clients.discard(q)

    def log_message(self, *args):
        pass


if __name__ == '__main__':
    threading.Thread(target=read_serial, daemon=True).start()
    print('Punch: http://localhost:%d/punch' % PORT, flush=True)
    ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()
