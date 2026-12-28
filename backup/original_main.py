# Pirate Wars - REMOTE micro:bit (Captain 2) - MicroPython for micro:bit v2
# -------------------------------------------------------------------------
# This micro:bit runs on batteries (no USB cable needed during play).
# It sends its tilt and button presses by radio to the HUB micro:bit
# (pirate_wars_hub.py), which is plugged into the computer.
# GROUP must match the hub.
#
# Display:  "2" = linked to the hub      "?" = no signal from the hub yet
# Controls: tilt forward = sail, tilt back = slow down, tilt left/right = steer,
#           A = fire left, B = fire right, touch the gold logo = recalibrate.

from microbit import *
import radio
import music

GROUP = 42            # must be the same number as in pirate_wars_hub.py
SOUND = True
SEND_EVERY_MS = 40

radio.config(group=GROUP, length=64, power=7, queue=8)
radio.on()

cx = 0
cy = 0
presses_a = 0
presses_b = 0
last_hub = -10000
restore_at = 0
idle_shown = None


def show_idle(force=False):
    global idle_shown
    want = "2" if running_time() - last_hub < 1500 else "?"
    if force or want != idle_shown:
        idle_shown = want
        display.show(want)


def flash(img, ms=200):
    global restore_at, idle_shown
    display.show(img)
    idle_shown = None
    restore_at = running_time() + ms


def tune(notes):
    if SOUND:
        music.play(notes, wait=False)


def calibrate():
    global cx, cy
    sleep(150)
    cx = accelerometer.get_x()
    cy = accelerometer.get_y()
    flash(Image.YES, 400)


def handle(cmd):
    if cmd == "H":
        flash(Image.SAD, 600)
        tune(["C3:1", "G2:3"])
    elif cmd == "M":
        flash(Image.HEART, 900)
        tune(["C5:1", "E5:1", "G5:1", "C6:3"])
    elif cmd == "S":
        flash(Image.SKULL, 2500)
        tune(music.WAWAWAWAA)
    elif cmd == "W":
        flash(Image.HAPPY, 2500)
        tune(music.POWER_UP)
    elif cmd == "G":
        flash(Image.YES, 500)
        tune(["G4:1", "C5:2"])


calibrate()
show_idle(True)
last_send = running_time()

while True:
    now = running_time()

    if button_a.was_pressed():
        presses_a = (presses_a + 1) % 256
        flash(Image.ARROW_W, 180)
    if button_b.was_pressed():
        presses_b = (presses_b + 1) % 256
        flash(Image.ARROW_E, 180)
    if pin_logo.is_touched():
        calibrate()

    if now - last_send >= SEND_EVERY_MS:
        last_send = now
        radio.send("P2,%d,%d,%d,%d" % (accelerometer.get_x() - cx, accelerometer.get_y() - cy,
                                       presses_a, presses_b))

    while True:
        try:
            msg = radio.receive()
        except Exception:
            msg = None
            continue
        if not msg:
            break
        if msg == "HB":
            last_hub = now
        elif msg.startswith("C:"):
            last_hub = now
            handle(msg[2:])

    if restore_at and now >= restore_at:
        restore_at = 0
        show_idle(True)
    elif not restore_at:
        show_idle()

    sleep(5)