// The way to the phone's own leaderboard and achievements. Nothing shows on the website.
import { Award, Trophy } from 'lucide-react';
import { toast as show } from 'sonner';
import { openGames, type GamesView } from '../online/games';
import { device } from '../platform/device';
import { PendingButton } from './Pending';

export function GamesButton({ view }: { view: GamesView }) {
  if (!device.app) return null;
  return (
    <PendingButton
      className="pill ghost gamesBtn"
      busyLabel="Opening"
      onClick={async () => {
        const there = await openGames(view).catch(() => false);
        if (!there) show.error('Sign in to Game Center in your iPhone’s settings, then try again.');
      }}
    >
      {view === 'board' ? <Trophy /> : <Award />}
      {view === 'board' ? 'Game Center' : 'Achievements'}
    </PendingButton>
  );
}
