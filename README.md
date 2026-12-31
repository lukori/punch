# Punch

A hitting game that teaches rhythm. The opponent plays a rhythm, you hit it back on the pad.
As you keep time well, helps are removed (first the notes on screen, then the metronome),
until the rhythm is only in your head.

Online, with keyboard or touch: https://lukori.github.io/punch/ (Punch) and https://lukori.github.io/portal/ (Portals, its own repository: edit here, then `python3 publish_portal.py` copies it to `../Portal`). In Chrome or Edge on a computer a button connects a micro:bit
by USB (Web Serial, `cable` in `input.mjs`). It must already run `microbit/main.py`, and `server.py` must be stopped: only one program
can hold the cable.

Run `python3 server.py`, then open
- http://localhost:8765/punch - the 3D ink fight: the rhythm line fades away as you hold the rhythm
- http://localhost:8765/game - the first 2D game, kept as it was (`?debug` adds live numbers, tuning buttons and a log)
- http://localhost:8765/monitor - hit monitor, for tuning the sensor

## Files
- `microbit/main.py` - runs on the micro:bit, sends raw motion. Load it with `python3 flash.py` (stop the server first).
- `hits.mjs` - decides what counts as a hit
- `input.mjs` - where hits come from (micro:bit, space bar, a finger on the screen: left / right half = left / right hand). A microphone would be added here.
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
| ECHO / EARLY / SHAKE (`hits.mjs`, `EchoGuard`) | 0.6 / 200 / 450 ms | one blow read twice: a micro:bit reading too soon to be the next note of the rhythm, or around a note already hit, is dropped: not a hit and not a mistake (`echo` in the log). Works in Punch and Portals. Keyboard and touch are not filtered. The micro:bit's own program did not change: it does not know the rhythm |

The warm-up measures how late your hits arrive and corrects for it, separately for each input.
During a fight a constant delay keeps being corrected, half of it after each round.
Opponents run at 66 / 76 / 86 BPM (was 75 / 86 / 96).
The last session's timing is saved in `logs/last.txt`.

# The 3D fight (`/punch`)

Everything is counted in bars. A rhythm starts with the whole line on screen for `learn` 4 clean bars, fades out over `fade` 2,
and stays away for `alone` 2. Then the rival shows a new rhythm for one bar (red drops, his blows) and the line is back.
Only clean bars count. The first miss brings the line back faintly, two in a row bring it back fully. The ticking always stays.
Every fight opens with a steady 4; three rhythms per rival (`RIVALS` in `fight/bout.mjs`). A fight takes about 60-90 seconds.
This is half of what it was, for showing the game to people. The long fights: learn 8, fade 4, alone 4, lights 0.6, heavy 0.7, finisher 1.7
(`/punch?learn=8&fade=4&alone=4&lights=0.6&heavy=0.7&finisher=1.7`, 2-3 minutes).
A win ends with K.O.: `knockout` in `index.html` draws it in brush strokes, `ko` in `fight/impact.mjs` is the announcer, a computed voice.
The K lands with the first syllable, the O with the second (`KO_SECOND`), and they stay until the next fight.

The last hit of a clean bar is heavy, of every second clean bar in a row a finisher. Hits count 1.5 times while the line fades
and double when it is gone. One missed hit: the rival strikes and you block. From the second miss in a row his blows land.
No words are shown, only a small play button. After a pause the interrupted bar is played again from its first beat.
The old call-and-answer training is at `/punch?lesson`. (Before: a hit on every beat, sound and dots dropping out every second
bar after 16 in a row; tag `checkpoint-both-games-good`.)

- `fight/lesson.mjs` training order, `fight/bout.mjs` fight rules and rivals (76 / 88 / 100 BPM)
- `fight/figure.mjs` skeleton, poses, faces and clothes; `fight/stage.mjs` arena, camera, freeze and rays; `index.html` page
- Moves follow the count: `COMBO` in `fight/stage.mjs`, two phrases of 8 with punches and kicks, heavy on 4, finisher on 8
- Motion: the player loads up before each note (`prepare`), only as far as the line is visible, so his body never gives the rhythm away.
  Blows carry on past their mark, hands come home before the body (`HOME`), kicks fold, feet stay planted and step, head and cloth follow late.
  Only the one who was hit trembles in the freeze. Light blows make a small flinch (`force` in `POWER`). Before this: tag `checkpoint-punch-new-look`
- Camera angles: `SHOTS` in `fight/stage.mjs`. A new angle every `shotBeats` 8, over `swing` 190 ms, right after a heavy hit.
  A missed beat switches to a low angle on the rival. In training the camera faces whoever is hitting. `angle` 1 scales all
  angles; `?angle=0.1` is almost the old side view
- Pause: the button in the corner or Escape. Resuming counts 4 beats in; the pause itself is never a miss
- The rhythm line stands in the middle of the screen in Punch (in Portals only in the line version), with the ring of "now" at half height and an empty line below
  (it was at x = 62 on the left, ring at the bottom). It shows 3.2 beats ahead (was 4)
