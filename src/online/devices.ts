// Phones that asked to be told things (server/notify.ts tells them). A phone is its token from Apple or Google, on the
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

/** The platforms this server can send to (docs/push.md). */
export const pushWays = createServerFn({ method: 'GET' }).handler(async (): Promise<('ios' | 'android')[]> => [
  ...(process.env.APNS_KEY_ID ? (['ios'] as const) : []),
  ...(process.env.FCM_PROJECT_ID ? (['android'] as const) : []),
]);

const zone = (tz: unknown): string => {
  try {
    return new Intl.DateTimeFormat('en', { timeZone: String(tz) }).resolvedOptions().timeZone;
  } catch {
    return 'UTC';
  }
};

export const saveDevice = createServerFn({ method: 'POST' })
  .validator((d: unknown) => {
    const { token, platform, season, passed, tz } = (d ?? {}) as Record<string, unknown>;
    if (typeof token !== 'string' || !TOKEN.test(token) || (platform !== 'ios' && platform !== 'android')) throw new Error('Bad device');
    return { token, platform: platform as 'ios' | 'android', season: season === true, passed: passed === true, tz: zone(tz) };
  })
  .handler(async ({ data: { token, ...d } }) => {
    const user = await currentUser();
    if (!user || !(await prisma.profile.findUnique({ where: { id: user.id }, select: { id: true } }))) throw new Error('Not signed in');
    const known = await prisma.device.findUnique({ where: { token }, select: { season: true } });
    // switched on mid-week: the season going on is no news
    const live = d.season && !known?.season ? await prisma.tune.findFirst({ where: { retiredAt: null }, select: { id: true } }) : null;
    const data = { ...d, userId: user.id, seenAt: new Date(), ...(live && { seasonTold: live.id }) };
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
