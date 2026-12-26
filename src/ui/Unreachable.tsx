// A screen whose data couldn't be fetched (offline, mostly): the game itself still plays.
import { Link, useRouter, type ErrorComponentProps } from '@tanstack/react-router';
import { useEffect } from 'react';
import { PendingButton } from './Pending';
import { Screen } from './Screen';

export function Unreachable({ error }: ErrorComponentProps) {
  const router = useRouter();
  const retry = (): Promise<void> => router.invalidate();
  useEffect(() => {
    console.error(error);
    const again = (): void => void retry();
    addEventListener('online', again);
    return () => removeEventListener('online', again);
  }, [error]);
  return (
    <Screen id="unreachable" back>
      <span className="lbl">No connection</span>
      <p className="msg">This can’t be reached just now. You can still play: your runs are sent when you are back online.</p>
      <PendingButton className="pill" busyLabel="Trying" onClick={retry}>
        Try again
      </PendingButton>
      <Link className="pill sec" to="/play">
        Play
      </Link>
    </Screen>
  );
}
