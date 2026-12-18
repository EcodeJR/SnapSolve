import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import PropTypes from 'prop-types';
import { FiArrowRight, FiBookOpen, FiFileText, FiPlus } from 'react-icons/fi';
import { PageHeading, Field, Empty, ErrorNotice, MathContent, useTask } from './ui';
import { useAuth } from './context';
import { get, post, patch, remove } from '../utils/api';
export default function Subjects({ source = false }) {
  const { id } = useParams(),
    { user } = useAuth(),
    task = useTask();
  const { setError } = task;
  const [items, setItems] = useState([]),
    [detail, setDetail] = useState(null),
    [notice, setNotice] = useState(''),
    [title, setTitle] = useState(''),
    [content, setContent] = useState(''),
    [question, setQuestion] = useState(''),
    [answer, setAnswer] = useState(null),
    [goal, setGoal] = useState(''),
    [examDate, setExamDate] = useState(''),
    [minutes, setMinutes] = useState(15);
  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    setDetail(null);
    get(id ? (source ? '/main/sources/' : '/main/subjects/') + id : '/main/subjects', {
      signal: controller.signal,
    })
      .then((value) => (id ? setDetail(value) : setItems(value)))
      .catch((error) => {
        if (error.code !== 'ERR_CANCELED') setError(error);
      });
    return () => controller.abort();
  }, [user, id, source, setError]);
  const addSubject = (e) => {
    e.preventDefault();
    task.run(async () => {
      const result = await post('/main/subjects', {
        title,
        goal: goal || undefined,
        examDate: examDate || undefined,
        minutes: Number(minutes),
      });
      setItems([result, ...items]);
      setTitle('');
      setGoal('');
      setNotice('Subject added. Bring in a source or start with a question.');
    });
  };
  const addSource = (e) => {
    e.preventDefault();
    task.run(async () => {
      const result = await post('/main/subjects/' + id + '/sources', { title, content });
      setDetail({ ...detail, sources: [...detail.sources, result] });
      setTitle('');
      setContent('');
      setNotice('Source saved. You can read it or ask about its passages.');
    });
  };
  const loadText = async (file) => {
    if (!file) return;
    task.run(async () => {
      let extracted;
      if (/\.pdf$/i.test(file.name)) {
        if (file.size > 10 * 1024 * 1024) throw new Error('Choose a PDF under 10 MB.');
        const pdfjs = await import('pdfjs-dist');
        const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
        const document = await pdfjs.getDocument({
          data: new Uint8Array(await file.arrayBuffer()),
          isEvalSupported: false,
        }).promise;
        try {
          if (document.numPages > 50) throw new Error('Choose a PDF with 50 pages or fewer.');
          const pages = [];
          for (let i = 1; i <= document.numPages; i++) {
            const page = await document.getPage(i);
            const value = await page.getTextContent();
            pages.push('[Page ' + i + ']\n' + value.items.map((item) => item.str).join(' '));
          }
          extracted = pages.join('\n\n');
          if (extracted.replace(/\[Page \d+\]/g, '').trim().length < 10)
            throw new Error(
              'This PDF has no readable text. Paste a transcription or use image capture.',
            );
        } finally {
          await document.destroy();
        }
      } else {
        if (!/\.(txt|md)$/i.test(file.name) || file.size > 200000)
          throw new Error('Choose a .txt or .md file under 200 KB, or a PDF under 10 MB.');
        extracted = await file.text();
      }
      if (extracted.length > 50000)
        throw new Error('This source exceeds 50,000 characters. Import a shorter section.');
      setTitle(file.name.replace(/\.[^.]+$/, '').slice(0, 100));
      setContent(extracted);
      setNotice(
        'Text extracted on this device. Check it below before saving. The original file is not uploaded.',
      );
    });
  };
  return (
    <>
      <PageHeading
        eyebrow="A HOME FOR YOUR IDEAS"
        title={
          detail?.title ||
          (source
            ? 'Your source material.'
            : id
              ? 'Your subject.'
              : 'Connect the things you’re learning.')
        }
        action={
          <Link className="button small" to="/app/subjects">
            All subjects <FiArrowRight />
          </Link>
        }
      >
        {source
          ? 'Read the original. Ask a question. Check the supporting passage.'
          : 'Keep your questions and source notes together, with a goal that fits your time.'}
      </PageHeading>
      <ErrorNotice error={task.error} />
      {notice && (
        <div role="status" className="notice">
          {notice}
        </div>
      )}
      {!user ? (
        <Empty
          title="Give your learning a place to live."
          action={
            <Link className="button primary" to="/signin">
              Sign in to organize subjects
            </Link>
          }
        >
          Sources and subject workspaces are private to your account.
        </Empty>
      ) : source && detail ? (
        <div className="source-layout">
          <article className="panel source-reader">
            <p className="badge">ORIGINAL SOURCE</p>
            {detail.content
              .split(/\n\s*\n/)
              .filter(Boolean)
              .map((paragraph, i) => (
                <section className="source-paragraph" id={'passage-' + (i + 1)} key={i}>
                  <span>{i + 1}</span>
                  <p>{paragraph}</p>
                </section>
              ))}
          </article>
          <aside className="panel stack">
            <h2>Ask about this source</h2>
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                task.run(async (signal) =>
                  setAnswer(await post('/main/sources/' + id + '/ask', { question }, { signal })),
                );
              }}
            >
              <Field
                label="Your question"
                as="textarea"
                rows={4}
                maxLength={1000}
                required
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
              />
              <button className="button primary" disabled={task.busy}>
                Ask with references <FiArrowRight />
              </button>
            </form>
            {answer && (
              <>
                <MathContent>{answer.answer}</MathContent>
                <p className="muted">{answer.verification}</p>
                {answer.citations.map((c) => (
                  <a className="citation-card" key={c.id} href={'#passage-' + c.id}>
                    <strong>Passage {c.id}</strong>
                    <span>{c.content.slice(0, 250)}</span>
                  </a>
                ))}
              </>
            )}
          </aside>
        </div>
      ) : id && detail ? (
        <>
          <StudyPlan key={id} subject={detail} />
          <div className="subject-overview panel">
            <div>
              <span className="badge">YOUR GOAL</span>
              <h2>{detail.goal || 'Build understanding, one question at a time.'}</h2>
              <p>
                {detail.minutes || 15} minutes per study session
                {detail.examDate ? ' · Target date: ' + detail.examDate : ''}
              </p>
              <p className="muted">
                Suggested next session: a short review, one focused question, then explain the idea
                in your own words. This is a planning template, not a curriculum coverage claim.
              </p>
            </div>
            <Link className="button primary" to="/app/practice">
              Start a little practice <FiArrowRight />
            </Link>
          </div>
          <div className="subject-grid">
            <section className="panel stack">
              <h2>Your sources</h2>
              {detail.sources.length ? (
                detail.sources.map((s) => (
                  <div className="resource-row" key={s._id}>
                    <Link to={'/app/sources/' + s._id}>
                      <FiFileText />
                      {s.title}
                    </Link>
                    <button
                      className="text-button danger"
                      onClick={() => {
                        if (window.confirm('Delete this source text permanently?'))
                          task.run(async () => {
                            await remove('/main/sources/' + s._id);
                            setDetail({
                              ...detail,
                              sources: detail.sources.filter((item) => item._id !== s._id),
                            });
                            setNotice('Source deleted.');
                          });
                      }}
                    >
                      Delete
                    </button>
                  </div>
                ))
              ) : (
                <p className="muted">
                  Add source notes, then ask questions with passage references.
                </p>
              )}
              <Link className="button" to={'/app/library?subjectId=' + id}>
                Find saved work
              </Link>
            </section>
            <form className="panel stack" onSubmit={addSource}>
              <h2>Add a source note</h2>
              <Field
                label="Import a text file (optional)"
                type="file"
                accept=".txt,.md,.pdf"
                onChange={(e) => loadText(e.target.files[0])}
                hint="Text, Markdown and text-based PDFs are supported. Check extracted text before saving."
              />
              <Field
                label="Source title"
                required
                value={title}
                maxLength={100}
                onChange={(e) => setTitle(e.target.value)}
              />
              <Field
                label="Source text"
                as="textarea"
                rows={8}
                value={content}
                maxLength={50000}
                required
                onChange={(e) => setContent(e.target.value)}
              />
              <small className="muted">
                Upload only material you’re allowed to use. Up to 50,000 characters.
              </small>
              <button className="button primary" disabled={task.busy}>
                Save source <FiPlus />
              </button>
            </form>
          </div>
        </>
      ) : (
        <div className="subject-grid">
          <section className="subject-cards">
            {items.length ? (
              items.map((item) => (
                <Link
                  className="panel subject-card"
                  key={item._id}
                  to={'/app/subjects/' + item._id}
                >
                  <span className="card-icon">
                    <FiBookOpen />
                  </span>
                  <h2>{item.title}</h2>
                  <p>{item.goal || 'A little space to build understanding.'}</p>
                  <span>
                    {item.minutes || 15} minute sessions <FiArrowRight />
                  </span>
                </Link>
              ))
            ) : (
              <Empty title="Start with one subject.">
                Your notes, questions and source material can grow from there.
              </Empty>
            )}
          </section>
          <form className="panel stack" onSubmit={addSubject}>
            <h2>Create a subject space</h2>
            <Field
              label="Subject"
              value={title}
              maxLength={100}
              required
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Mathematics"
            />
            <Field
              label="Learning goal (optional)"
              value={goal}
              maxLength={500}
              onChange={(e) => setGoal(e.target.value)}
            />
            <div className="form-grid">
              <Field
                label="Target date (optional)"
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
              />
              <Field
                label="Minutes per session"
                type="number"
                min={5}
                max={180}
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
              />
            </div>
            <button className="button primary" disabled={task.busy}>
              Create subject <FiPlus />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
Subjects.propTypes = { source: PropTypes.bool };
function StudyPlan({ subject }) {
  const [plan, setPlan] = useState(null),
    [editing, setEditing] = useState(false),
    [goal, setGoal] = useState(subject.goal || ''),
    [date, setDate] = useState(subject.examDate || ''),
    [minutes, setMinutes] = useState(subject.minutes || 15);
  const task = useTask(),
    { setError } = task;
  useEffect(() => {
    const controller = new AbortController();
    get('/main/subjects/' + subject._id + '/plan', { signal: controller.signal })
      .then(setPlan)
      .catch((error) => {
        if (error.code !== 'ERR_CANCELED') setError(error);
      });
    return () => controller.abort();
  }, [subject._id, setError]);
  return (
    <section className="panel stack">
      <div className="section-title">
        <h2>Your next study session</h2>
        <button className="text-button" onClick={() => setEditing(!editing)}>
          {editing ? 'Close settings' : 'Adjust goal and time'}
        </button>
      </div>
      <ErrorNotice error={task.error} />
      {editing && (
        <form
          className="stack"
          onSubmit={(event) => {
            event.preventDefault();
            task.run(async () => {
              await patch('/main/subjects/' + subject._id, {
                goal: goal || 'Build confidence with linear equations',
                examDate: date,
                minutes: Number(minutes),
              });
              setPlan(await get('/main/subjects/' + subject._id + '/plan'));
              setEditing(false);
            });
          }}
        >
          <Field
            label="Session goal"
            value={goal}
            maxLength={500}
            onChange={(event) => setGoal(event.target.value)}
          />
          <Field
            label="Target date"
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
          <Field
            label="Available minutes"
            type="number"
            min={5}
            max={180}
            value={minutes}
            onChange={(event) => setMinutes(event.target.value)}
          />
          <button className="button" disabled={task.busy}>
            Save plan
          </button>
        </form>
      )}
      {plan && (
        <>
          <p>
            <strong>Objective:</strong> {plan.objective}
          </p>
          <p className="muted">
            {plan.scope}{' '}
            {plan.evidence.attempts < 3
              ? 'Start with three independent attempts to establish a baseline.'
              : plan.evidence.correct +
                ' correct out of ' +
                plan.evidence.attempts +
                ' recent independent attempts in this subject.'}
          </p>
          <ol>
            {plan.tasks.map((item) => (
              <li key={item.title}>
                <Link to={item.path}>{item.title}</Link> · {item.minutes} minutes
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
StudyPlan.propTypes = { subject: PropTypes.object.isRequired };
