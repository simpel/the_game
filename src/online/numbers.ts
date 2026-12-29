// The numbers for the next season, set by devs on /numbers (core/balance.ts says what they are). The live season's never
// change: the tuner (server/worker.ts) starts the next one with what is saved here.
import { createServerFn } from '@tanstack/react-start';
import type { InputJsonObject } from '../generated/prisma/internal/prismaNamespace';
import { toBalance, type Balance } from '../core/balance';
import { prisma } from '../db/prisma.server';
import { seasonEnd } from '../server/tuner';
import { requireDev } from './requireDev.server';

export interface NumbersPlan {
  season: number;
  live: Balance;
  /** Saved for the next season; null: it keeps the live ones. */
  next: Balance | null;
  /** When the next season starts. */
  starts: string;
}

export const fetchNumbers = createServerFn({ method: 'GET' }).handler(async (): Promise<NumbersPlan | null> => {
  await requireDev();
  const [live, next] = await Promise.all([
    prisma.tune.findFirst({ where: { retiredAt: null }, orderBy: { id: 'desc' }, select: { id: true, balance: true, createdAt: true } }),
    prisma.balanceNext.findUnique({ where: { id: 1 } }),
  ]);
  return live && { season: live.id, live: toBalance(live.balance) ?? {}, next: next && toBalance(next.balance), starts: seasonEnd(live.createdAt).toISOString() };
});

/** Saves the next season's numbers; null drops what was saved, so it keeps the live ones. */
export const saveNumbers = createServerFn({ method: 'POST' })
  .validator((d: unknown) => {
    const raw = (d as { balance?: unknown })?.balance ?? null;
    const balance = raw === null ? null : toBalance(raw);
    if (raw !== null && !balance) throw new Error('A number is outside its bounds');
    return { balance };
  })
  .handler(async ({ data: { balance } }) => {
    await requireDev();
    if (!balance) await prisma.balanceNext.deleteMany();
    else {
      const row = { balance: balance as InputJsonObject, savedAt: new Date() };
      await prisma.balanceNext.upsert({ where: { id: 1 }, create: { id: 1, ...row }, update: row });
    }
    return { ok: true };
  });
