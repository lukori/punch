# Punch - sends raw hit measurements to the computer. hits.mjs decides what is a hit.
#   E,<pin>,<level>,<ms>,<edges>   tilt sensor moved: time of the first change, and how
#                                  many changes followed within WINDOW_MS (the ball rattles)
#   A,<ms>,<x>,<y>,<z>             the micro:bit's own motion sensor, every 20 ms (1000 = 1 g)
#   B,<ms>,<x>,<y>,<z>             the same from the other micro:bit, which came by radio
# The same program runs on both micro:bits. The one on batteries is heard through the one on the cable.
# Picture: small square = running alone, big square = hears the other one.
# Any number of tilt sensors can be connected; each pin is reported separately.
from microbit import *
import radio
import struct

WINDOW_MS = 15
MARK = b'P'              # our messages start with this, others are ignored
LINK_MS = 1000           # silence after which the other micro:bit counts as gone
PINS = [(n, p) for n, p in (
    ('P0', pin0), ('P1', pin1), ('P2', pin2), ('P8', pin8), ('P12', pin12),
    ('P13', pin13), ('P14', pin14), ('P15', pin15), ('P16', pin16))]

accelerometer.set_range(8)
for n, p in PINS:
    p.read_digital()
    p.set_pull(p.PULL_UP)
sleep(50)
display.show(Image.SQUARE_SMALL)
radio.config(group=76, channel=42, power=6, length=32, queue=8)
radio.on()

level = [p.read_digital() for n, p in PINS]
first = [0] * len(PINS)
edges = [0] * len(PINS)
sample = None
sample_at = 0
last3 = []               # every message carries the last three samples, so a lost message loses nothing
far_ms = -1              # the other one's clock at its newest sample
heard_at = -LINK_MS
linked = False

while True:
    now = running_time()
    for i in range(len(PINS)):
        v = PINS[i][1].read_digital()
        if v != level[i]:
            level[i] = v
            if not edges[i]:
                first[i] = now
            edges[i] += 1
        if edges[i] and now - first[i] >= WINDOW_MS:
            print('E,%s,%d,%d,%d' % (PINS[i][0], level[i], first[i], edges[i]))
            edges[i] = 0
    v = accelerometer.get_values()
    # Send unchanged values too (every 25 ms), so the computer knows we are alive.
    if v != sample or now - sample_at >= 25:
        sample = v
        sample_at = now
        print('A,%d,%d,%d,%d' % (now, v[0], v[1], v[2]))
        last3 = last3[-2:] + [struct.pack('<Ihhh', now, v[0], v[1], v[2])]
        radio.send_bytes(MARK + b''.join(last3))
    m = radio.receive_bytes()
    while m:
        if m[:1] == MARK and len(m) % 10 == 1:
            heard_at = now
            for i in range(1, len(m), 10):
                s = struct.unpack('<Ihhh', m[i:i + 10])
                if s[0] > far_ms or s[0] < far_ms - 1000:       # new, or the other one restarted
                    far_ms = s[0]
                    print('B,%d,%d,%d,%d' % s)
        m = radio.receive_bytes()
    if linked != (now - heard_at < LINK_MS):
        linked = not linked
        display.show(Image.SQUARE if linked else Image.SQUARE_SMALL)
