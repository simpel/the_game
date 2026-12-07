# Game code notes

## Layers

Dependencies point down this list; nothing in `core`, `world`, `towers`, `enemies` or `sim` touches the DOM.

| Folder | Holds |
|---|---|
| `core/` | `state.ts` (the one state object `S`, `resetState`), `types.ts`, `events.ts` (sim → UI), `storage.ts`, `util.ts` |
| `config/` | `palette.ts` (colours), `tuning.ts` (every gameplay/feel number) |
| `geometry/` | pure polyline and marching-squares helpers |
| `world/` | `road.ts` (growth, positions), `terrain.ts` (lakes, mountains, grass), `buildSpots.ts` |
| `towers/` | registry `index.ts`, one folder per type exporting a `TowerDef`; `stats`, `placement`, `upgrades`, `branches`, `targeting` |
| `enemies/` | registry `index.ts`, one folder per type exporting an `EnemyDef`; `spawn`, `movement`, `lifecycle`, `damage`; diggers' tunnels in `digger/tunnels.ts` |
| `sim/` | `update.ts` (`step`, `tickAlways`), `waves.ts` (break → wave), `progression.ts` (wave reward), `combat.ts`, `effects.ts` |
| `render/` | `canvas`, `camera`, `draw.ts` (frame order), one file per thing drawn |
| `ui/` | DOM: `hud` (refreshes on `changed`), `popover`, `tray`, `overlay`, `devMenu`, `view.ts` (pick, drag, edit mode) |
| `input/` | `pointer` (canvas gestures), `drag` (towers), `modes` (overview ⇄ edit), `keyboard` |
| `online/` | Supabase client, account sheet, leaderboard |
| `audio/` | synthesized sound (Web Audio, no files): `engine.ts` (context, limiter, mute, throttle), `sounds.ts` (one recipe per moment), `index.ts` (event → sound) |
| `app/game.ts` | `newGame`, game over, frame loop, `window.game` dev handle |

## Adding a type

- Tower: new folder `towers/<type>/index.ts` exporting a `TowerDef` (`act` runs when it may fire), add it to `TOWERS` and `TOWER_ORDER`, add the type to `TowerType`, and a `.sh.<shape>` swatch in `style.css` if the shape is new.
- Enemy: new folder `enemies/<type>/index.ts` exporting an `EnemyDef` (`shape`, optional `intro`, hooks like `beforeMove`, `onDeath`), add it to `ENEMIES` and `EnemyType`.

## Coordinates

- World units are road cells; the depot is at (0,0). Cell keys are `key(x, y)` = `"x,y"`.
- `cam` = { x, y, z } (z = pixels per cell). Sizes fixed on screen are divided by `cam.z` (the 16px `CORNER_RADIUS_PX`).

## Simulation

- `S` is reassigned by `resetState()`; import it, never copy it.
- The sim emits `changed`, `banner`, `depotHit`, `gameOver`, plus sound moments (`fire`, `kill`, `impact`, `placed`, `goal`, `dug`, …) in `core/events.ts`; the UI and audio listen. A tower counts as having fired when `act` raised its cooldown, so new tower types get a `fire` event for free (give them a recipe in `audio/sounds.ts` `fireSounds`).
- `app/game.ts` freezes `step` while the account sheet or popover is open, a tower is dragged, or paused. `tickAlways` (road drawing out, effects) still runs.
- Two clocks: `S.time` stops with the simulation; `S.clock` always runs. Build feedback that must play while paused (tower pop-ins, the range ring after placing) uses `S.clock`.

## Waves and coins

- `S.waveState` is `'break'` or `'wave'`. A break runs `WAVE_BREAK` s (first one `FIRST_BREAK`) once new road has drawn out; N starts the wave early.
- Wave `n` spawns `WAVE_BASE + WAVE_GROWTH·n` enemies (`S.toSpawn`), plus anything in `S.queue` (swarm followers, a boss every `BOSS_EVERY`th wave, and one of each type unlocked this wave). `enemiesLeft()` drives the HUD ring.
- `S.tier` = waves cleared: it sets `difficulty()` and which types join (`intro.tier`).
- Cleared wave → `waveCleared()` pays `waveCoins(n)` coins and grows the road; a banner says what you got. No pick.
- Coins are the only currency. Towers: dragged out of the tray, `placeTower` charges `cost`. Upgrades (towers and the house): `upgradeCost` = branch level + 1. Heal (house only, `healDepot`): `HEAL_LIVES` back for `HEAL_COST`, never past max lives. Every price shows as the same gold badge, grey when you can't afford it.
- `t.spent` counts everything paid for a tower; selling gives back half.

## Tower and house menu

