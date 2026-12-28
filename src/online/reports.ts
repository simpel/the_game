// Names players report from a board (ui/PlayerName.tsx), and what a dev does about them (ui/Reports.tsx, on the
// leaderboard): keep the name, or reset it to a starter one that can be changed again, but not back.
import { createServerFn } from '@tanstack/react-start';
import { currentUser } from '../auth/auth.server';
import { sendReportEmail } from '../auth/email.server';
import { prisma } from '../db/prisma.server';
import { forgetPlayer } from './hub.server';
import { starterName } from './starterName.server';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Reports taken from one player in a day; more are left unread. */
const PER_DAY = 20;

export const reportName = createServerFn({ method: 'POST' })
  .validator((d: unknown) => ({ id: String((d as { id?: unknown })?.id ?? '').slice(0, 64) }))
  .handler(async ({ data: { id } }) => {
    const user = await currentUser();
    if (!user) throw new Error('Not signed in');
    const [target, reporter] = await Promise.all([
      prisma.profile.findUnique({ where: { id }, select: { displayName: true } }),
      prisma.profile.findUnique({ where: { id: user.id }, select: { id: true } }),
    ]);
    if (!target || !reporter || id === user.id) return { ok: true };
    const name = target.displayName;
    const [today, before] = await Promise.all([
      prisma.nameReport.count({ where: { reportedBy: user.id, createdAt: { gt: new Date(Date.now() - DAY_MS) } } }),
      prisma.nameReport.findMany({ where: { profileId: id, name }, select: { reportedBy: true, verdict: true } }),
    ]);
    // looked at and kept already, or this player's second report of it: nothing new
    if (today >= PER_DAY || before.some((r) => r.verdict === 'kept' || r.reportedBy === user.id)) return { ok: true };
    await prisma.nameReport.create({ data: { profileId: id, name, reportedBy: user.id } });
    if (!before.length) void sendReportEmail(name);
    return { ok: true };
  });

async function requireDev(): Promise<void> {
  const user = await currentUser();
  const p = user && (await prisma.profile.findUnique({ where: { id: user.id }, select: { role: true } }));
  if (p?.role !== 'dev') throw new Error('Not allowed');
}

export interface ReportedName {
  id: string;
  name: string;
  reports: number;
}

/** Names waiting for a verdict, the oldest report first. */
export const openReports = createServerFn({ method: 'GET' }).handler(async (): Promise<ReportedName[]> => {
  await requireDev();
  const rows = await prisma.nameReport.groupBy({ by: ['profileId', 'name'], where: { verdict: null }, _count: true, _min: { createdAt: true }, orderBy: { _min: { createdAt: 'asc' } }, take: 50 });
  return rows.map((r) => ({ id: r.profileId, name: r.name, reports: r._count }));
});

export const judgeName = createServerFn({ method: 'POST' })
  .validator((d: unknown) => {
    const { id, name, verdict } = (d ?? {}) as Record<string, unknown>;
    if (typeof id !== 'string' || typeof name !== 'string' || (verdict !== 'kept' && verdict !== 'reset')) throw new Error('Bad verdict');
    return { id, name, verdict: verdict as 'kept' | 'reset' };
  })
  .handler(async ({ data: { id, name, verdict } }) => {
    await requireDev();
    await prisma.$transaction([
      prisma.nameReport.updateMany({ where: { profileId: id, name, verdict: null }, data: { verdict } }),
      // only if it is still their name
      ...(verdict === 'reset' ? [prisma.profile.updateMany({ where: { id, displayName: name }, data: { displayName: starterName() } })] : []),
    ]);
    if (verdict === 'reset') forgetPlayer(id);
    return { ok: true };
  });
