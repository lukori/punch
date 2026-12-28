"""Copy microbit/main.py (or another file) onto the micro:bit over USB serial.
Usage: python3 flash.py [file]      Stop server.py first; it uses the same port."""
import sys
import time
from pathlib import Path
import serial
from serial.tools import list_ports


def find_port():
    return next((p.device for p in list_ports.comports() if p.vid == 0x0D28), None)


def main():
    src = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).parent / 'microbit/main.py')
    data = src.read_bytes()
    compile(data, str(src), 'exec')
    port = find_port() or sys.exit('No micro:bit found on USB.')
    with serial.Serial(port, 115200, timeout=1, exclusive=True) as s:
        def until(mark, secs=5):
            buf, end = b'', time.time() + secs
            while mark not in buf:
                if time.time() > end:
                    sys.exit('micro:bit did not answer: %r' % buf)
                buf += s.read(1)
            return buf

        def run(code):
            s.write(code.encode() + b'\x04')
            out = until(b'\x04>')
            if not out.startswith(b'OK') or not out.endswith(b'\x04\x04>'):
                sys.exit('micro:bit error: %r' % out)
            return out[2:-3].decode()

        s.write(b'\x03\x03')
        time.sleep(.4)
        s.reset_input_buffer()
        s.write(b'\x01')
        until(b'CTRL-B to exit\r\n>')
        run("f=open('main.py','wb')")
        for i in range(0, len(data), 48):
            run('f.write(%r)' % data[i:i + 48])
        run('f.close()')
        size = int(run("import os\nprint(os.size('main.py'))"))
        if size != len(data):
            sys.exit('Size mismatch: %d of %d bytes' % (size, len(data)))
        s.write(b'\x02')
        time.sleep(.1)
        s.write(b'\x04')     # soft reboot: starts main.py
    print('Copied %s (%d bytes) to %s' % (src, size, port))


if __name__ == '__main__':
    main()
