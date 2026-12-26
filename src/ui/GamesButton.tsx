// The way to the phone's own leaderboard and achievements. Nothing shows on the website, or where it isn't set up.
import { Award, Trophy } from 'lucide-react';
import { toast as show } from 'sonner';
import { openGames, type GamesView } from '../online/games';
import { device } from '../platform/device';
import { PendingButton } from './Pending';

export function GamesButton({ view }: { view: GamesView }) {
  if (!device.app?.games) return null;
  const ios = device.platform === 'ios';
  return (
    <PendingButton
      className="pill ghost gamesBtn"
      busyLabel="Opening"
      onClick={async () => {
        const there = await openGames(view).catch(() => false);
        if (!there) show.error(ios ? 'Sign in to Game Center in your iPhone’s settings, then try again.' : 'Couldn’t sign in to Play Games.');
      }}
    >
      {view === 'board' ? <Trophy /> : <Award />}
      {view === 'board' ? (ios ? 'Game Center' : 'Play Games') : 'Achievements'}
    </PendingButton>
  );
}
