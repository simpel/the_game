import { createFileRoute } from '@tanstack/react-router';
import { Screen } from '../../ui/Screen';

export const Route = createFileRoute('/_game/about')({
  head: () => ({ meta: [{ title: 'About · Road' }] }),
  component: () => (
    <Screen id="about" back>
      <span className="lbl">About</span>
      <div id="aboutName">Road</div>
      <p className="msg">Made with ❤️ by Joel Sandén in Falkenberg, Sweden.</p>
      <a className="pill ghost" id="tuneLink" href="/tuning">
        How the game tunes itself
      </a>
    </Screen>
  ),
});
