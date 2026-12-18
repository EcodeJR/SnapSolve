import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams, useLocation } from 'react-router-dom';
import PropTypes from 'prop-types';
import {
  FiArrowRight,
  FiArrowUpRight,
  FiCamera,
  FiCheck,
  FiLayers,
  FiZap,
  FiBookOpen,
} from 'react-icons/fi';
import { Brand, PageHeading, Field, ErrorNotice, MathContent, useTask } from './ui';
import { get, post } from '../utils/api';
function PublicHeader() {
  return (
    <header className="public-header">
      <Brand />
      <nav aria-label="Main navigation">
        <Link to="/#how-it-works">How it works</Link>
        <Link to="/help">Help</Link>
        <Link to="/signin">Sign in</Link>
        <Link className="button primary small" to="/app/capture">
          Start learning <FiArrowUpRight />
        </Link>
      </nav>
    </header>
  );
}
function Footer() {
  return (
    <footer className="public-footer">
      <Brand />
      <p>A little less stuck. A little more understood.</p>
      <nav aria-label="Footer">
        <Link to="/help">Help & feedback</Link>
        <Link to="/privacy">Privacy</Link>
        <Link to="/guidelines">Guidelines</Link>
      </nav>
      <small>© {new Date().getFullYear()} SnapSolve</small>
    </footer>
  );
}
function Contact() {
  const [params] = useSearchParams();
  const [message, setMessage] = useState('');
  const task = useTask();
  const submit = (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    task.run(async () => {
      const result = await post('/main/sendEmail', values);
      setMessage(result.message);
      form.reset();
    });
  };
  return (
    <form className="panel stack" onSubmit={submit}>
      <h2>Tell us what’s on your mind.</h2>
      <div className="form-grid">
        <Field label="Your name" name="name" required maxLength={100} />
        <Field label="Email" name="email" type="email" required maxLength={254} />
      </div>
      <Field
        label="Topic"
        name="topic"
        as="select"
        defaultValue={params.has('artifact') ? 'Incorrect explanation' : 'Question'}
      >
        <option>Question</option>
        <option>Incorrect explanation</option>
        <option>Technical problem</option>
        <option>Feature idea</option>
        <option>Privacy request</option>
      </Field>
      <Field
        label="Message"
        as="textarea"
        name="message"
        required
        maxLength={5000}
        rows={5}
        defaultValue={
          params.has('artifact')
            ? 'Artifact reference: ' +
              params.get('artifact').slice(0, 100) +
              '\nWhat seems incorrect: '
            : ''
        }
        hint="Include a request reference if you have one. Only include study content you choose to share."
      />
      <div className="honeypot" aria-hidden="true">
        <input tabIndex={-1} name="website" autoComplete="off" aria-label="Leave blank" />
      </div>
      <ErrorNotice error={task.error} />
      {message && (
        <div className="notice success" role="status">
          {message}
        </div>
      )}
      <button className="button primary" disabled={task.busy}>
        {task.busy ? 'Sending…' : 'Send message'}
        <FiArrowUpRight />
      </button>
      <small className="muted">We’ll respond by email. Reply times can vary.</small>
    </form>
  );
}
const policies = {
  privacy: {
    title: 'Your work belongs to you.',
    intro:
      'This notice describes how this version of SnapSolve handles your account and study content.',
    sections: [
      [
        'What we store',
        'An account stores your email, display name, password hash, sessions and preferences. Short-lived IP/account counters help enforce security and usage limits. When you choose to save, we also store your questions, images, source text, conversations, attempts, mistakes and review schedule in MongoDB.',
      ],
      [
        'AI processing',
        'AI requests send the content needed for that task to Google’s Gemini API. A conversation includes a limited set of recent turns. Uploaded text is sent when you ask about that source. AI may be incorrect; cited passages should be checked. Deterministic algebra samples and practice do not need AI.',
      ],
      [
        'Device storage',
        'The browser stores your theme, session drafts and study sets you explicitly download. Guest drafts stay on the device until cleared. Signing out clears locally cached personal study data. Downloaded exports are files you control separately.',
      ],
      [
        'Cookies and tracking',
        'A necessary HttpOnly session cookie keeps you signed in. A CSRF value is held in memory. No optional analytics or advertising cookies are installed by this version, so no Accept All banner is needed. Hosting providers may retain operational logs.',
      ],
      [
        'Retention and control',
        'Saved study content remains until you delete it or your account. Temporary generation records expire after one day and session records after three days. Generated share links expire after seven days and can be revoked earlier. You can export data, revoke sessions and delete your account in Settings. Backup retention depends on the configured database provider and must be confirmed by the operator before launch.',
      ],
      [
        'Sharing and support',
        'Sharing creates a read-only snapshot of the chosen result; it excludes the original uploaded image and account identifiers. Anyone with the link can view the shared content until expiry or revocation. Support messages, replies, and internal notes are stored for up to 180 days and are accessible to authorized support administrators. Email delivery metadata, AI token/timing metrics, and sanitized server error records expire after 30 days. Administrative changes are audited; audit records are retained for accountability and do not contain passwords or learner study bodies. Include private study content in support messages only when you choose to.',
      ],
      [
        'Contact and changes',
        'Use Help & feedback for privacy questions, corrections or deletion support. This notice was updated on 18 December 2026. Market-specific and age-related requirements need operator review before a public launch for minors.',
      ],
    ],
  },
  guidelines: {
    title: 'A place to learn responsibly.',
    intro: 'Use SnapSolve to build understanding and confidence in your own work.',
    sections: [
      [
        'Learn, then try',
        'Start with a hint, write your own step, and try a related question. Full explanations are available when you need them. AI suggestions are not a substitute for checking your work.',
      ],
      [
        'Respect assessment rules',
        'Follow your school or institution’s rules. Do not use the tutor during closed-book exams or submit generated work as your own. A practice result is not an exam-readiness certificate.',
      ],
      [
        'Upload thoughtfully',
        'Submit one clear question image at a time in JPEG, PNG or WebP format, under 4 MB. Avoid other people’s personal information. Use material you have permission to upload.',
      ],
      [
        'Your content and sharing',
        'You retain ownership of your submitted work and allow us to process it to provide the service. Only create a share link when you intend others to see the result. Respect copyright and source attribution.',
      ],
      [
        'Be considerate',
        'Do not submit hateful, abusive, sexually explicit or otherwise harmful content. Do not spam requests or attempt to bypass limits. Report incorrect feedback or technical problems through Help.',
      ],
      [
        'Know the limits',
        'Automatic mathematical checks currently support linear equations in x. General tutor explanations and writing feedback are AI-assisted and can be wrong. Unsupported work should be reviewed with a teacher or trusted reference.',
      ],
    ],
  },
};
export default function PublicPages({ page }) {
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [page, hash]);
  const [hint, setHint] = useState(false),
    [shared, setShared] = useState(null),
    [helpQuery, setHelpQuery] = useState('');
  const { token } = useParams();
  const task = useTask();
  const { setError } = task;
  const matchesHelp = (keywords) =>
    !helpQuery.trim() || keywords.includes(helpQuery.trim().toLowerCase());
  useEffect(() => {
    if (page !== 'share') return;
    const controller = new AbortController();
    get('/main/shared/' + token, { signal: controller.signal })
      .then(setShared)
      .catch((error) => {
        if (error.code !== 'ERR_CANCELED') setError(error);
      });
    return () => controller.abort();
  }, [page, token, setError]);
  return (
    <>
      <PublicHeader />
      <main id="content" className={'public-content ' + (page === 'home' ? '' : 'public-document')}>
        {page === 'home' ? (
          <>
            <section className="hero">
              <div className="hero-copy">
                <p className="eyebrow">
                  <span className="tiny-star">✦</span> FOR THE MOMENT BEFORE “I GET IT”
                </p>
                <h1>
                  A little less stuck.
                  <br />A lot more
                  <br />
                  <em>understood.</em>
                </h1>
                <p>
                  Bring your question. Find the missing step.
                  <br />
                  Build the confidence to solve the next one yourself.
                </p>
                <div className="hero-actions">
                  <Link className="button primary" to="/app/capture?sample=1">
                    Try a sample problem <FiArrowUpRight />
                  </Link>
                  <Link className="text-button" to="/app/capture">
                    <FiCamera /> Scan your question
                  </Link>
                </div>
                <div className="hero-proof">
                  <span>
                    <FiCheck /> No account needed to try
                  </span>
                  <span>
                    <FiCheck /> Learn at your own pace
                  </span>
                </div>
              </div>
              <div className="hero-demo">
                <div className="demo-label">
                  <span className="connection-dot" /> ONE QUESTION. ONE CLEARER MOMENT.
                </div>
                <div className="paper-card">
                  <span className="notebook-tab">TODAY’S QUESTION</span>
                  <p>Solve for x</p>
                  <div className="display-equation">3x + 7 = 22</div>
                  <span className="pencil-note">where do I start?</span>
                  <div className="paper-rule" />
                  <div className="demo-step">
                    <span className="step-dot">1</span>
                    <div>
                      <strong>Let’s make a little space for x.</strong>
                      <p>What can you do to remove the +7?</p>
                    </div>
                  </div>
                  <button className="hint-button" onClick={() => setHint(!hint)}>
                    <FiZap /> {hint ? 'Hide hint' : 'Give me a hint'} <FiArrowRight />
                  </button>
                  {hint && (
                    <div className="notice success">
                      Subtract 7 from both sides. You’ll get 3x = 15. Now what would undo
                      multiplying by 3?
                    </div>
                  )}
                </div>
                <div className="floating-note">
                  <FiCheck />
                  <div>
                    <strong>The answer is a beginning.</strong>
                    <span>Understanding is what stays.</span>
                  </div>
                </div>
                <span className="orbit-star" aria-hidden="true">
                  ✳
                </span>
              </div>
            </section>
            <section className="home-strip">
              <span>MADE FOR THE WAY YOU LEARN</span>
              <span>
                <FiCamera />
                Capture a question
              </span>
              <span>
                <FiZap />
                Find your next step
              </span>
              <span>
                <FiLayers />
                Try it yourself
              </span>
              <span>
                <FiBookOpen />
                Remember what clicked
              </span>
            </section>
            <section id="how-it-works" className="home-section">
              <p className="eyebrow">FROM “I’M STUCK” TO “I’VE GOT THIS”</p>
              <h2>
                More than an answer.
                <br />A way forward.
              </h2>
              <div className="feature-grid">
                {[
                  [
                    '01',
                    'Bring the messy bit.',
                    'Type a question or take a clear photo. Check what was read before working through it.',
                  ],
                  [
                    '02',
                    'Figure out your next step.',
                    'Get a hint, check your reasoning, and see why each step makes sense.',
                  ],
                  [
                    '03',
                    'Make understanding stick.',
                    'Try another question. Save the mistake. Come back for a little practice.',
                  ],
                ].map(([n, t, d]) => (
                  <article className="feature-card" key={n}>
                    <span>{n}</span>
                    <h3>{t}</h3>
                    <p>{d}</p>
                  </article>
                ))}
              </div>
            </section>
            <section className="trust-section">
              <div>
                <p className="eyebrow">A SMALL, HONEST START</p>
                <h2>
                  Clear about what
                  <br />
                  we can check.
                </h2>
              </div>
              <div>
                <p>
                  Start with checked linear-equation practice. Explore other topics with an AI
                  tutor, with clear labels when an explanation hasn’t been independently verified.
                </p>
                <Link className="text-button" to="/help">
                  Know your study tools <FiArrowUpRight />
                </Link>
              </div>
            </section>
            <section className="home-section faq">
              <p className="eyebrow">A FEW THINGS YOU MIGHT WONDER</p>
              <h2>Before you begin.</h2>
              {[
                [
                  'Is it free to try?',
                  'Yes. The sample and algebra practice are available without an account. AI requests have daily limits to keep the service sustainable.',
                ],
                [
                  'Will it just give me the answer?',
                  'You choose when to reveal the full explanation. Start with hints, write your own working, then test your understanding.',
                ],
                [
                  'Can I use it without internet?',
                  'The sample and explicitly downloaded practice sets work offline after the app has loaded once. New AI requests and cloud saves require a connection.',
                ],
                [
                  'What happens to my work?',
                  'Guest drafts remain in this browser. An account can save study content, export it or delete it. Read the privacy notice for details.',
                ],
              ].map(([q, a]) => (
                <details key={q}>
                  <summary>{q}</summary>
                  <p>{a}</p>
                </details>
              ))}
            </section>
            <section className="closing-cta">
              <span aria-hidden="true">✦</span>
              <h2>
                Your next clear moment
                <br />
                is one question away.
              </h2>
              <Link className="button primary" to="/app/capture?sample=1">
                Let’s figure it out <FiArrowUpRight />
              </Link>
            </section>
          </>
        ) : policies[page] ? (
          <>
            <PageHeading
              eyebrow="SNAPSOLVE · UPDATED 18 DECEMBER 2026"
              title={policies[page].title}
            >
              {policies[page].intro}
            </PageHeading>
            <div className="policy-layout">
              <nav aria-label="On this page">
                {policies[page].sections.map(([title], i) => (
                  <a href={'#section-' + i} key={title}>
                    {title}
                  </a>
                ))}
              </nav>
              <div>
                {policies[page].sections.map(([title, body], i) => (
                  <section className="policy-section" id={'section-' + i} key={title}>
                    <h2>{title}</h2>
                    <p>{body}</p>
                  </section>
                ))}
                <Link to="/app/settings" className="button">
                  Manage your data <FiArrowUpRight />
                </Link>
              </div>
            </div>
          </>
        ) : page === 'help' ? (
          <>
            <PageHeading eyebrow="HELP & FEEDBACK" title="Let’s get you unstuck.">
              Questions about the app? Something doesn’t look right? We’re listening.
            </PageHeading>
            <div className="help-layout">
              <section className="stack">
                <h2>A few useful starting points.</h2>
                <Field
                  label="Search help topics"
                  value={helpQuery}
                  onChange={(event) => setHelpQuery(event.target.value)}
                  type="search"
                  placeholder="Camera, checker, AI or saved work"
                />
                <details
                  open={Boolean(helpQuery)}
                  hidden={
                    !matchesHelp(
                      'what can the automatic checker handle algebra linear equations math support fractions decimals',
                    )
                  }
                >
                  <summary>What can the automatic checker handle?</summary>
                  <p>
                    Linear equations in x with parentheses, decimals, fractions and arithmetic
                    operations. It checks equivalent solutions. It does not certify every algebraic
                    transformation or support nonlinear equations.
                  </p>
                </details>
                <details
                  open={Boolean(helpQuery)}
                  hidden={
                    !matchesHelp(
                      'camera not opening photo image permission upload https rear browser',
                    )
                  }
                >
                  <summary>Camera not opening?</summary>
                  <p>
                    Allow camera access in browser settings and use HTTPS. You can always choose a
                    photo instead. The rear camera usually captures documents best.
                  </p>
                </details>
                <details
                  open={Boolean(helpQuery)}
                  hidden={
                    !matchesHelp(
                      'why is a result labeled ai assisted trust wrong verify explanation tutor trusted source',
                    )
                  }
                >
                  <summary>Why is a result labeled AI-assisted?</summary>
                  <p>
                    It hasn’t been checked by our bounded algebra checker. Verify important steps
                    with a teacher or a trusted source.
                  </p>
                </details>
                <details
                  open={Boolean(helpQuery)}
                  hidden={
                    !matchesHelp(
                      'how do i save or delete work saved library export account session settings',
                    )
                  }
                >
                  <summary>How do I save or delete work?</summary>
                  <p>
                    Sign in to save results. Library has export and deletion actions. Settings
                    includes account export, session revocation and deletion.
                  </p>
                </details>
              </section>
              <Contact />
            </div>
          </>
        ) : page === 'share' ? (
          <>
            <PageHeading
              eyebrow="SHARED STUDY NOTE"
              title={shared?.title || 'A little shared understanding.'}
            />
            <ErrorNotice error={task.error} />
            {shared && (
              <article className="panel">
                <p className="badge">Read-only shared snapshot</p>
                <MathContent>
                  {shared.payload.explanation ||
                    shared.payload.studyNotes ||
                    shared.payload.revised ||
                    shared.payload.original ||
                    shared.payload.content}
                </MathContent>
                {shared.payload.steps?.map((s, i) => (
                  <div className="step-card" key={i}>
                    <MathContent>{s.expression}</MathContent>
                    <p>{s.reason}</p>
                  </div>
                ))}
                <p className="muted">
                  Original uploads and account details are not included. AI material can be
                  incorrect.
                </p>
              </article>
            )}
          </>
        ) : (
          <div className="empty not-found">
            <span className="giant-number">404</span>
            <h1>This page wandered off.</h1>
            <p>Let’s find your next step.</p>
            <div className="button-row">
              <Link className="button primary" to="/app">
                Back to Today
              </Link>
              <Link className="button" to="/app/library">
                Open Library
              </Link>
            </div>
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}
PublicPages.propTypes = { page: PropTypes.string };
