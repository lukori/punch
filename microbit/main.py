# Punch - sends raw hit measurements to the computer. hits.mjs decides what is a hit.
#   E,<pin>,<level>,<ms>,<edges>   tilt sensor moved: time of the first change, and how
#                                  many changes followed within WINDOW_MS (the ball rattles)
#   A,<ms>,<x>,<y>,<z>             the micro:bit's own motion sensor, every 20 ms (1000 = 1 g)
# Any number of tilt sensors can be connected; each pin is reported separately.
from microbit import *

WINDOW_MS = 15
PINS = [(n, p) for n, p in (
    ('P0', pin0), ('P1', pin1), ('P2', pin2), ('P8', pin8), ('P12', pin12),
    ('P13', pin13), ('P14', pin14), ('P15', pin15), ('P16', pin16))]

accelerometer.set_range(8)
for n, p in PINS:
    p.read_digital()
    p.set_pull(p.PULL_UP)
sleep(50)
display.show(Image.SQUARE_SMALL)

level = [p.read_digital() for n, p in PINS]
first = [0] * len(PINS)
edges = [0] * len(PINS)
sample = None
sample_at = 0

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
