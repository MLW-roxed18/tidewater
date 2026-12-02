# Tidewater

**Version 3.0** · A 2D platformer made with Phaser 3. The player pulls plugs to raise or lower the water, and uses the water to get past walls, pits and spikes. A cat has run into the storm drain, and the player follows it through four levels.

Play it here (Chrome, desktop): https://tidewater-r.vercel.app/

## Levels
- **Tutorial:** four short practice zones with signs (move, crates, floor spikes, plugs, water-level gates, dash and a harmless shark). Failed attempts are not counted here.
- **Level 1:** pull the plugs, swim the flooded tunnel and follow the cat.
- **Level 2:** five sections of crate parkour, sea mines, a falling gate, a water surge, a timed plug and a plug sequence.
- **Level 3:** eleven sections: crate parkour with bonus gems, a timed plug and linked plugs, then the shark zone. Dash past the shark, hide on crates, climb the tower and bring the cat home.

Each level unlocks after clearing the previous one.

## Controls
- Move: arrow keys or A / D
- Jump: up, W or space
- Pull a plug: E (or down / S)
- Dash (Level 3 and Tutorial, underwater only): X, Z, K, L, C or Shift. Gamepad: RB, RT, LB or LT. Touch: the wave button.
- Push a crate: walk into it
- Restart: R
- Settings: gear button or Esc. There you can turn on a timer and the hitboxes.
- Gamepad (Xbox or PlayStation): stick or D-pad to move, A to jump, X or B to pull a plug, Y to restart.

## Run it on your computer
Open a terminal in this folder and run `npx serve .`, then open the address it shows.
(`python3 -m http.server 8000` also works.)

## Edit the levels
- The maps are in `level.js`. They are text maps, and the symbols are explained at the top of the file. Change a row, save, and reload the page.
- Physics (gravity, jump, speed, coyote time) are constants at the top of `game.js`.
- The water speed is in `water.js`.

## Files
- `index.html`: the page and menus
- `level.js`: the level maps and the Tutorial signs
- `game.js`: the game code
- `water.js`: the water simulation
- `sprites.js`: the character drawings
- `vendor/`: Phaser
- `HISTORIAL.md`: change log, grouped by version (v1.0, v2.0, v3.0)

## Data
Gameplay events (plug pulls, deaths, gems, goals, ratings) are saved in the browser and sent to a Supabase table, each one with the game version, to compare versions. No personal data is collected.

## Credits
- Developer: Alan Israel Salazar Lua. Made for the Video Game Design class of Jose Luis David Bonilla Carranza (CUCEI, Universidad de Guadalajara).
- Art: pixel-art sprite sheet generated with Easy-Peasy.AI (CC BY 4.0). The player character and its movement were generated with Gemini from that sheet, and the run cycle and enemy sprites were finished with AI from my design drafts.
- Code: written with an AI assistant (Phaser 3) from my design decisions. Game design, maps, hazard placement and physics values are mine.
- Engine: [Phaser 3](https://phaser.io/) (in `vendor/`).
