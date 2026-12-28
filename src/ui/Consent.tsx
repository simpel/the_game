// Asks once whether visits may be tied to the player's id in the statistics (online/analytics.ts): a toast bottom left
// that stays until answered (swiped away, it asks again on another screen). Not over the game itself; it comes back on the next screen. /privacy
// explains it and can change the answer.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { consent, setConsent } from '../online/analytics';
import { ToastArt } from './ToastArt';

const ID = 'consent';

export function Consent({ path }: { path: string }) {
  const ask = path !== '/play';
  useEffect(() => {
    if (!ask || consent()) return;
    toast('Help improve Road?', {
      id: ID,
      className: 'consent',
      position: 'bottom-left',
      duration: Infinity,
      icon: <ToastArt art="ahead" />,
      description: (
        <>
          Allow linking your visits and games to your player ID, so we can see how Road is played. <Link to="/privacy">What we do</Link>
        </>
      ),
      action: { label: 'Allow', onClick: () => answer(true) },
      cancel: { label: 'No thanks', onClick: () => answer(false) },
    });
    return () => void toast.dismiss(ID);
  }, [ask]);
  return null;
}

function answer(yes: boolean): void {
  setConsent(yes);
  toast.dismiss(ID);
}

/** The answer as a switch (shadcn/ui's, in the game's colours), at the top of /privacy. */
export function ConsentSwitch() {
  const [on, setOn] = useState(false); // known in the browser only
  useEffect(() => {
    const read = (): void => setOn(consent() === 'yes');
    read();
    addEventListener('consent', read); // answered in the toast meanwhile
    return () => removeEventListener('consent', read);
  }, []);
  return (
    <section id="tracking">
      <div>
        <h2 id="trackingT">Tracking</h2>
        <p id="trackingD">Link my visits and games to my player ID.</p>
      </div>
      <button type="button" role="switch" className="switch" aria-checked={on} aria-labelledby="trackingT" aria-describedby="trackingD" onClick={() => answer(!on)}>
        <span />
      </button>
    </section>
  );
}
