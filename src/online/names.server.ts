// Which names may stand on the board (server only): no swearing or slurs, and none that was reset after a report.
import { DataSet, RegExpMatcher, englishDataset, englishRecommendedTransformers, parseRawPattern } from 'obscenity';
import { prisma } from '../db/prisma.server';

/** What the English list lacks; `|` is where a word begins or ends, so Nazim and Horatio stay welcome. */
const MORE = ['hitler', '|nazi|', '|kuk|', 'fitta', '|hora|', 'horunge', '|neger|', 'knulla'];

const words = new DataSet<{ originalWord: string }>().addAll(englishDataset);
for (const w of MORE) words.addPhrase((p) => p.setMetadata({ originalWord: w }).addPattern(parseRawPattern(w)));
const rude = new RegExpMatcher({ ...words.build(), ...englishRecommendedTransformers });

/** One line of visible text, at most 24 characters. */
export const cleanName = (raw: unknown): string =>
  Array.from(String(raw ?? '').normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim()).slice(0, 24).join('').trim();

/** `f u c k` and `f.u.c.k`, written together. */
const joined = (name: string): string => name.replace(/(?<![\p{L}\p{N}])([\p{L}\p{N}])[^\p{L}\p{N}]+(?=[\p{L}\p{N}](?![\p{L}\p{N}]))/gu, '$1');

export async function nameAllowed(name: string): Promise<boolean> {
  if (rude.hasMatch(name) || rude.hasMatch(joined(name))) return false;
  return !(await prisma.nameReport.findFirst({ where: { verdict: 'reset', name: { equals: name.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' } }, select: { id: true } }));
}

/** A name to start with, until the player picks one: "Driver 3f2a". */
export const starterName = (): string => `Driver ${Math.random().toString(16).slice(2, 6)}`;
