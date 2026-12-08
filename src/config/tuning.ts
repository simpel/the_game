// Gameplay and feel numbers in one place.

// camera
export const ZOOM_MAX = 120;
export const FIT_ZOOM_MAX = 56; // fitting the map never zooms in further than this
export const ZOOM_OUT_PAD = 4; // furthest zoom-out shows the map plus this many cells per side
export const CORNER_RADIUS_PX = 16; // soft corners on road and terrain, constant on screen

// map
export const START_ROAD = 12;
/** The simulation's fixed step (s): the same steps on every device, so a run replays exactly from its log. */
export const STEP = 1 / 60;
export const START_COINS = 8; // enough for four guns

// Waves
export const FIRST_BREAK = 0; // seconds before the first wave: none, wave 1 starts once the starting road has drawn out
export const WAVE_BREAK = 0; // seconds between waves: none, the next starts once new road has drawn out
export const WAVE_BASE = 6; // wave n has WAVE_BASE + WAVE_GROWTH * n enemies (swarm followers on top)
export const WAVE_GROWTH = 2;
export const BOSS_EVERY = 10; // every 10th wave brings a boss
// The curve is a sawtooth: a rush every RUSH_EVERY waves (not on boss waves), a breather after a rush or boss.
export const RUSH_EVERY = 5;
export const RUSH_SIZE = 1.3; // a rush has this many times the enemies…
export const RUSH_SHARE = 0.7; // …and this share of them are its theme type
export const BREATHER_SIZE = 0.85; // a breather has fewer enemies…
export const BREATHER_HP = 0.8; // …and softer ones
// Playing well pays: a wave with nothing reaching the house, and calling a wave before the break ends.
export const CLEAN_BONUS = 1;
export const EARLY_EVERY = 3; // sending a wave in a break promises +1 coin per this many seconds of break left…
// Stacking waves (sending one on top of a running wave) multiplies the pay of every wave on the map once all are
// cleared: ×(1 + STACK_MULT per extra wave), at most STACK_CAP. Nothing is paid until then (lost if you fall).
export const STACK_MULT = 0.25;
export const STACK_CAP = 2;
export const DEPOT_CLEAR = 3.5; // no building this close to the depot
export const BUILD_REACH = 3; // towers go at most this many cells from the road (or a dug tunnel)
export const TERRAIN_CLEAR = 6; // terrain keeps this far from the depot
export const REGION = 22; // terrain regions (cells); at most one object each
export const OBJECT_CHANCE = 0.55; // of these: 30% lakes, 30% mountains, 40% grass

// road
export const ROAD_WIDTH = 0.82; // edge to edge
export const ROAD_SURFACE = 0.64; // the light surface inside the edge
export const ROAD_BORDER = (ROAD_WIDTH - ROAD_SURFACE) / 2; // one side's dark edge

// home base: a square house 1.5 road widths across
/** Centre to the house's outer edge (half its width). */
export const DEPOT_RADIUS = (2.2 * ROAD_WIDTH) / 2; // the house: room for four floors that step in clearly
export const LIVES = 100; // the house's health at the start; the floors show it (all standing at this or more)
export const HIT_SCALE = 10; // an enemy's `damage` counts this many times at the house, × its health share (a wounded enemy hits softer)
export const HEALTH_UP = 10; // the house's health upgrade adds this much, with no ceiling…
export const HEAL_COST = 2; // …for this many coins (each one after costs one more)
export const UPGRADE_GROWTH = 1.7; // each upgrade a tower already has multiplies the next one's price by this: exponential
export const WALL_PER_LEVEL = 60; // wall points each Walls level adds
export const WALL_HIT = 4; // wall points a hit takes per point of the enemy's `damage`, × its health share (a full grunt: 4, so 15 per level)
export const WALL_LEAK = 0.25; // share of a hit the house still takes while the wall stands
export const WALL_GAP = 0.85; // cells between the house and its wall (room for the wall's shadow); enemies stop at the wall
export const ALARM_AT = 0.4; // below this share of lives left, the base sounds an alarm that speeds up as lives drop

// towers under fire: gunners take health; a broken tower holds fire until repaired
export const TOWER_HP = 6;
export const GUNNER_HIT = 1; // health a gunner's shot takes
export const REPAIR_PER_COIN = 3; // repairing a tower costs a coin per this much missing health (rounded up)

// enemies
export const ENTRY_HIDDEN = 0.5; // enemies spawn this far past the road's end and slide out from under it
export const TURN_RATE = 9; // rad/s an enemy's heading follows its path

// sonic bomb (house menu): one shockwave from the house that wipes every enemy on the map
export const SONIC_COST = 20;
export const SONIC_LEAD = 0.75; // seconds from the tap to the blast: the view zooms out to the whole map first
export const SONIC_TIME = 1.3; // seconds for the front to reach the far edge of the map

// road shape: long straight runs, few turns
export const ROAD_MIN_RUN = 5; // straight cells before the road may turn
export const ROAD_STRAIGHT = 0.75; // after that, chance per cell it keeps going straight

// diggers
export const DIG_MIN_ROAD = 30; // diggers only show up once the road is this long
export const DIG_RATE = 1.6; // cells per second per digging digger
export const DIG_ARMOR = 0.5; // damage taken while digging
export const DIG_IDLE = 10; // seconds unworked (and no digger alive) before a tunnel caves in
// gates: placed on a dug tunnel cell; only diggers pound them down, everything else turns back to the road
export const GATE_HP = 3; // steps a new gate has; a digger knocks off one per GATE_POUND seconds
export const GATE_HP_UP = 3; // steps each Armor level adds (and fills)
export const GATE_GAP = 2; // gates stand at least this far apart (cells, centre to centre), so walls and posts never clash
export const GATE_POUND = 2; // seconds a digger pounds a gate to knock off one step (it stands still meanwhile: the gate's guns can kill it)
export const GATE_STOP = 0.45; // enemies stop this far (cells, along the tunnel) short of a gate
export const SHORTCUT_SHARE = 0.5; // share of digs that cut a shortcut between stretches of road instead of heading for the house
export const SHORTCUT_EXIT = 4; // a shortcut comes back out on the road at least this many cells from the house
export const TUNNEL_KEEP = 2.25; // no tunnel cell this close to the house's centre: tunnels toward it come out on the road just outside its wall
export const TUNNEL_TURN = 3; // a turn in a tunnel costs as much as this many extra cells: long straight runs, few turns
export const ROAD_UNDER = 4; // a tunnel cell under the road costs this many extra cells: it crosses roads, never follows them
export const THREAT_COST = 3; // one tower-covered cell is worth this many extra cells of tunnel

// input
export const TAP_PX = 24; // finger radius
export const DRAG_LIFT = 56; // the dragged tower floats this far above the finger
