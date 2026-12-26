/**
 * Colours drawn in place of the rules' own. An enemy's `color` lives with its rules (and travels with the shards and
 * rings the sim throws), where changing it would make a new rules version; how it looks is decided here.
 */
const DRAWN: Record<string, string> = {
  '#8c3b4a': '#3f4fa3', // boss: cobalt
  '#9a7b55': '#e3a23c', // digger: amber
};
export const drawn = (hex: string): string => DRAWN[hex] ?? hex;
