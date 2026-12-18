import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import PropTypes from 'prop-types';
import {
  FiArrowRight,
  FiArrowUpRight,
  FiBookOpen,
  FiCheck,
  FiClock,
  FiLayers,
  FiZap,
} from 'react-icons/fi';
import { useAuth } from './context';
import { PageHeading, Field, Empty, ErrorNotice, MathContent, useTask, useDraft } from './ui';
import { get, post, patch } from '../utils/api';
import ConceptLab from './ConceptLab';
const makeQuestion = (seed) => {
  const a = 2 + (Math.abs(seed) % 7),
    answer = 2 + (Math.floor(Math.abs(seed) / 7) % 10),
    b = 1 + (Math.abs(seed) % 9);
  return {
    seed,
    problem: a + 'x + ' + b + ' = ' + (a * answer + b),
    topic: 'Linear equations',
    answer,
    hints: ['Subtract ' + b + ' from both sides.', 'Divide both sides by ' + a + '.'],
  };
};
const readQueue = () => {
  try {
    return JSON.parse(localStorage.getItem('ss:attempt-queue') || '[]');
  } catch {
    return [];
  }
};
function numberAnswer(value) {
  const raw = value.replace(/^x\s*=\s*/i, '').trim();
  if (/^-?\d+(\.\d+)?$/.test(raw)) return Number(raw);
  const match = raw.match(/^(-?\d+)\s*\/\s*(-?\d+)$/);
  return match && Number(match[2]) !== 0 ? Number(match[1]) / Number(match[2]) : NaN;
}
export default function Learning({ page }) {
  const [params] = useSearchParams(),
    subjectId = params.get('subjectId');
  const { user, refresh } = useAuth(),
    task = useTask();
  const [progress, setProgress] = useState(null),
    [items, setItems] = useState([]),
    [reviews, setReviews] = useState([]),
    [question, setQuestion] = useDraft('practice-question', makeQuestion(Date.now() % 10000)),
    [answer, setAnswer] = useDraft('practice-answer', ''),
    [hint, setHint] = useDraft('practice-hint', 0),
    [difficulty, setDifficulty] = useDraft('practice-difficulty', 'okay'),
    [result, setResult] = useDraft('practice-result', null),
    [reviewId, setReviewId] = useDraft('practice-review', null),
    [completed, setCompleted] = useDraft('practice-completed', 0),
    [notice, setNotice] = useState(''),
    [explanation, setExplanation] = useState(''),
    [feedback, setFeedback] = useState(null),
    [goal, setGoal] = useState('');
  const [queue, setQueue] = useState(readQueue),
    [downloaded, setDownloaded] = useState(() => {
      try {
        return JSON.parse(localStorage.getItem('ss:practice-set') || '[]');
      } catch {
        return [];
      }
    });
  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    get('/main/progress', { signal: controller.signal }).then(setProgress).catch(task.setError);
    get('/main/reviews', { signal: controller.signal })
      .then(setReviews)
      .catch(() => {});
    if (page === 'today')
      get('/main/artifacts', { signal: controller.signal })
        .then((data) => setItems(data.items.slice(0, 3)))
        .catch(() => {});
    return () => controller.abort();
  }, [user, page, completed, task.setError]);
  const next = () => {
    setQuestion(makeQuestion((Date.now() % 10000) + completed));
    setAnswer('');
    setHint(0);
    setResult(null);
    setReviewId(null);
  };
  const submit = (e) => {
    e.preventDefault();
    task.run(async () => {
      const value = numberAnswer(answer);
      if (!Number.isFinite(value)) throw new Error('Enter a number, fraction, or x = 5.');
      const attempt = {
        problem: question.problem,
        answer,
        assisted: hint > 0,
        seed: question.seed,
        clientId: crypto.randomUUID(),
        difficulty,
        ...(subjectId && user ? { subjectId } : {}),
        ...(reviewId ? { reviewId } : {}),
      };
      let assessed;
      if (!navigator.onLine) {
        if (!question.answer) throw new Error('Connect to check this saved review question.');
        assessed = {
          correct: Math.abs(value - question.answer) < 1e-7,
          answer: 'x = ' + question.answer,
          explanation: 'Subtract the constant term, then divide by the coefficient of x.',
          assisted: hint > 0,
        };
        if (user) {
          const remaining = [...queue, attempt].slice(-100);
          localStorage.setItem('ss:attempt-queue', JSON.stringify(remaining));
          setQueue(remaining);
          setNotice('Checked on this device. Your attempt is queued for sync.');
        }
      } else assessed = await post('/main/attempts', attempt);
      setResult(assessed);
      setCompleted(completed + 1);
    });
  };
  const sync = () =>
    task.run(async () => {
      const pending = [...queue];
      let synced = 0;
      while (pending.length) {
        await post('/main/attempts', pending[0]);
        pending.shift();
        synced++;
        localStorage.setItem('ss:attempt-queue', JSON.stringify(pending));
        setQueue([...pending]);
      }
      setNotice(synced + ' attempts synced.');
    });
  const startReview = (review) => {
    setQuestion({
      problem: review.problem,
      topic: review.topic,
      hints: [
        'Collect the x terms and constants on opposite sides.',
        'Apply the same operation to both sides.',
      ],
    });
    setReviewId(review._id);
    setAnswer('');
    setHint(0);
    setResult(null);
  };
  const heading =
    page === 'today'
      ? ['YOUR NEXT CLEAR MOMENT', 'A good day to figure something out.']
      : page === 'practice'
        ? ['SMALL REPS. STRONGER UNDERSTANDING.', 'Make it click. Then make it stick.']
        : ['PROGRESS, WITH PERSPECTIVE', 'See the understanding you’re building.'];
  return (
    <>
      <PageHeading
        eyebrow={heading[0]}
        title={heading[1]}
        action={
          page === 'today' ? (
            <span className="date-label">
              {new Intl.DateTimeFormat(undefined, {
                month: 'short',
                day: 'numeric',
                weekday: 'short',
              }).format(new Date())}
            </span>
          ) : null
        }
      >
        {page === 'today'
          ? user
            ? 'Welcome back, ' + user.name + '. Pick up a question, or find a new place to start.'
            : 'You don’t need all the answers. Start with one question.'
          : page === 'practice'
            ? 'A little independent practice can turn an explanation into understanding.'
            : 'Real attempts, honest feedback. No invented readiness scores.'}
      </PageHeading>
      <ErrorNotice error={task.error} />
      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
      {page === 'today' ? (
        <>
          {user && !user.preferences?.onboarded && (
            <section className="onboarding panel">
              <span className="badge">MAKE THIS SPACE YOURS</span>
              <h2>What would you like to get better at?</h2>
              <form
                className="button-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  task.run(async () => {
                    await patch('/main/settings', {
                      preferences: {
                        goal: goal || 'Build confidence with one question at a time',
                        onboarded: true,
                      },
                    });
                    await refresh();
                  });
                }}
              >
                <Field
                  label="Your learning goal (optional)"
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  maxLength={500}
                  placeholder="e.g. Feel confident solving equations"
                />
                <button className="button primary">Save & continue</button>
                <button
                  type="button"
                  className="text-button"
                  onClick={() =>
                    task.run(async () => {
                      await patch('/main/settings', { preferences: { onboarded: true } });
                      await refresh();
                    })
                  }
                >
                  Skip for now
                </button>
              </form>
            </section>
          )}
          <section className="today-feature">
            <div>
              <span className="badge">ONE QUESTION IS A GREAT START</span>
              <h2>
                Got a question
                <br />
                on your mind?
              </h2>
              <p>
                Bring the part that’s confusing.
                <br />
                We’ll work through the next step together.
              </p>
              <Link className="button primary" to="/app/capture">
                Capture a question <FiArrowUpRight />
              </Link>
            </div>
            <div className="today-notebook" aria-hidden="true">
              <span>LET’S FIGURE IT OUT</span>
              <p>2(x + 3) = 18</p>
              <div>
                <FiCheck /> Start with what you know.
              </div>
              <div>
                <FiZap /> Take one useful step.
              </div>
              <span className="hand-note">you’ve got a place to start ↗</span>
            </div>
          </section>
          <div className="dashboard-cards">
            <Link className="panel dashboard-card" to="/app/practice">
              <span className="card-icon">
                <FiLayers />
              </span>
              <h3>A little practice</h3>
              <p>
                {progress?.due
                  ? progress.due + ' review questions are ready.'
                  : 'Try a checked algebra question at your own pace.'}
              </p>
              <span>
                Start practicing <FiArrowRight />
              </span>
            </Link>
            <Link className="panel dashboard-card" to="/app/study">
              <span className="card-icon amber">
                <FiBookOpen />
              </span>
              <h3>Explore an idea</h3>
              <p>Turn your next topic into notes and questions.</p>
              <span>
                Build a study guide <FiArrowRight />
              </span>
            </Link>
            <Link className="panel dashboard-card" to="/app/writing">
              <span className="card-icon green">
                <FiZap />
              </span>
              <h3>Find clearer words</h3>
              <p>Useful feedback that keeps your writing yours.</p>
              <span>
                Review your writing <FiArrowRight />
              </span>
            </Link>
          </div>
          <section className="recent-work">
            <div className="section-title">
              <h2>Pick up where you left off.</h2>
              <Link className="text-button" to="/app/library">
                View Library <FiArrowRight />
              </Link>
            </div>
            {items.length ? (
              <div className="artifact-list">
                {items.map((item) => (
                  <Link
                    className="artifact-row"
                    key={item._id}
                    to={
                      item.kind === 'note'
                        ? '/app/library?open=' + item._id
                        : '/app/' +
                          ({ problem: 'problems', study: 'study', writing: 'writing' }[item.kind] ||
                            'library') +
                          '/' +
                          item._id
                    }
                  >
                    <FiBookOpen />
                    <strong>{item.title}</strong>
                    <span className="badge">{item.kind}</span>
                    <FiArrowRight />
                  </Link>
                ))}
              </div>
            ) : (
              <div className="empty-row">
                <FiClock />
                <p>Your recent discoveries will show up here.</p>
                <Link to="/app/capture?sample=1">
                  Try a sample <FiArrowRight />
                </Link>
              </div>
            )}
          </section>
        </>
      ) : page === 'practice' ? (
        <>
          <div className="practice-layout">
            <aside className="stack">
              <div className="panel soft-panel">
                <span className="badge">LINEAR EQUATIONS</span>
                <h2>Build a little confidence.</h2>
                <p>Try without a hint first. There’s no timer, and help is here if you need it.</p>
                <p className="muted">This session: {completed} completed</p>
                <button className="button" onClick={next}>
                  New question
                </button>
              </div>
              <div className="panel">
                <h3>Ready for review</h3>
                {reviews.length ? (
                  reviews.map((review) => (
                    <button
                      className="review-link"
                      key={review._id}
                      onClick={() => startReview(review)}
                    >
                      {review.problem} <FiArrowRight />
                    </button>
                  ))
                ) : (
                  <p className="muted">
                    Save a mistake after checking your working to create a review.
                  </p>
                )}
              </div>
              <div className="panel">
                <h3>Take a little practice offline.</h3>
                <p className="muted">
                  Download a set to this device. New AI requests still need a connection.
                </p>
                <button
                  className="button small"
                  onClick={() => {
                    const set = Array.from({ length: 10 }, (_, i) =>
                      makeQuestion((Date.now() % 10000) + i),
                    );
                    localStorage.setItem('ss:practice-set', JSON.stringify(set));
                    setDownloaded(set);
                    setNotice('Ten checked questions saved on this device.');
                  }}
                >
                  Download 10 questions
                </button>
                {downloaded.length > 0 && (
                  <button
                    className="text-button"
                    onClick={() => {
                      setQuestion(downloaded[completed % downloaded.length]);
                      setAnswer('');
                      setHint(0);
                      setResult(null);
                      setReviewId(null);
                    }}
                  >
                    Use downloaded set
                  </button>
                )}
                {queue.length > 0 && (
                  <button className="text-button" disabled={!user || task.busy} onClick={sync}>
                    Sync {queue.length} pending attempts
                  </button>
                )}
              </div>
            </aside>
            <section className="panel practice-card">
              <div className="section-title">
                <span className="badge checked">
                  <FiCheck /> Deterministic answer check
                </span>
                <span className="muted">{reviewId ? 'SAVED REVIEW' : 'YOUR NEXT QUESTION'}</span>
              </div>
              <p>Solve for x.</p>
              <div className="practice-equation">{question.problem}</div>
              <form onSubmit={submit} className="stack">
                <Field
                  label="Your answer"
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  required
                  maxLength={100}
                  placeholder="x = …"
                  disabled={Boolean(result)}
                  hint="A number or fraction is fine too."
                />
                <Field
                  label="How does this question feel?"
                  as="select"
                  value={difficulty}
                  disabled={Boolean(result)}
                  onChange={(event) => setDifficulty(event.target.value)}
                >
                  <option value="easy">Comfortable</option>
                  <option value="okay">Some thought needed</option>
                  <option value="hard">Difficult — review tomorrow</option>
                </Field>
                {reviewId && (
                  <small className="muted">
                    Correct independent reviews use 1, 3, 7, 14, then 30 day intervals. Assisted,
                    difficult or incorrect questions return in one day.
                  </small>
                )}
                <div className="button-row">
                  <button className="button primary" disabled={task.busy || Boolean(result)}>
                    Check answer <FiCheck />
                  </button>
                  <button
                    type="button"
                    className="button"
                    disabled={Boolean(result)}
                    onClick={() => setHint(Math.min(question.hints.length, hint + 1))}
                  >
                    <FiZap />A little hint
                  </button>
                </div>
              </form>
              {question.hints.slice(0, hint).map((h, i) => (
                <div className="hint-card" key={i}>
                  <span>HINT {i + 1}</span>
                  <p>{h}</p>
                </div>
              ))}
              {result && (
                <div className={'notice ' + (result.correct ? 'success' : '')} role="status">
                  <h3>
                    {result.correct
                      ? 'That’s it. You found your way.'
                      : 'A useful moment to learn from.'}
                  </h3>
                  <p>{result.explanation}</p>
                  <strong>{result.answer}</strong>
                  <p>
                    {result.assisted
                      ? 'Completed with a hint. Try another one independently.'
                      : 'An independent attempt — useful evidence of your understanding.'}
                  </p>
                  <div className="button-row">
                    <button className="button primary" onClick={next}>
                      Try another <FiArrowRight />
                    </button>
                    {user && !result.correct && (
                      <button
                        className="button"
                        onClick={() =>
                          task.run(async () => {
                            await post('/main/mistakes', {
                              problem: question.problem,
                              working: answer,
                              diagnosis:
                                'Review isolating x: subtract the constant, then divide by the coefficient.',
                            });
                            setNotice('Mistake saved and review scheduled.');
                          })
                        }
                      >
                        Save for review
                      </button>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>
          <section className="panel explain-back" id="explain-back">
            <span className="badge">EXPLAIN IT BACK</span>
            <h2>How would you explain solving an equation to a friend?</h2>
            <p className="muted">
              Put the idea in your own words. The tutor will help you find gaps in the reasoning.
            </p>
            <Field
              label="Your explanation"
              as="textarea"
              rows={4}
              maxLength={6000}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
            />
            <button
              className="button"
              disabled={!explanation.trim() || task.busy}
              onClick={() =>
                task.run(async (signal) =>
                  setFeedback(
                    await post(
                      '/main/explain-back',
                      { concept: 'Solving linear equations', explanation },
                      { signal },
                    ),
                  ),
                )
              }
            >
              Get feedback <FiArrowRight />
            </button>
            {feedback && (
              <div className="notice">
                <MathContent>{feedback.feedback}</MathContent>
                <strong>{feedback.nextQuestion}</strong>
              </div>
            )}
          </section>
          <div style={{ marginTop: 25 }}>
            <ConceptLab />
          </div>
        </>
      ) : !user ? (
        <Empty
          title="Understanding grows one attempt at a time."
          action={
            <Link className="button primary" to="/signin">
              Sign in to track your learning
            </Link>
          }
        >
          Save independent attempts and see the evidence here.
        </Empty>
      ) : (
        <>
          <div className="metric-grid">
            {[
              [progress?.attempts || 0, 'Recent attempts', FiBookOpen],
              [progress?.independent || 0, 'Independent attempts', FiCheck],
              [progress?.assisted || 0, 'Attempts with hints', FiZap],
              [progress?.due || 0, 'Reviews ready', FiLayers],
            ].map(([value, label, Icon]) => (
              <div className="panel metric" key={label}>
                <Icon />
                <strong>{value}</strong>
                <span>{label}</span>
              </div>
            ))}
          </div>
          <div className="notice">
            {progress?.evidence || 'Complete a few independent attempts to begin.'}{' '}
            {progress?.window && <small>{progress.window}.</small>}
          </div>
          <section className="panel">
            <div className="section-title">
              <h2>Linear equations</h2>
              <Link to="/app/practice" className="button small">
                Keep practicing <FiArrowRight />
              </Link>
            </div>
            <p>
              {progress?.independentCorrect || 0} correct of {progress?.independent || 0}{' '}
              independent attempts. Assisted attempts are counted separately.
            </p>
            <div className="evidence-bar" aria-hidden="true">
              <span
                style={{
                  width:
                    (progress?.independent
                      ? (100 * progress.independentCorrect) / progress.independent
                      : 0) + '%',
                }}
              />
            </div>
            <p className="muted">
              This describes recent practice. It doesn’t predict an exam result or imply mastery of
              a whole subject.
            </p>
          </section>
          <section className="panel">
            <h2>Your recent attempts</h2>
            <div className="table-scroll">
              <table>
                <caption className="sr-only">Recent practice evidence</caption>
                <thead>
                  <tr>
                    <th scope="col">Question</th>
                    <th scope="col">Result</th>
                    <th scope="col">Help used</th>
                    <th scope="col">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {progress?.recent.map((a) => (
                    <tr key={a._id}>
                      <td>{a.problem}</td>
                      <td>{a.correct ? 'Correct' : 'Needs review'}</td>
                      <td>{a.assisted ? 'With hint' : 'Independent'}</td>
                      <td>{new Date(a.createdAt).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!progress?.recent.length && (
              <p className="muted">Your first attempt is a great place to start.</p>
            )}
          </section>
        </>
      )}
    </>
  );
}
Learning.propTypes = { page: PropTypes.string };
