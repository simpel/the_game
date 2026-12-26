// Names players reported, for devs only (profiles.role), under the leaderboard: keep or reset each.
import { useRouter } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { judgeName, openReports, type ReportedName } from '../online/reports';
import { useOnline } from './hooks';
import { PendingButton } from './Pending';

export function Reports() {
  const dev = useOnline().profile?.role === 'dev';
  const router = useRouter();
  const [rows, setRows] = useState<ReportedName[]>([]);
  useEffect(() => {
    if (dev) void openReports().then(setRows, () => {});
  }, [dev]);
  if (!dev || !rows.length) return null;
  const judge = async (r: ReportedName, verdict: 'kept' | 'reset'): Promise<void> => {
    await judgeName({ data: { id: r.id, name: r.name, verdict } });
    setRows((all) => all.filter((o) => o !== r));
    if (verdict === 'reset') void router.invalidate();
  };
  return (
    <section id="reports">
      <span className="lbl">Reported names</span>
      <ul className="lb">
        {rows.map((r) => (
          <li key={r.id + r.name}>
            <span className="n">{r.name}</span>
            <span className="v">{r.reports}</span>
            <PendingButton className="pill ghost" busyLabel="" onClick={() => judge(r, 'kept')}>
              Keep
            </PendingButton>
            <PendingButton className="pill ghost" busyLabel="" onClick={() => judge(r, 'reset')}>
              Reset
            </PendingButton>
          </li>
        ))}
      </ul>
    </section>
  );
}
