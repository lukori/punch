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
