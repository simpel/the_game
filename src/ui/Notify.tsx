// The apps' notifications: a switch for each on the profile, and an offer to be told when passed where it is about
// that (a challenge the player is in, or has just sent). Nothing shows where the phone or the server can't.
import { Bell } from 'lucide-react';
import { toast as show } from 'sonner';
import type { Topics } from '../online/devices';
import { setPush, usePush } from '../online/push';
import { device } from '../platform/device';
import { PendingButton } from './Pending';
import { toast } from './Toast';

const change = (to: Partial<Topics>): Promise<boolean> =>
  setPush(to).catch(() => {
    show.error('That didn’t work. Try again when you are online.');
    return false;
  });

const blockedText = (): string => `Notifications are off for Road in your ${device.platform === 'ios' ? 'iPhone' : 'phone'}’s settings.`;

export function NotifySwitches() {
  const push = usePush();
  if (!push.can) return null;
  const row = (topic: keyof Topics, title: string, about: string) => (
    <section className="setting">
      <div>
        <h3 id={`n-${topic}`}>{title}</h3>
        <p>{about}</p>
      </div>
      <button type="button" role="switch" className="switch" aria-checked={push[topic] && !push.blocked} aria-labelledby={`n-${topic}`} onClick={() => void change({ [topic]: !push[topic] || push.blocked })}>
        <span />
      </button>
    </section>
  );
  return (
    <div id="notify">
      <span className="lbl">Notifications</span>
      {row('passed', 'Road beaten', 'Someone beat your road in a challenge.')}
      {row('season', 'Weekly challenge', 'A new map, every Monday.')}
      {push.blocked && <p className="msg">{blockedText()}</p>}
    </div>
  );
}

export function NotifyOffer({ text }: { text: string }) {
  const push = usePush();
  if (!push.can || push.blocked || push.passed) return null;
  return (
    <PendingButton
      className="pill ghost notifyOffer"
      busyLabel="Asking"
      onClick={async () => {
        if (await change({ passed: true })) toast('We’ll tell you. Change it on your profile.');
      }}
    >
      <Bell />
      {text}
    </PendingButton>
  );
}
