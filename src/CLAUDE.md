# Game code notes

## Layers

Dependencies point down this list; nothing in `core`, `world`, `towers`, `enemies` or `sim` touches the DOM.

| Folder | Holds |
|---|---|
| `core/` | `state.ts` (the one state object `S`, `resetState`), `types.ts`, `events.ts` (sim → UI), `storage.ts`, `util.ts` |
| `config/` | `palette.ts` (colours), `tuning.ts` (every gameplay/feel number) |
| `geometry/` | pure polyline and marching-squares helpers |
| `world/` | `road.ts` (growth, positions), `terrain.ts` (lakes, mountains), `buildSpots.ts` |
| `towers/` | registry `index.ts`, one folder per type exporting a `TowerDef`; `stats`, `placement`, `upgrades`, `branches`, `targeting` |
| `enemies/` | registry `index.ts`, one folder per type exporting an `EnemyDef`; `spawn`, `movement`, `lifecycle`, `damage`; diggers' tunnels in `digger/tunnels.ts` |
| `sim/` | `update.ts` (`step`, `tickAlways`), `combat.ts`, `progression.ts` (goals, offers), `effects.ts` |
| `render/` | `canvas`, `camera`, `draw.ts` (frame order), one file per thing drawn |
| `ui/` | DOM: `hud` (refreshes on `changed`), `shop`, `popover`, `tray`, `overlay`, `devMenu`, `view.ts` (pick, drag, edit mode) |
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
- `app/game.ts` freezes `step` while the shop, account sheet or popover is open, a tower is dragged, or paused. `tickAlways` (road drawing out, effects) still runs.
- Two clocks: `S.time` stops with the simulation; `S.clock` always runs. Build feedback that must play while paused (tower pop-ins, the range ring after placing) uses `S.clock`.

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

- Half-cell grid. The world is split into `REGION`-cell regions; some hold one lake or mountain (1–2 discs, heavy-tailed size, some very big), kept off the region border so objects never touch.
- Levels 1–3 from disc depth: lakes shallow→deep, mountains base→ridge→snow. Thin spurs are dropped.
- `terrainAt(x, y)` is the cell-level answer ('lake' | 'mtn' | 0). Road avoids both; diggers tunnel through mountains, not lakes; nothing is built on either.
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
