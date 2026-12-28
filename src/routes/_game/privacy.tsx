// What the game stores and counts, in plain words, with the switch for the consent question at the top
// (ui/Consent.tsx links here). Say what we do, not what we don't. Keep it true: a new event, cookie or stored field belongs on this page too.
import { Link, createFileRoute } from '@tanstack/react-router';
import { page } from '../../app/seo';
import { ConsentSwitch } from '../../ui/Consent';
import { Screen } from '../../ui/Screen';

export const Route = createFileRoute('/_game/privacy')({
  head: () => page('/privacy', 'Privacy · Road', 'What Road stores and counts, in plain words: visits and games, counted on our own server, and what an account keeps.'),
  component: Privacy,
});

function Privacy() {
  return (
    <Screen id="privacy" back>
      <span className="lbl">Privacy</span>
      <h1>What we store and count</h1>
      <ConsentSwitch />
      <p>We count visits and games to make Road better. The statistics run on our own server, with a tool called Umami.</p>

      <h2>Counted for everyone</h2>
      <ul>
        <li>Pages opened, and the site you came from.</li>
        <li>Your type of device, browser, language and rough location, and whether you play on the website or in an app.</li>
        <li>Games started and ended (with the wave, road and time), taps on play again, new accounts and sign-ins.</li>
      </ul>
      <p>Umami uses your IP address to work out the location and tell visits apart.</p>

      <h2>With tracking on</h2>
      <p>The same numbers are linked to your player ID, a random code. That shows us how many people play and how often they come back.</p>

      <h2>Needed for the game</h2>
      <ul>
        <li>A cookie that keeps you signed in. Guests have one too: it holds your name and place on the leaderboard.</li>
        <li>A cookie with your best road.</li>
        <li>On your device: your latest runs, sound and vibration settings and answer here, and a note that a sign-in has been counted and welcomed, and whose names you have hidden.</li>
        <li>On our server: your name, your runs and, for each sign-in, the IP address and browser. Your email too, if you sign in; the sign-in email is sent by Resend. Signing in with Apple, Apple tells us your email and an ID for you, and nothing else is kept, but for a key from Apple that ends the sign-in when you delete your account.</li>
        <li>In the app, if you switch notifications on: your phone’s address for them, from Apple who deliver them, and your time zone. Gone when you switch them off, sign out or delete your account.</li>
        <li>In the app, if you are signed in to Game Center: your best road and achievements go to Apple, who show them there.</li>
        <li>Names you report, and that it was you, until you delete your account.</li>
      </ul>
      <p>Your name and best road show on the public leaderboard. Tap a name there to report it.</p>

      <h2>How long we keep it</h2>
      <p>Statistics are kept for as long as they help us improve Road. Your account and runs are kept until you <Link to="/delete-account">delete your account</Link>.</p>

      <h2>Contact</h2>
      <p>
        Road is made by Joel Sandén. Write to <a href="mailto:me@joelsanden.se">me@joelsanden.se</a> with questions, or to see or delete your data.
      </p>
    </Screen>
  );
}
