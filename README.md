# Punch

A hitting game that teaches rhythm. The opponent plays a rhythm, you hit it back on the pad.
As you keep time well, helps are removed (first the notes on screen, then the metronome),
until the rhythm is only in your head.

Run `python3 server.py`, then open
- http://localhost:8765/fight - the 3D ink fight: training, then a real fight on a steady 4
- http://localhost:8765/game - the first 2D game, kept as it was (`?debug` adds live numbers, tuning buttons and a log)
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

# The 3D fight (`/fight`)

Training is six rounds of call and answer: steady 4, then bars with a silence, then steady 4 again.
The fight is one hit on every beat. Every 4th in a row is heavy, every 8th a finisher. One missed beat: the rival
strikes and you block. From the second miss in a row his blows land. The first hit back on the beat already punches.
No words are shown during play. After 16 in a row the sound and dots drop out for every second bar, and hits there count double.

- `fight/lesson.mjs` training order, `fight/bout.mjs` fight rules and rivals (76 / 88 / 100 BPM)
- `fight/figure.mjs` skeleton, poses, faces and clothes; `fight/stage.mjs` arena, camera, freeze and rays; `fight/index.html` page
- Moves follow the count: `COMBO` in `fight/stage.mjs`, two phrases of 8 with punches and kicks, heavy on 4, finisher on 8
- Camera angles: `SHOTS` in `fight/stage.mjs`. A new angle every `shotBeats` 8, over `swing` 190 ms, right after a heavy hit.
  A missed beat switches to a low angle on the rival. In training the camera faces whoever is hitting. `angle` 1 scales all
  angles; `?angle=0.1` is almost the old side view
- Pause: the button in the corner or Escape. Resuming counts 4 beats in; the pause itself is never a miss
- The rhythm line stands in the middle of the screen in both games, with the ring of "now" at half height and an empty line below
  (it was at x = 62 on the left, ring at the bottom). It shows 3.2 beats ahead (was 4)
- The ink shader is shared with Portals (`space/ink.mjs`)

`/fight?debug` tuning: good 200 ms, light 0.6 / heavy 1.6 / finisher 3.6 (damage out of 100), hurt 7, soloAfter 16,
tempo 1, boil 10, fringe 0.7.

Sound: `fight/impact.mjs` builds every blow from layers (crack, slap, body, sub, old-arcade grit, tail), three takes of each,
computed once while the menu shows. Nothing is a recording. `volume` 0.9. The old simple blows are still in `sound.mjs` (2D game).

# Portals (second game, experiment)

http://localhost:8765/space - a black-and-white flight between black holes, on the same controller.
The ship flies up to a hole and waits. A hit on the beat shoots it through; without hits it hovers in place.
Longer gaps in the rhythm mean longer flights with a loop or a spiral. Every 16 jumps in a row the universe
inverts, and after 16 the metronome fades out. Better playing brings new rhythms (`RHYTHMS` in `space/voyage.mjs`).

- `space/voyage.mjs` rhythm rules, `space/world.mjs` 3D world and pixel look, `space/index.html` page, side dots, sound
- `vendor/three.module.js` three.js r160, copied from the pencil-motion project so it works offline

Two looks: `/space` is the ink version (`space/ink.mjs`): brush strokes redrawn 9 times a second, holes that are
real 3D whirls joined by ink veins, a detailed fighter ship, and a camera that swings around between dives.
`/space-pixel` is the first pixel version (`space/world.mjs`, `space/pixel.html`), kept as it was.

Music: `space/score.mjs`, an original piece in A minor played live on the game's beat. Five channels: bass (plays exactly the
rhythm to hit), drums, arpeggio, strings, melody. A new one joins every `channelEvery` 20 s of play (pauses do not count), at the
start of a bar. A hit plays a bell in the harmony of that bar. The ticking stops once the drums play. `volume` 0.9.

`/space?debug` has tuning buttons. Defaults: bpm 84, good 200 ms, back 13 / far 40 (camera distance behind / from the side),
swing 95 (degrees around the ship), diveEvery 6 (holes between flying straight through one), spacing 56, softness 130 ms,
boil 9 (redraws per second), fringe 0.7 (red/cyan edge), flipEvery 16, quietAfter 16.
