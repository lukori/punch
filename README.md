# Punch

A hitting game that teaches rhythm. The opponent plays a rhythm, you hit it back on the pad.
As you keep time well, helps are removed (first the notes on screen, then the metronome),
until the rhythm is only in your head.

Run `python3 server.py`, then open
- http://localhost:8765/game - the game (`?debug` adds live numbers, tuning buttons and a log)
- http://localhost:8765 - hit monitor, for tuning the sensor

## Files
- `microbit/main.py` - runs on the micro:bit, sends raw motion. Load it with `python3 flash.py` (stop the server first).
- `hits.mjs` - decides what counts as a hit
- `input.mjs` - where hits come from (micro:bit, space bar). A microphone would be added here.
- `rhythm.mjs` - opponents, patterns and all fight rules, including the numbers below
- `fighters.mjs`, `sound.mjs`, `game.html` - drawing, sounds, screens
- `backup/original_main.py` - the Pirate Wars program that was on this micro:bit before

## Tuned numbers (each can be set in the address, e.g. `/game?debug&good=160&tempo=0.8`)
| Name | Default | Meaning |
|---|---|---|
| perfect / good | 90 / 200 ms (was 60 / 130, felt almost impossible) | how close to the exact moment a hit must be |
| tempo | 1 | speed of all fights |
| damage / penalty | 9 / 7 (penalty was 12) | per full bar, to the opponent / to you |
| counter | 2 (was 4) | cost of a hit where there is no note; without it, hitting non-stop always won |
| bodyPower | 700 | jolt needed for a hit (1000 = 1 g) |
| bodyLock | 260 ms (was 180, every hit counted twice) | ignored after a hit |

The warm-up measures how late your hits arrive and corrects for it, separately for each input.
During a fight a constant delay keeps being corrected, half of it after each round.
Opponents run at 66 / 76 / 86 BPM (was 75 / 86 / 96).
The last session's timing is saved in `logs/last.txt`.

# Portals (second game, experiment)

http://localhost:8765/space - a pixel, black-and-white flight between black holes, on the same controller.
The ship flies up to a hole and waits. A hit on the beat shoots it through; without hits it hovers in place.
Longer gaps in the rhythm mean longer flights with a loop or a spiral. Every 16 jumps in a row the universe
inverts, and after 16 the metronome fades out. Better playing brings new rhythms (`RHYTHMS` in `space/voyage.mjs`).

- `space/voyage.mjs` rhythm rules, `space/world.mjs` 3D world and pixel look, `space/index.html` page, side dots, sound
- `vendor/three.module.js` three.js r160, copied from the pencil-motion project so it works offline

Two looks: `/space` is the ink version (`space/ink.mjs`): brush strokes redrawn 9 times a second, holes that are
real 3D whirls joined by ink veins, a detailed fighter ship, and a camera that swings around between dives.
`/space-pixel` is the first pixel version (`space/world.mjs`, `space/pixel.html`), kept as it was.

`/space?debug` has tuning buttons. Defaults: bpm 84, good 200 ms, back 13 / far 40 (camera distance behind / from the side),
swing 95 (degrees around the ship), diveEvery 6 (holes between flying straight through one), spacing 56, softness 130 ms,
boil 9 (redraws per second), fringe 0.7 (red/cyan edge), flipEvery 16, quietAfter 16.
