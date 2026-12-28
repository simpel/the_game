// Deleting the account, for good: from the profile in the game, and the public page both app stores link to.
import { Link, createFileRoute } from '@tanstack/react-router';
import { PRIVATE } from '../../app/seo';
import { useState } from 'react';
import { deleteAccount } from '../../online/client';
import { useOnline } from '../../ui/hooks';
import { PendingButton } from '../../ui/Pending';
import { Screen } from '../../ui/Screen';

export const Route = createFileRoute('/_game/delete-account')({
  head: () => PRIVATE('Delete account · Road'),
  component: DeleteAccount,
});

function DeleteAccount() {
  const { user, profile } = useOnline();
  const [sure, setSure] = useState(false);
  const [error, setError] = useState('');
  const erase = async (): Promise<void> => {
    setError('');
    try {
      await deleteAccount();
    } catch {
      setError('Your account wasn’t deleted. Check your connection and try again.');
    }
  };
  return (
    <Screen id="erase" back>
      <h1>Delete your Road account</h1>
      <p>This deletes, at once and for good:</p>
      <ul>
        <li>your name, email and sign-ins</li>
        <li>your runs, best road and places on the leaderboards</li>
        <li>the pictures and links of runs you shared</li>
      </ul>
      <p>Challenges you sent stay open for your friends, without your name. Statistics stay too, tied at most to a random code. Backups are overwritten in time.</p>
      {user && !user.guest ? (
        <p>
          You are signed in as <b>{user.email}</b>.
        </p>
      ) : (
        <p>
          {user && (
            <>
              You are playing as a guest, <b>{profile?.display_name}</b>.{' '}
            </>
          )}
          To delete an account you made with Apple or your email, <Link to="/sign-in">sign in</Link> to it first.
        </p>
      )}
      {user &&
        (sure ? (
          <div className="eraseSure">
            <p>
              <b>Delete it? This can’t be undone.</b>
            </p>
            <PendingButton className="pill danger" busyLabel="Deleting" onClick={erase}>
              Delete for good
            </PendingButton>
            <button className="pill ghost" onClick={() => setSure(false)}>
              Keep my account
            </button>
          </div>
        ) : (
          <button className="pill danger" onClick={() => setSure(true)}>
            {user.guest ? 'Delete this guest account' : 'Delete my account'}
          </button>
        ))}
      <div id="msg" className={error ? 'err' : ''} role="alert">
        {error}
      </div>
      <p>
        Can’t sign in? Write to <a href="mailto:me@joelsanden.se">me@joelsanden.se</a> from the address on the account.
      </p>
    </Screen>
  );
}
