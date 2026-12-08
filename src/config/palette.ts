export const PALETTE = {
  ground: '#efe9df',
  road: '#fbfaf7',
  roadEdge: '#d9d0c1',
  ink: '#3a3a40',
  muted: '#a39a8f',
  buildDot: '#cdc3b2',
  danger: '#e05a47',
  dirt: '#b8a688',
  tunnelEdge: '#cdbd9f',
  tunnelFill: '#e6dac4',
  goal: '#8fc39a',
  goalReady: '#5aa469',
  slow: '#4a90b8', // the house's slow zone
};

/** Terrain colours per level, outermost first. */
export const TERRAIN_COLORS = {
  lake: ['#c9dce1', '#b3cdd5', '#9dbec8'],
  mtn: ['#d9cfc0', '#c6b9a6', '#fbfaf7'],
  grass: ['#dbe3c4', '#cbd8ae', '#b8cc98'], // meadow, deeper green, woods
} as const;