- After changing `hits.mjs` or `input.mjs`, raise their `?v=` number (in `index.html`, `portal/index.html`, `input.mjs`). After changing a file in `fight/`, raise `?v=3` in `index.html`, `fight/stage.mjs` and `fight/figure.mjs` together, or browsers mix old and new files
- Two looks in `fight/look.mjs`, on the same figures and motion. The game opens in black and white (paper, ink, red); the small dot at the top right
  switches at any moment: red = go to color, black = go back (`stage.dress`, `?color=1` opens in color). `INKS` = the tones in ink.
  The color look is in the direction of Blue Eye Samurai: painted animation, flat colour in two tones, thin dark lines, a sky
  of flowing layers, warm behind the player and cold behind the rival. `COLORS` = every colour in light and shade, `SKIES` = a sky for each rival.
  The great blow turns to two shadows on red for a moment. Ink drops stay on the floor (up to 70). A device slower than about 40 fps gets a
  smaller picture by itself. `fringe` is 0.43 of its value in color. Portals keeps the ink look (only the brush strokes are shared, `space/ink.mjs`).
  Earlier looks: `checkpoint-punch-motion` (ink, new motion), `checkpoint-punch-new-look` (ink, old motion), `checkpoint-line-and-hollow-drops`

`/punch?debug` tuning: good 200 ms, learn 4, fade 2, alone 2 (bars), lights 1.2 (all light blows of a bar) / heavy 1.4 /
finisher 3.4 (damage out of 100), hurt 7, tempo 1, boil 10, fringe 0.7.

Sound: `fight/impact.mjs` builds every blow from layers (crack, slap, body, sub, old-arcade grit, tail), three takes of each,
computed once while the menu shows. Nothing is a recording. `volume` 0.9. The old simple blows are still in `sound.mjs` (2D game).

# Portals (second game, experiment)

http://localhost:8765/portal - a black-and-white flight between black holes, on the same controller.
The ship flies up to a hole and waits. A hit on the beat shoots it through; without hits it hovers in place.
Longer gaps in the rhythm mean longer flights with a loop or a spiral. Every 16 jumps in a row the universe
inverts, and after 16 the metronome fades out. Better playing brings new rhythms (`RHYTHMS` in `space/voyage.mjs`).

- `space/voyage.mjs` rhythm rules, `space/world.mjs` 3D world and pixel look, `portal/index.html` page, side dots, sound
- `vendor/three.module.js` three.js r160, copied from the pencil-motion project so it works offline

Two looks: `/portal` is the ink version (`space/ink.mjs`): brush strokes redrawn 9 times a second, holes that are
real 3D whirls joined by ink veins, a detailed fighter ship, and a camera that swings around between dives.
`/space-pixel` is the first pixel version (`space/world.mjs`, `space/pixel.html`), kept as it was.

Two hands (`space/duo.mjs`): the strokes at the top left (two = go to two hands, one = back to one hand) switch and start a new flight; one hand is the default. The right hand keeps
a steady 4 for ever, as small drops on the thin vein. The left starts on the 1 only, then 1 and 3, 2 and 4, then between the beats
(`LEFT`), moving on every `duoBars` 8 bars if the weaker hand hits 75%. Keys: F / J or the left / right arrows. The micro:bit cannot
tell hands apart, so one hit on the pad (or space) plays every hand that is due. The left hand has the thick vein. (`apart` 78 px, `minor` 0.6 belong to the line version.)

Two rhythms for two hands, chosen with the two dots at the bottom right (seen only with two hands; the ring marks the one in use; changing starts a new flight):
the right dot = the steady 4 above (`Duo`), the left dot = the hands take turns (`Turns`, `TURNS` in `space/duo.mjs`): one, one, two, where "two" is the other hand
alone. Five patterns of that kind, moving on every `duoBars` bars at 75%, back a step under 40%, and after the last one around again. The bass plays both hands here.

Two ways to see the rhythm, changed with the second button at the top, also in the middle of a flight (remembered; `?line=1` / `?line=0`):
- **Line**: the original timeline down the middle, no drops. Every hit is a jump, the camera changes sides. As it always was.
- **Drops** (default): every coming hit is a drop of ink on the vein, and the hit is the moment it touches the hole. Hits less than
  a beat apart, up to three, are one group: they all run into the same hole and only the last one jumps; the ones before make the
  hole gulp. The next group already waits on the next vein. The flight always goes to the right on the screen, seen from the side,
  with shorter dives, and on a tall phone the camera is further away. `flow` 18 (distance per beat, was 14), `drop` 1.2 (size, was 1).
  With two hands the right one has smaller, hollow drops (0.74 of the size, white heart 0.92).

Anchors: `checkpoint-portal-timeline` (only the line), `checkpoint-portal-drops` (first drops, a jump for every hit).

Music: `space/score.mjs`, an original piece in A minor played live on the game's beat. Five channels: bass (plays exactly the
rhythm to hit), drums, arpeggio, strings, melody. A new one joins every `channelEvery` 20 s of play (pauses do not count), at the
start of a bar. A hit plays a bell in the harmony of that bar. The ticking stops once the drums play. `volume` 0.9.

`/portal?debug` has tuning buttons. Defaults: bpm 84, good 200 ms, back 13 / far 40 (camera distance behind / from the side),
swing 95 (degrees around the ship), diveEvery 6 (holes between flying straight through one), spacing 56, softness 130 ms,
boil 9 (redraws per second), fringe 0.7 (red/cyan edge), flipEvery 16, quietAfter 16.

## Two micro:bits

The same `microbit/main.py` runs on both. The one on batteries sends its motion by radio (group 76, channel 42) to the one on the cable, which passes both to the computer: `A,...` = its own, `B,...` = the other one. Each has its own hit detector and echo guard (`input.mjs`), so both hands can hit together; the games do not tell right from left. One micro:bit alone works as before.

- Picture on the micro:bit: small square = alone, big square = hears the other one.
- A new micro:bit first needs MicroPython 2.1.2 (the official `micropython-microbit-v2.1.2.hex`, copied onto the MICROBIT drive; this erases what was on it). Then stop the server and run `python3 flash.py`.
- Measured 2026-12-30, 12 s side by side: about 49 samples a second from each, longest gap 30 ms.
