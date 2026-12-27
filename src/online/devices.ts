// Phones that asked to be told things (server/notify.ts tells them). A phone is its token from Apple, on the
// account playing there now: signing in or out moves it or takes it off.
import { createServerFn } from '@tanstack/react-start';
import { currentUser } from '../auth/auth.server';
import { prisma } from '../db/prisma.server';

export interface Topics {
  /** A new season has started. */
  season: boolean;
  /** Someone beat their road in a challenge. */
  passed: boolean;
}

/** Phones kept per player; the ones seen longest ago go. */
const MAX = 10;
const TOKEN = /^[\w:.-]{16,4096}$/;

/** Can this server send notifications (docs/push.md)? */
export const canPush = createServerFn({ method: 'GET' }).handler(async (): Promise<boolean> => !!process.env.APNS_KEY_ID);

const zone = (tz: unknown): string => {
  try {
    return new Intl.DateTimeFormat('en', { timeZone: String(tz) }).resolvedOptions().timeZone;
  } catch {
    return 'UTC';
  }
};

export const saveDevice = createServerFn({ method: 'POST' })
  .validator((d: unknown) => {
    const { token, season, passed, tz } = (d ?? {}) as Record<string, unknown>;
    if (typeof token !== 'string' || !TOKEN.test(token)) throw new Error('Bad device');
    return { token, season: season === true, passed: passed === true, tz: zone(tz) };
  })
  .handler(async ({ data: { token, ...d } }) => {
    const user = await currentUser();
    if (!user || !(await prisma.profile.findUnique({ where: { id: user.id }, select: { id: true } }))) throw new Error('Not signed in');
    const known = await prisma.device.findUnique({ where: { token }, select: { season: true } });
    // switched on mid-week: the season going on is no news
    const live = d.season && !known?.season ? await prisma.tune.findFirst({ where: { retiredAt: null }, select: { id: true } }) : null;
    const data = { ...d, platform: 'ios', userId: user.id, seenAt: new Date(), ...(live && { seasonTold: live.id }) };
    await prisma.device.upsert({ where: { token }, create: { token, ...data }, update: data });
    const old = await prisma.device.findMany({ where: { userId: user.id }, orderBy: { seenAt: 'desc' }, skip: MAX, select: { token: true } });
    if (old.length) await prisma.device.deleteMany({ where: { token: { in: old.map((o) => o.token) } } });
    return { ok: true };
  });

export const removeDevice = createServerFn({ method: 'POST' })
  .validator((d: unknown) => ({ token: String((d as { token?: unknown })?.token ?? '').slice(0, 4096) }))
  .handler(async ({ data: { token } }) => {
    const user = await currentUser();
    if (user) await prisma.device.deleteMany({ where: { token, userId: user.id } });
    return { ok: !!user };
  });
