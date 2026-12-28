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
export const FIRST_BREAK = 2; // seconds before the first wave (once the starting road has drawn out): time to look around
// Waves overlap: the next one starts a pause after the last enemy of the one before is on the road (not once it
// is beaten). The pause grows with the road, since a longer road takes longer to walk: base + per cell, capped.
export const WAVE_PAUSE_BASE = 3;
export const WAVE_PAUSE_PER_CELL = 0.12;
export const WAVE_PAUSE_MIN = 4;
export const WAVE_PAUSE_MAX = 18;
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
export const EARLY_EVERY = 3; // sending a wave early promises +1 coin per this many seconds of countdown skipped
export const DEPOT_CLEAR = 3.5; // no building this close to the depot
export const ROAD_KEEP = 3; // the road leaves the house straight across this many cells and never comes back into them: they hold its wall and yard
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
export const UPGRADE_GROWTH = 1.7; // each level a branch already has multiplies its next one's price by this (branches don't affect each other): exponential
export const MISSILE_DAMAGE = 4; // a missile's damage at the first Missiles level, × the live tuning's `guard` knob…
export const MISSILE_GROWTH = 0.6; // …and the share each level after adds, × the same knob (compounding)
export const WALL_PER_LEVEL = 3; // wall steps each Walls level adds; a hit takes one step × the enemy's health share
export const WALL_GAP = 0.85; // cells between the house and its wall (room for the wall's shadow); enemies stop at the wall

// towers under fire: gunners take health; a broken tower holds fire until repaired
export const TOWER_HP = 6;
export const GUNNER_HIT = 1; // health a gunner's shot takes
export const REPAIR_PER_COIN = 3; // repairing a tower costs a coin per this much missing health (rounded up)

// helicopter base: launched by hand, flies up the road (at a boss first), comes home to rearm; gunners can shoot it down
export const HELIPAD_COST = 12; // the first Helipad level: pad and helicopter (later levels climb like any house upgrade)
export const HELI_HEIGHT = 0.9; // cells it flies above the ground (drawn up the screen; its shadow falls that far down-right)
export const HELI_SPEED = 3.2; // cells per second
export const HELI_LIFT = 0.8; // seconds to lift off or land
export const HELI_AMMO = 36; // shots per flight…
export const HELI_AMMO_UP = 10; // …and this many more per Velocity level
export const HELI_FUEL = 24; // seconds it can stay out before it must fly home
export const HELI_HP = 6; // health in the air (a gunner's shot takes GUNNER_HIT)…
export const HELI_HP_UP = 4; // …and this much more per Armor level
export const HELI_LAUNCH = 3; // coins every launch costs
export const HELI_REARM = 10; // seconds on the pad after landing before it can fly again
export const HELI_REBUILD = 4; // coins to build a new one after a crash…
export const HELI_BUILD_TIME = 16; // …which takes this long

// enemies
export const ENTRY_HIDDEN = 0.5; // enemies spawn this far past the road's end and slide out from under it
export const TURN_RATE = 9; // rad/s an enemy's heading follows its path

// sonic bomb (house menu): one shockwave from the house that wipes every enemy on the map
export const SONIC_WAVES = 5; // its price: what this many waves pay right now, so it stays expensive as income grows…
export const SONIC_COST = 40; // …and never less than this
export const SONIC_LEAD = 0.75; // seconds from the tap to the blast: the view zooms out to the whole map first
export const SONIC_TIME = 1.3; // seconds for the front to reach the far edge of the map

// road shape: long straight runs, few turns
export const ROAD_MIN_RUN = 5; // straight cells before the road may turn
export const ROAD_STRAIGHT = 0.75; // after that, chance per cell it keeps going straight

// diggers
export const DIG_MIN_ROAD = 30; // diggers only show up once the road is this long
export const DIG_RATE = 1.6; // cells per second per digging digger
export const DIG_ARMOR = 0.5; // damage taken while digging
// gates: placed on a dug tunnel cell; only diggers pound them down, everything else turns back to the road
export const GATE_HP = 10; // steps a new gate has; a digger knocks off one per GATE_POUND seconds
export const GATE_HP_UP = 10; // steps each Armor level adds (and fills)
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
