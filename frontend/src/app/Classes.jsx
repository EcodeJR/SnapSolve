import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useAuth } from './context';
import { PageHeading, Field, ErrorNotice, Empty, MathContent, useDraft, useTask } from './ui';
import { get, post, remove } from '../utils/api';
export default function Classes() {
  const { user } = useAuth(),
    { id } = useParams(),
    navigate = useNavigate(),
    task = useTask(),
    { setError } = task;
  const [items, setItems] = useState([]),
    [detail, setDetail] = useState(null),
    [title, setTitle] = useState(''),
    [code, setCode] = useState(''),
    [notice, setNotice] = useState(''),
    [problem, setProblem] = useState('');
  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    setDetail(null);
    get('/main/classes' + (id ? '/' + id : ''), { signal: controller.signal })
      .then((value) => (id ? setDetail(value) : setItems(value)))
      .catch((error) => {
        if (error.code !== 'ERR_CANCELED') setError(error);
      });
    return () => controller.abort();
  }, [id, user, setError]);
  return (
    <>
      <PageHeading
        eyebrow="A SMALL CLASSROOM PILOT"
        title={detail?.title || 'Learn a little, together.'}
      >
        Assignments are shared with your class. Your private study work stays private.
      </PageHeading>
      <ErrorNotice error={task.error} />
      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
      {!user ? (
        <Empty
          title="Join your class when you’re ready."
          action={
            <Link className="button primary" to="/signin">
              Sign in
            </Link>
          }
        >
          Class access requires an account and an invite code.
        </Empty>
      ) : !id ? (
        <div className="subject-grid">
          <section className="stack">
            {items.map((item) => (
              <Link className="panel" key={item._id} to={'/app/classes/' + item._id}>
                <span className="badge">{item.role}</span>
                <h2>{item.title}</h2>
              </Link>
            ))}
            {!items.length && (
              <p className="muted">Create a small class pilot or join with an invite code.</p>
            )}
          </section>
          <div className="stack">
            <form
              className="panel stack"
              onSubmit={(e) => {
                e.preventDefault();
                task.run(async () => {
                  const result = await post('/main/classes', { title });
                  setNotice('Class created. Invite code: ' + result.code);
                  setItems([{ _id: result.id, title, role: 'teacher' }, ...items]);
                });
              }}
            >
              <h2>Create a class</h2>
              <Field
                label="Class name"
                required
                maxLength={100}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <button className="button primary" disabled={task.busy}>
                Create class
              </button>
            </form>
            <form
              className="panel stack"
              onSubmit={(e) => {
                e.preventDefault();
                task.run(async () => {
                  const result = await post('/main/classes/join', { code });
                  navigate('/app/classes/' + result.id);
                });
              }}
            >
              <h2>Join your class</h2>
              <Field
                label="Invite code"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                maxLength={12}
              />
              <button className="button" disabled={task.busy}>
                Join class
              </button>
            </form>
          </div>
        </div>
      ) : detail ? (
        <div className="stack">
          <Link className="text-button" to="/app/classes">
            All classes
          </Link>
          {detail.teacher && (
            <>
              <section className="panel">
                <div className="section-title">
                  <h2>{detail.members} enrolled learners</h2>
                  <button
                    className="button small"
                    onClick={() =>
                      task.run(async () =>
                        setNotice(
                          'New invite code: ' +
                            (await post('/main/classes/' + id + '/invite', {})).code,
                        ),
                      )
                    }
                  >
                    Rotate invite code
                  </button>
                </div>
                <p className="muted">
                  This pilot supports linear equations. Invite only learners for whom you have
                  appropriate permission. Review questions before assigning them.
                </p>
              </section>
              <form
                className="panel stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  task.run(async () => {
                    const result = await post('/main/classes/' + id + '/assignments', {
                      title,
                      problem,
                    });
                    setDetail({ ...detail, assignments: [result, ...detail.assignments] });
                    setTitle('');
                    setProblem('');
                  });
                }}
              >
                <h2>Assign a checked question</h2>
                <Field
                  label="Assignment title"
                  value={title}
                  maxLength={100}
                  required
                  onChange={(e) => setTitle(e.target.value)}
                />
                <Field
                  label="Linear equation in x"
                  value={problem}
                  maxLength={300}
                  required
                  onChange={(e) => setProblem(e.target.value)}
                />
                <button className="button primary" disabled={task.busy}>
                  Add assignment
                </button>
              </form>
            </>
          )}
          {detail.assignments.map((assignment) => (
            <article className="panel stack" key={assignment._id}>
              <span className="badge">ASSIGNMENT</span>
              <h2>{assignment.title}</h2>
              <MathContent>{assignment.problem}</MathContent>
              {assignment.instructions && <p>{assignment.instructions}</p>}
              {!detail.teacher && (
                <AssignmentSubmission
                  classId={id}
                  assignmentId={assignment._id}
                  previous={detail.submissions.find((s) => s.assignmentId === assignment._id)}
                />
              )}
            </article>
          ))}
          {detail.teacher && (
            <section className="panel">
              <h2>Assigned-work feedback</h2>
              <ul>
                {detail.assignments.map((assignment) => {
                  const submissions = detail.submissions.filter(
                    (item) => item.assignmentId === assignment._id,
                  );
                  return (
                    <li key={assignment._id}>
                      {assignment.title}: {submissions.filter((item) => !item.correct).length} of{' '}
                      {submissions.length} answers need review;{' '}
                      {
                        submissions.filter((item) => item.workingCheck?.status === 'incorrect')
                          .length
                      }{' '}
                      show a step that changes the solution;{' '}
                      {submissions.filter((item) => item.assisted).length} used help.
                    </li>
                  );
                })}
              </ul>
              <p className="muted">
                Only class submissions appear here. These results do not summarize students’ private
                tutor conversations.
              </p>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Learner</th>
                      <th>Assignment</th>
                      <th>Answer</th>
                      <th>Outcome</th>
                      <th>Help used</th>
                      <th>Submitted working</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.submissions.map((s) => (
                      <tr key={s._id}>
                        <td>{s.studentName}</td>
                        <td>
                          {detail.assignments.find((a) => a._id === s.assignmentId)?.title ||
                            'Assignment'}
                        </td>
                        <td>{s.answer}</td>
                        <td>{s.correct ? 'Correct' : 'Needs review'}</td>
                        <td>{s.assisted ? 'Assisted' : 'Independent'}</td>
                        <td>
                          <details>
                            <summary>{s.workingCheck?.status || 'Not assessed'}</summary>
                            <p className="plain-text">{s.working}</p>
                            <p>{s.workingCheck?.feedback}</p>
                          </details>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button
                className="text-button danger"
                onClick={() => {
                  if (
                    window.confirm('Permanently delete this class and its assigned-work records?')
                  )
                    task.run(async () => {
                      await remove('/main/classes/' + id);
                      navigate('/app/classes');
                    });
                }}
              >
                Delete class and submissions
              </button>
            </section>
          )}
        </div>
      ) : (
        <p role="status">Opening class…</p>
      )}
    </>
  );
}
function AssignmentSubmission({ classId, assignmentId, previous }) {
  const [draft, setDraft] = useDraft('assignment:' + assignmentId, {
    answer: previous?.answer || '',
    working: previous?.working || '',
    assisted: previous?.assisted || false,
  });
  const [feedback, setFeedback] = useState(null),
    task = useTask();
  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        task.run(async (signal) =>
          setFeedback(
            await post(
              '/main/classes/' + classId + '/assignments/' + assignmentId + '/submit',
              draft,
              { signal },
            ),
          ),
        );
      }}
    >
      <Field
        label="Your answer"
        required
        maxLength={300}
        value={draft.answer}
        onChange={(event) => setDraft({ ...draft, answer: event.target.value })}
      />
      <Field
        label="Your working"
        as="textarea"
        rows={3}
        maxLength={4000}
        value={draft.working}
        onChange={(event) => setDraft({ ...draft, working: event.target.value })}
      />
      <label className="check-row">
        <input
          type="checkbox"
          checked={draft.assisted}
          onChange={(event) => setDraft({ ...draft, assisted: event.target.checked })}
        />
        I used help or hints
      </label>
      <ErrorNotice error={task.error} />
      <button className="button primary" disabled={task.busy}>
        {previous ? 'Update my submission' : 'Submit my work'}
      </button>
      {feedback && (
        <div className="notice" role="status">
          {feedback.feedback} {feedback.answer}
          <p>{feedback.workingCheck?.feedback}</p>
        </div>
      )}
    </form>
  );
}
AssignmentSubmission.propTypes = {
  classId: PropTypes.string.isRequired,
  assignmentId: PropTypes.string.isRequired,
  previous: PropTypes.object,
};
