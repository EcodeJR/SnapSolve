import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiDownload, FiLogOut, FiSettings, FiTrash2 } from 'react-icons/fi';
import { useAuth, useTheme } from './context';
import { PageHeading, Field, ErrorNotice, Empty, Dialog, useTask } from './ui';
import { get, post, patch, remove } from '../utils/api';
export default function Settings() {
  const { user, refresh, logout } = useAuth(),
    { theme, setTheme } = useTheme(),
    navigate = useNavigate(),
    task = useTask();
  const [name, setName] = useState(user?.name || ''),
    [lowData, setLowData] = useState(Boolean(user?.preferences?.lowData)),
    [goal, setGoal] = useState(user?.preferences?.goal || ''),
    [usage, setUsage] = useState(null),
    [notice, setNotice] = useState(''),
    [deleting, setDeleting] = useState(false),
    [password, setPassword] = useState('');
  useEffect(() => {
    setName(user?.name || '');
    setLowData(Boolean(user?.preferences?.lowData));
    setGoal(user?.preferences?.goal || '');
    if (!user) return;
    const controller = new AbortController();
    get('/main/usage', { signal: controller.signal }).then(setUsage).catch(task.setError);
    return () => controller.abort();
  }, [user, task.setError]);
  const save = (e) => {
    e.preventDefault();
    task.run(async () => {
      await patch('/main/settings', {
        name,
        preferences: { theme, lowData, goal: goal || 'Keep learning' },
      });
      await refresh();
      setNotice('Your preferences are saved.');
    });
  };
  const exportData = () =>
    task.run(async () => {
      const data = await get('/main/export'),
        url = URL.createObjectURL(
          new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
        ),
        a = document.createElement('a');
      a.href = url;
      a.download = 'snapsolve-export.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(
        'Your export includes your profile, saved work, attempts, sources, and original images.',
      );
    });
  return (
    <>
      <PageHeading eyebrow="YOUR SPACE, YOUR WAY" title="Make yourself at home.">
        A few preferences, useful controls, and a little peace of mind.
      </PageHeading>
      <ErrorNotice error={task.error} />
      {notice && (
        <div role="status" className="notice success">
          {notice}
        </div>
      )}
      <div className="settings-layout">
        <section className="panel stack">
          <h2>Getting started</h2>
          <p>Find out what every tab does, or take the quick tour again.</p>
          <div className="button-row">
            <Link className="button" to="/app/guide">
              Open Study guide
            </Link>
            <Link className="button" to="/app/guide?tour=1">
              Replay welcome tour
            </Link>
          </div>
          <h2>
            <FiSettings /> Appearance
          </h2>
          <Field label="Theme" as="select" value={theme} onChange={(e) => setTheme(e.target.value)}>
            <option value="system">Follow device</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </Field>
          <p className="muted">Your choice applies to the whole app.</p>
          <h2>On this device</h2>
          <p>
            Offline text copies and practice sets stay in this browser until you clear them.
            Downloaded export files are separate.
          </p>
          <button
            className="button"
            onClick={() => {
              for (const key of ['ss:downloads', 'ss:practice-set']) localStorage.removeItem(key);
              setNotice('Offline downloads cleared. Pending attempts are preserved.');
            }}
          >
            Clear offline downloads
          </button>
        </section>
        {user ? (
          <>
            <form onSubmit={save} className="panel stack">
              <h2>Your profile</h2>
              <Field
                label="Display name"
                value={name}
                maxLength={60}
                required
                onChange={(e) => setName(e.target.value)}
              />
              <Field
                label="Email address"
                value={user.email}
                readOnly
                hint={user.verified ? 'Email verified' : 'Not verified yet'}
              />
              {!user.verified && (
                <button
                  type="button"
                  className="text-button"
                  disabled={task.busy}
                  onClick={() =>
                    task.run(async () => setNotice((await post('/auth/verification', {})).message))
                  }
                >
                  Send verification email
                </button>
              )}
              <Field
                label="Your learning goal"
                value={goal}
                maxLength={500}
                onChange={(e) => setGoal(e.target.value)}
              />
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={lowData}
                  onChange={(e) => setLowData(e.target.checked)}
                />
                Prefer low-data mode (skip source image loading)
              </label>
              <button className="button primary" disabled={task.busy}>
                Save preferences
              </button>
            </form>
            <section className="panel stack">
              <h2>Your usage</h2>
              <p>
                <strong>{usage?.used ?? '…'}</strong> of {usage?.limit ?? '…'} daily AI requests
                used.
              </p>
              {usage && (
                <small className="muted">
                  Resets {new Date(usage.resetsAt).toLocaleString()}. Failed provider requests can
                  consume quota.
                </small>
              )}
              <p className="muted">
                Checked practice doesn’t consume AI requests. Paid plans are not available in this
                build.
              </p>
            </section>
            <section className="panel stack">
              <h2>Your data and sessions</h2>
              <p>Take your work with you, or decide what stays.</p>
              <button className="button" disabled={task.busy} onClick={exportData}>
                <FiDownload />
                Export account data
              </button>
              <button
                className="button"
                disabled={task.busy}
                onClick={() =>
                  task.run(async () => {
                    await logout(true);
                    navigate('/signin');
                  })
                }
              >
                <FiLogOut />
                Sign out everywhere
              </button>
              <button
                className="button"
                disabled={task.busy}
                onClick={() =>
                  task.run(async () => {
                    await logout();
                    navigate('/');
                  })
                }
              >
                Sign out on this device
              </button>
              <button className="text-button danger" onClick={() => setDeleting(true)}>
                <FiTrash2 />
                Delete account and study data
              </button>
            </section>
          </>
        ) : (
          <Empty
            title="A few more controls when you sign in."
            action={
              <Link className="button primary" to="/signin">
                Sign in
              </Link>
            }
          >
            Manage your profile, saved work, and sessions here.
          </Empty>
        )}
      </div>
      {deleting && (
        <Dialog title="Delete your account?" onClose={() => setDeleting(false)}>
          <p>
            This permanently removes your account, study content, sources, original images, review
            schedule and share links. Export your work first if you want a copy.
          </p>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              task.run(async () => {
                await remove('/main/account', { password });
                for (const key of Object.keys(localStorage))
                  if (key.startsWith('ss:')) localStorage.removeItem(key);
                sessionStorage.clear();
                await refresh();
                navigate('/');
              });
            }}
          >
            <Field
              label="Confirm your password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <ErrorNotice error={task.error} />
            <div className="button-row">
              <button type="button" className="button" onClick={() => setDeleting(false)}>
                Keep my account
              </button>
              <button className="button destructive" disabled={task.busy}>
                Delete permanently
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