- Tapping a tower or the house opens its menu; from the overview the same tap also zooms into edit mode. In edit mode the camera centres on it. The menu (`ui/popover.ts`): icon buttons on an arc to its right (left if that runs off screen), each with a `.lbl`-style label and a price badge. Selling is in the menu (its badge, bottom left, shows the coins back); there is no delete mode.
- On open, one timeline (`motion.menuIn`): discs stagger out, then icons, then price badges, labels last.
- Buttons sit on the arc via `left`/`top`, never `translate`: GSAP owns their transform and would absorb a translate, doubling the offset mid-animation. The arc is placed where the camera is heading (`cameraGoal`), so it doesn't chase the camera while it centres.
- `setParts` rebuilds a button only when its icon, label or badge presence changes; prices update in place, so a coin change mid-entrance doesn't flicker.
- The house shows no lives number; its floors show the damage.
- Walls: each level adds `WALL_PER_LEVEL` wall points (`S.wall`/`S.wallMax`) and rebuilds the wall. While it stands, enemies stop at it (`DEPOT_RADIUS + WALL_GAP`): each hit takes the wall one step lower, the house only `WALL_LEAK` of it, with no shake. Heal also repairs `WALL_REPAIR` of the wall.
- The wall is drawn with the ground (`drawDepotWalls`, before the shadow layer), so the house's shadow falls across it; its own shadow goes on the shared layer (`castRingShadow`), so overlapping shadows don't darken twice.
- Drawn by `drawDepotWalls`: a ring round the house's hull, closed over the road, taller and thicker per level, battlements at level 3. It stays whole and sinks a step per hit (height = `wall / wallMax`, eased); battlements only at full height.
- House upgrades build themselves up instead of a progress bar (`building(b)` = job progress, `stage()` splits it into steps): walls rise course by course to the next level, battlements last; the gun is raised base → head → barrel (a later level pulls the barrel in, swells the head, runs it out again); the slow zone just grows to its next size. The slow zone is a fill, no border.
- The gun has its own spot in each house plan (`SHAPES[].gun`, on the ground floor's roof, well in from the edges); the house is turned so that spot faces the road, and the upper floors shrink if they'd stand over it on screen (`gunFits`).
- The gun is built like a tower (`drawGun`): a dark stack of round floors, one per level and a bit wider each level, with a light eye turned to its target, on a flat light pad. Shots start at its edge (`guardBarrel`).
- The house has four floors (`look.floors`) and tears down as lives drop (`render/depot.ts` `standing`): each floor breaks in three steps, top floor first, twelve steps in all; the ground floor keeps its last third. Render-only; heal builds it back.

## Road

- `growRoad(n)`: self-avoiding DFS; never crosses itself, avoids terrain, keeps `MIN_RUN` straight cells before a turn (calm, geometric).
- Turns are cut at 45°: `roadPos(d)` and `roadOutline(D)` share that geometry, so enemies walk the drawn road.
- Drawn as one polygon (`widen` + `addRoundedPolygon`) so every corner gets the same soft radius.
- New road animates out (`S.drawnLength`) before enemies spawn from its end.

## Enemies

- `e.dist` counts cells from the depot along the road (falls as they advance); `e.remaining` is cells left whichever way they go.
- `placeOnPath` eases `e.angle` toward the path heading at `TURN_RATE`, so bodies turn through corners.
- Finished tunnels split traffic: other enemies alternate between tunnel and road.

## Terrain

- Half-cell grid. The world is split into `REGION`-cell regions; some hold one lake, mountain or grass area (1–2 discs, heavy-tailed size, some very big), kept off the region border so objects never touch.
- Levels 1–3 from disc depth: lakes shallow→deep, mountains base→ridge→snow, grass meadow→woods. Thin spurs are dropped.
- `terrainAt(x, y)` is the cell-level answer for blocking terrain ('lake' | 'mtn' | 0); grass is only a look and never blocks. Road avoids lakes and mountains; diggers tunnel through mountains, not lakes; nothing is built on either.
- Drawn from marching-squares outlines (straight or 45° sides, soft corners), cached per object.

## Diggers and quakes

- `planDig` picks the tunnel from road index `entry` to `exit` (0 = into the depot) that skips the most tower coverage (`threatMap`, weighted by each tower's `threat`). `route` is Dijkstra around coverage.
- All diggers work the one active dig and take `DIG_ARMOR` damage while digging. A dig left unworked for `DIG_IDLE` s with no digger alive caves in.
- A tower placed on a planned cell re-routes the dig (`rerouteAround`), and is refused if no route is left.
- Quake towers (`towers/quake`) call `collapseTunnelsNear`: dug cells in range cave in, and the tunnel past them is lost.

## Sound

- Audio starts on the first tap or key (browser rule). Mute (button or M) is saved in localStorage.
- Sounds come from sim events, so they stop with the simulation. `allow(name, gap)` throttles each sound; notes come from one pentatonic scale so overlaps stay pleasant.

## Style

- Readable names, one concern per file, comments explain why.
- TypeScript is loose for now (`noImplicitAny` and `strictNullChecks` off).
