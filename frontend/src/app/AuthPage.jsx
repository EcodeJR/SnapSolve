import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { FiArrowLeft, FiArrowUpRight, FiCheck, FiEye, FiEyeOff } from 'react-icons/fi';
import { Brand, Field, ErrorNotice, useTask } from './ui';
import { useAuth } from './context';
import { post } from '../utils/api';
const copy = {
  signin: ['Welcome back.', 'Pick up where your understanding left off.', 'Sign in'],
  signup: [
    'A space to figure it out.',
    'Save your work. Learn from your mistakes. See yourself improve.',
    'Create account',
  ],
  'forgot-password': [
    'Let’s get you back in.',
    'Enter your email and we’ll send a one-time recovery link.',
    'Send reset link',
  ],
  'reset-password': [
    'Make a fresh start.',
    'Choose a password of at least 12 characters.',
    'Update password',
  ],
  'verify-email': [
    'Verify your email.',
    'Confirm this email address belongs to you.',
    'Verify email',
  ],
};
export default function AuthPage() {
  const mode = useLocation().pathname.split('/')[1],
    { token } = useParams(),
    navigate = useNavigate();
  const { authenticate, user } = useAuth();
  const [show, setShow] = useState(false),
    [message, setMessage] = useState('');
  const task = useTask();
  const [form, setForm] = useState({ email: '', password: '', confirm: '', username: '' });
  useEffect(() => {
    setMessage('');
  }, [mode]);
  const set = (name) => (event) => setForm({ ...form, [name]: event.target.value });
  const submit = async (event) => {
    event.preventDefault();
    await task.run(async () => {
      if (mode === 'signin' || mode === 'signup') {
        await authenticate(
          mode,
          mode === 'signup'
            ? {
                email: form.email,
                password: form.password,
                ...(form.username ? { username: form.username } : {}),
              }
            : { email: form.email, password: form.password },
        );
        const pending = sessionStorage.getItem('guest-save');
        navigate(pending ? '/app/capture?resume=1' : '/app', { replace: true });
      } else {
        if (mode === 'reset-password' && form.password !== form.confirm)
          throw new Error('Passwords do not match.');
        const path =
          mode === 'reset-password'
            ? '/auth/reset-password/' + token
            : mode === 'verify-email'
              ? '/auth/verify'
              : '/auth/forgot-password';
        const result = await post(
          path,
          mode === 'reset-password'
            ? { password: form.password }
            : mode === 'verify-email'
              ? { token }
              : { email: form.email },
        );
        setMessage(result.message);
        setForm({ ...form, password: '', confirm: '' });
      }
    });
  };
  const [title, description, action] = copy[mode] || copy.signin;
  return (
    <div className="auth-layout">
      <aside className="auth-story">
        <Brand />
        <div>
          <p className="eyebrow">YOUR NEXT “I GET IT” STARTS HERE</p>
          <h2>
            Big ideas.
            <br />
            Small steps.
            <br />
            <em>Your pace.</em>
          </h2>
          <p>
            You don’t need to know the answer.
            <br />
            You just need somewhere to start.
          </p>
          <div className="auth-equation">
            <span>3x + 7 = 22</span>
            <span>
              Subtract 7 on both sides <FiCheck />
            </span>
            <strong>3x = 15</strong>
          </div>
        </div>
        <span className="muted">A study space built for understanding.</span>
      </aside>
      <main id="content" className="auth-form">
        <div className="auth-header">
          <div className="auth-mobile-brand">
            <Brand />
          </div>
          <Link className="back-link" to="/">
            <FiArrowLeft /> Back to SnapSolve
          </Link>
        </div>
        <div className="auth-card">
          <p className="eyebrow">WELCOME TO SNAPSOLVE</p>
          <h1>{title}</h1>
          <p className="muted">{description}</p>
          {message ? (
            <div className="stack">
              <div className="notice success" role="status">
                {message}
              </div>
              <Link className="button primary" to="/signin">
                Back to sign in <FiArrowUpRight />
              </Link>
              {mode === 'forgot-password' && (
                <button className="text-button" onClick={() => setMessage('')}>
                  Use a different email
                </button>
              )}
            </div>
          ) : (
            <form onSubmit={submit} className="stack">
              {mode === 'signup' && (
                <Field
                  label="Display name (optional)"
                  name="username"
                  autoComplete="nickname"
                  maxLength={60}
                  value={form.username}
                  onChange={set('username')}
                />
              )}
              {['signup', 'signin', 'forgot-password'].includes(mode) && (
                <Field
                  label="Email address"
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                  value={form.email}
                  onChange={set('email')}
                />
              )}
              {['signup', 'signin', 'reset-password'].includes(mode) && (
                <div className="password-field">
                  <Field
                    label={mode === 'reset-password' ? 'New password' : 'Password'}
                    hint={
                      mode !== 'signin'
                        ? 'Use 12–72 characters. Password managers and pasting are welcome.'
                        : undefined
                    }
                    type={show ? 'text' : 'password'}
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    minLength={mode === 'signin' ? 1 : 12}
                    maxLength={72}
                    required
                    value={form.password}
                    onChange={set('password')}
                  />
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => setShow(!show)}
                    aria-label={show ? 'Hide password' : 'Show password'}
                  >
                    {show ? <FiEyeOff /> : <FiEye />}
                  </button>
                </div>
              )}
              {mode === 'reset-password' && (
                <Field
                  label="Confirm new password"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={72}
                  required
                  value={form.confirm}
                  onChange={set('confirm')}
                />
              )}
              {mode === 'signin' && (
                <Link className="form-link" to="/forgot-password">
                  Forgot password?
                </Link>
              )}
              <ErrorNotice error={task.error} />
              <button className="button primary full" disabled={task.busy}>
                {task.busy ? 'Please wait…' : action}
                <FiArrowUpRight />
              </button>
              {mode === 'signup' && (
                <small className="muted">
                  By creating an account you agree to the{' '}
                  <Link to="/guidelines">learning guidelines</Link>. See how your work is handled in
                  our <Link to="/privacy">privacy notice</Link>.
                </small>
              )}
              {task.error && mode === 'reset-password' && (
                <Link to="/forgot-password">Request a new reset link</Link>
              )}
            </form>
          )}
          {['signin', 'signup'].includes(mode) && (
            <p className="auth-switch">
              {mode === 'signin' ? 'New to SnapSolve?' : 'Already have an account?'}{' '}
              <Link to={mode === 'signin' ? '/signup' : '/signin'}>
                {mode === 'signin' ? 'Create an account' : 'Sign in'}
              </Link>
            </p>
          )}
          {user && <Link to="/app">Return to your study space</Link>}
        </div>
        <small className="muted">Your pace. Your progress. Your understanding.</small>
      </main>
    </div>
  );
}
