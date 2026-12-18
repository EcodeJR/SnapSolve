import { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { FiArrowRight, FiCheck, FiCopy, FiSend, FiX } from 'react-icons/fi';
import {
  PageHeading,
  Field,
  MathContent,
  ErrorNotice,
  Empty,
  Status,
  useDraft,
  useTask,
} from './ui';
import { get, post, patch } from '../utils/api';
import { useAuth } from './context';
export default function StudyTools({ tool }) {
  const { id } = useParams(),
    [params] = useSearchParams(),
    navigate = useNavigate(),
    { user } = useAuth();
  const [draft, setDraft] = useDraft(tool, '');
  const [record, setRecord] = useDraft(tool + '-result:' + (id || 'new'), null),
    [messages, setMessages] = useDraft('tutor-messages:' + (id || 'guest'), []),
    [conversation, setConversation] = useState(id || null);
  const [olderMessages, setOlderMessages] = useState(null);
  const [rubric, setRubric] = useDraft('writing-rubric', ''),
    [level, setLevel] = useState('Secondary school'),
    [objective, setObjective] = useState('');
  const [tab, setTab] = useState('learn'),
    [answers, setAnswers] = useDraft('guide-answers:' + (id || 'new'), {}),
    [submitted, setSubmitted] = useDraft('guide-submitted:' + (id || 'new'), false),
    [assisted, setAssisted] = useDraft('guide-assisted:' + (id || 'new'), false),
    [editingNotes, setEditingNotes] = useState(false),
    [notes, setNotes] = useState(''),
    [revised, setRevised] = useDraft('writing-revised:' + (id || 'new'), ''),
    [undo, setUndo] = useState([]),
    [accepted, setAccepted] = useState([]),
    [notice, setNotice] = useState(''),
    [versions, setVersions] = useState([]);
  const [exercise, setExercise] = useState(null);
  const task = useTask(),
    end = useRef(null);
  const { setError } = task;
  useEffect(() => {
    if (!id) return;
    setRecord(null);
    setMessages([]);
    setConversation(id || null);
    setAccepted([]);
    setUndo([]);
    setNotice('');
    const controller = new AbortController();
    get(tool === 'tutor' ? '/main/conversations/' + id : '/main/artifacts/' + id, {
      signal: controller.signal,
    })
      .then((value) => {
        if (tool === 'tutor') {
          setMessages(value.messages);
          setOlderMessages(value.next || null);
          setConversation(value._id);
        } else {
          setRecord(value);
          setDraft(tool === 'writing' ? value.payload.original : value.payload.topic);
          setRevised(
            (previous) => previous || value.payload.revised || value.payload.original || '',
          );
          if (tool === 'writing') setRubric(value.payload.rubric || '');
        }
      })
      .catch((error) => {
        if (error.code !== 'ERR_CANCELED') setError(error);
      });
    return () => controller.abort();
  }, [id, tool, setDraft, setRubric, setRecord, setMessages, setRevised, setError]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [messages]);
  const submit = (event) => {
    event.preventDefault();
    task.run(async (signal) => {
      if (tool === 'tutor') {
        const request = draft;
        const result = await post(
          '/main/tutor',
          {
            message: request,
            ...(conversation ? { conversationId: conversation } : {}),
            context: params.get('context') || undefined,
            ...(!user
              ? {
                  guestHistory: messages
                    .slice(-12)
                    .map((m) => ({ role: m.role, content: m.content })),
                }
              : {}),
          },
          { signal },
        );
        setMessages((previous) => [
          ...previous,
          { role: 'user', content: request },
          { role: 'model', content: result.answer },
        ]);
        setConversation(result.conversationId);
        setDraft('');
        if (result.conversationId && !id)
          navigate('/app/tutor/' + result.conversationId, { replace: true });
      } else {
        const result = await post(
          tool === 'study' ? '/main/generate' : '/main/analyze',
          tool === 'study'
            ? { topic: draft, level, objective: objective || undefined }
            : { text: draft, rubric: rubric || undefined },
          { signal },
        );
        setRecord(result.artifact);
        setRevised(result.artifact.payload.original || '');
        setAccepted([]);
        setUndo([]);
        setAnswers({});
        setSubmitted(false);
        if (result.artifact._id)
          navigate('/app/' + tool + '/' + result.artifact._id, { replace: true });
      }
    });
  };
  const saveWriting = () =>
    task.run(async () => {
      if (!record._id) throw new Error('Sign in and generate a saved writing review first.');
      await patch('/main/artifacts/' + record._id, { revised });
      setNotice('Revision saved. Earlier saved versions are available below.');
    });
  const accept = (suggestion, index) => {
    if (!revised.includes(suggestion.original)) {
      setNotice('This passage changed. Review the suggestion against your current text.');
      return;
    }
    setUndo([...undo, revised]);
    setRevised(revised.replace(suggestion.original, suggestion.replacement));
    setAccepted([...accepted, index]);
  };
  const config = {
    tutor: [
      'TALK IT THROUGH',
      'A little conversation. A clearer idea.',
      'Ask about a concept, a step, or the question you’re working on.',
    ],
    study: [
      'LEARN WITH A PLAN',
      'Make room for a new idea.',
      'Useful notes, questions to try, and a path through your next topic.',
    ],
    writing: [
      'YOUR WORDS, A LITTLE CLEARER',
      'Keep your voice. Sharpen your writing.',
      'Understand each suggestion and choose what belongs in your work.',
    ],
  }[tool];
  return (
    <>
      <PageHeading
        eyebrow={config[0]}
        title={config[1]}
        action={
          <Link
            className="button small"
            to={'/app/' + tool}
            onClick={() => {
              task.cancel();
              setRecord(null);
              setDraft('');
              setMessages([]);
              setConversation(null);
              setAnswers({});
              setSubmitted(false);
              setRevised('');
            }}
          >
            New {tool === 'tutor' ? 'conversation' : tool === 'study' ? 'guide' : 'draft'} +
          </Link>
        }
      >
        {config[2]}
      </PageHeading>
      <ErrorNotice error={task.error} />
      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
      <Status
        busy={task.busy}
        onCancel={task.cancel}
        label={
          tool === 'writing'
            ? 'Reading your writing…'
            : tool === 'study'
              ? 'Preparing your study material…'
              : 'Thinking through your question…'
        }
      />
      {tool === 'tutor' ? (
        <section className="tutor-layout">
          <div className="panel tutor-context">
            <span className="badge">CONTEXT</span>
            <h2>
              {params.get('context') ? 'Your linked question' : 'An open learning conversation'}
            </h2>
            <p>
              {params.get('context') ||
                'Ask a focused question. The tutor remembers recent turns within this conversation.'}
            </p>
            <p className="muted">AI-assisted. Check important details against a trusted source.</p>
            <button
              className="text-button"
              onClick={() => {
                setMessages([]);
                setConversation(null);
                navigate('/app/tutor');
              }}
            >
              Start without this context
            </button>
          </div>
          <div className="panel chat-panel">
            <div className="chat-messages" aria-live="polite">
              {olderMessages && (
                <button
                  className="button small"
                  disabled={task.busy}
                  onClick={() =>
                    task.run(async (signal) => {
                      const value = await get(
                        '/main/conversations/' + id + '?before=' + olderMessages,
                        { signal },
                      );
                      setMessages((previous) => [...value.messages, ...previous]);
                      setOlderMessages(value.next);
                    })
                  }
                >
                  Load earlier messages
                </button>
              )}
              {!messages.length ? (
                <Empty
                  title="Where should we start?"
                  action={
                    <div className="suggestion-chips">
                      {[
                        'Help me understand linear equations',
                        'Ask me a question about fractions',
                        'How do I check my reasoning?',
                      ].map((value) => (
                        <button key={value} onClick={() => setDraft(value)}>
                          {value}
                        </button>
                      ))}
                    </div>
                  }
                >
                  A good question is already a step forward.
                </Empty>
              ) : (
                messages.map((m, i) => (
                  <article
                    className={
                      'chat-message ' + (m.role === 'user' ? 'user-message' : 'tutor-message')
                    }
                    key={m._id || i}
                  >
                    <span className="message-author">
                      {m.role === 'user' ? 'YOU' : 'SNAPSOLVE'}
                    </span>
                    <MathContent>{m.content}</MathContent>
                    {m.role !== 'user' && (
                      <button
                        className="text-button"
                        onClick={() =>
                          task.run(async () => {
                            await navigator.clipboard.writeText(m.content);
                            setNotice('Copied.');
                          })
                        }
                      >
                        <FiCopy />
                        Copy
                      </button>
                    )}
                    {m.role !== 'user' && user && (
                      <button
                        className="text-button"
                        onClick={() =>
                          task.run(async () => {
                            await post('/main/notes', {
                              title: m.content.slice(0, 80),
                              content: m.content,
                            });
                            setNotice('Saved as a note in Library.');
                          })
                        }
                      >
                        Save as note
                      </button>
                    )}
                  </article>
                ))
              )}
              <div ref={end} />
            </div>
            <form onSubmit={submit} className="chat-composer">
              <Field
                label="Your message"
                as="textarea"
                rows={3}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={6000}
                required
                disabled={task.busy}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    e.currentTarget.form.requestSubmit();
                  }
                }}
              />
              <div className="composer-actions">
                <small>Enter to send · Shift + Enter for a new line</small>
                <button className="button primary" disabled={task.busy || !draft.trim()}>
                  Send <FiSend />
                </button>
              </div>
            </form>
          </div>
        </section>
      ) : (
        <>
          <form onSubmit={submit} className="panel stack tool-setup">
            <Field
              label={
                tool === 'study' ? 'What would you like to understand?' : 'Your original writing'
              }
              as={tool === 'writing' ? 'textarea' : 'input'}
              rows={tool === 'writing' ? 8 : undefined}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={tool === 'writing' ? 16000 : 200}
              required
              placeholder={
                tool === 'study' ? 'e.g. How photosynthesis works' : 'Paste your writing here…'
              }
            />
            {tool === 'study' ? (
              <div className="form-grid">
                <Field
                  label="Learning level"
                  as="select"
                  value={level}
                  onChange={(e) => setLevel(e.target.value)}
                >
                  <option>Secondary school</option>
                  <option>University</option>
                  <option>General curiosity</option>
                </Field>
                <Field
                  label="Your goal (optional)"
                  value={objective}
                  maxLength={500}
                  onChange={(e) => setObjective(e.target.value)}
                  placeholder="What do you want to be able to do?"
                />
              </div>
            ) : (
              <Field
                label="Task or rubric (optional)"
                value={rubric}
                maxLength={2000}
                onChange={(e) => setRubric(e.target.value)}
                placeholder="e.g. A clear argument with supporting evidence"
              />
            )}
            <button className="button primary" disabled={task.busy || !draft.trim()}>
              {tool === 'study' ? 'Create study guide' : 'Review my writing'} <FiArrowRight />
            </button>
          </form>
          {!record ? (
            <Empty
              title={
                tool === 'study'
                  ? 'A topic is all you need to start.'
                  : 'Good writing still sounds like you.'
              }
            >
              {tool === 'study'
                ? 'Your guide will include notes and five questions to test your understanding.'
                : 'Suggestions will explain what could change, and why. No invented grades.'}
            </Empty>
          ) : tool === 'study' ? (
            <section className="panel">
              <p className="notice">
                {record.payload.verification ||
                  'AI-generated guide. Check important facts and question keys with a trusted source.'}
              </p>
              <div className="tabs" role="tablist" aria-label="Study guide">
                {['learn', 'practice', 'sources'].map((value) => (
                  <button
                    role="tab"
                    aria-selected={tab === value}
                    aria-controls={'guide-' + value}
                    id={'tab-' + value}
                    tabIndex={tab === value ? 0 : -1}
                    onKeyDown={(e) => {
                      if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
                        e.preventDefault();
                        const values = ['learn', 'practice', 'sources'];
                        const next =
                          values[(values.indexOf(tab) + (e.key === 'ArrowRight' ? 1 : 2)) % 3];
                        setTab(next);
                        document.getElementById('tab-' + next)?.focus();
                      }
                    }}
                    key={value}
                    onClick={() => setTab(value)}
                  >
                    {value === 'learn'
                      ? 'Study notes'
                      : value === 'practice'
                        ? 'Test yourself'
                        : 'Resources'}
                  </button>
                ))}
              </div>
              <div role="tabpanel" id={'guide-' + tab} aria-labelledby={'tab-' + tab}>
                {tab === 'learn' ? (
                  <>
                    {editingNotes ? (
                      <div className="stack">
                        <Field
                          label="Edit study notes"
                          as="textarea"
                          rows={12}
                          maxLength={20000}
                          value={notes}
                          onChange={(event) => setNotes(event.target.value)}
                        />
                        <div className="button-row">
                          <button
                            className="button"
                            disabled={task.busy}
                            onClick={() =>
                              task.run(async () => {
                                await patch('/main/artifacts/' + record._id, { studyNotes: notes });
                                setRecord({
                                  ...record,
                                  payload: { ...record.payload, studyNotes: notes },
                                });
                                setEditingNotes(false);
                                setNotice('Study notes saved.');
                              })
                            }
                          >
                            Save notes
                          </button>
                          <button className="text-button" onClick={() => setEditingNotes(false)}>
                            Cancel edit
                          </button>
                        </div>
                      </div>
                    ) : (
                      <MathContent>{record.payload.studyNotes}</MathContent>
                    )}
                    {user && record._id && !editingNotes && (
                      <button
                        className="text-button"
                        onClick={() => {
                          setNotes(record.payload.studyNotes);
                          setEditingNotes(true);
                        }}
                      >
                        Edit notes
                      </button>
                    )}
                    <button className="button" onClick={() => setTab('practice')}>
                      Try the questions <FiArrowRight />
                    </button>
                  </>
                ) : tab === 'sources' ? (
                  <>
                    <p className="notice">
                      These are curated learning directories, not evidence for each generated claim.
                      Add your own source in Subjects for passage-linked answers.
                    </p>
                    {record.payload.resources?.map((resource) => (
                      <a
                        className="resource-link"
                        href={resource.url}
                        target="_blank"
                        rel="noreferrer"
                        key={resource.url}
                      >
                        {resource.title} ↗
                      </a>
                    ))}
                    <Link className="button" to="/app/subjects">
                      Open Subjects
                    </Link>
                  </>
                ) : (
                  <form
                    className="stack"
                    onSubmit={(e) => {
                      e.preventDefault();
                      task.run(async () => {
                        if (user && record._id)
                          await post('/main/artifacts/' + record._id + '/quiz-attempts', {
                            answers: record.payload.quiz.map((_, index) => answers[index]),
                            assisted,
                            clientId: crypto.randomUUID(),
                          });
                        setSubmitted(true);
                      });
                    }}
                  >
                    {(record.payload.quiz || [])
                      .filter((q) => Array.isArray(q.options) && q.options.length === 4)
                      .map((q, i) => (
                        <fieldset key={i} className="quiz-question">
                          <legend>
                            {i + 1}. {q.question}
                          </legend>
                          {q.options.map((option, j) => (
                            <label key={j} className="quiz-option">
                              <input
                                type="radio"
                                name={'question-' + i}
                                required
                                checked={answers[i] === j}
                                disabled={submitted}
                                onChange={() => setAnswers({ ...answers, [i]: j })}
                              />
                              <span>{option}</span>
                            </label>
                          ))}
                          {submitted && (
                            <div
                              className={
                                'notice ' +
                                (answers[i] === 'ABCD'.indexOf(q.correctAnswer) ? 'success' : '')
                              }
                            >
                              <strong>
                                {answers[i] === 'ABCD'.indexOf(q.correctAnswer)
                                  ? 'Correct.'
                                  : 'Let’s review this one.'}
                              </strong>
                              <p>{q.explanation}</p>
                              <p>Answer: {q.correctAnswer}</p>
                            </div>
                          )}
                        </fieldset>
                      ))}
                    {!submitted && (
                      <label className="check-row">
                        <input
                          type="checkbox"
                          checked={assisted}
                          onChange={(event) => setAssisted(event.target.checked)}
                        />
                        I used notes or help for these questions
                      </label>
                    )}
                    {submitted ? (
                      <button
                        type="button"
                        className="button"
                        onClick={() => {
                          setSubmitted(false);
                          setAnswers({});
                        }}
                      >
                        Try again
                      </button>
                    ) : (
                      <button className="button primary" disabled={task.busy}>
                        Check my answers <FiCheck />
                      </button>
                    )}
                  </form>
                )}
              </div>
            </section>
          ) : (
            <section className="writing-layout">
              <div className="panel stack">
                <div className="section-title">
                  <h2>Your revision</h2>
                  <button
                    className="text-button"
                    disabled={!undo.length}
                    onClick={() => {
                      setRevised(undo.at(-1));
                      setUndo(undo.slice(0, -1));
                      setAccepted([]);
                    }}
                  >
                    Undo last edit
                  </button>
                </div>
                <div className="tabs">
                  <button onClick={() => setTab('original')} aria-pressed={tab === 'original'}>
                    Original
                  </button>
                  <button onClick={() => setTab('revised')} aria-pressed={tab !== 'original'}>
                    Revision
                  </button>
                </div>
                {tab === 'original' ? (
                  <p className="plain-text">{record.payload.original}</p>
                ) : (
                  <Field
                    label="Edit your revision"
                    as="textarea"
                    rows={14}
                    value={revised}
                    maxLength={20000}
                    onChange={(e) => {
                      setUndo([...undo, revised]);
                      setRevised(e.target.value);
                    }}
                  />
                )}
                <small className="muted">
                  {revised.trim().split(/\s+/).filter(Boolean).length} words · Changes are saved
                  when you choose Save
                </small>
                <div className="button-row">
                  <button className="button primary" onClick={saveWriting}>
                    Save revision
                  </button>
                  <button
                    className="button"
                    onClick={() =>
                      task.run(async () => {
                        await navigator.clipboard.writeText(revised);
                        setNotice('Revision copied.');
                      })
                    }
                  >
                    <FiCopy />
                    Copy
                  </button>
                  {record._id && (
                    <button
                      className="text-button"
                      onClick={() =>
                        task.run(async () =>
                          setVersions(await get('/main/artifacts/' + record._id + '/revisions')),
                        )
                      }
                    >
                      Saved versions
                    </button>
                  )}
                </div>
                {versions.map((version) => (
                  <details key={version._id}>
                    <summary>{new Date(version.createdAt).toLocaleString()}</summary>
                    <p className="plain-text">{version.text}</p>
                    <button
                      className="text-button"
                      onClick={() => {
                        setUndo([...undo, revised]);
                        setRevised(version.text);
                        setAccepted([]);
                      }}
                    >
                      Restore in editor
                    </button>
                  </details>
                ))}
              </div>
              <aside className="stack">
                <div className="notice">
                  <strong>Your voice comes first.</strong>
                  <p>{record.payload.summary}</p>
                </div>
                {record.payload.suggestions.length === 0 && (
                  <div className="panel">
                    No specific changes were suggested. This is feedback, not a grade.
                  </div>
                )}
                {record.payload.suggestions.map((suggestion, i) => (
                  <article className="panel suggestion-card" key={i}>
                    <span className="badge">{suggestion.category}</span>
                    <div className="writing-diff">
                      <del>{suggestion.original}</del>
                      <ins>{suggestion.replacement || '(remove)'}</ins>
                    </div>
                    <p>{suggestion.reason}</p>
                    <button className="text-button" onClick={() => setExercise(suggestion)}>
                      Practise this idea
                    </button>
                    <div className="button-row">
                      <button
                        className="button small"
                        disabled={accepted.includes(i)}
                        onClick={() => {
                          accept(suggestion, i);
                          setTab('revised');
                        }}
                      >
                        <FiCheck />
                        {accepted.includes(i) ? 'Handled' : 'Accept'}
                      </button>
                      <button
                        className="text-button"
                        disabled={accepted.includes(i)}
                        onClick={() => setAccepted([...accepted, i])}
                      >
                        <FiX />
                        Dismiss
                      </button>
                    </div>
                  </article>
                ))}
                {exercise && <WritingExercise key={exercise.original} suggestion={exercise} />}
              </aside>
            </section>
          )}
        </>
      )}
    </>
  );
}
StudyTools.propTypes = { tool: PropTypes.string };
function WritingExercise({ suggestion }) {
  const [text, setText] = useState(''),
    [feedback, setFeedback] = useState(null),
    task = useTask();
  return (
    <section className="panel stack">
      <h2>Make the idea your own.</h2>
      <p>Write a new sentence using this principle: {suggestion.reason}</p>
      <p className="muted">
        Reference: “{suggestion.original}” → “{suggestion.replacement}”
      </p>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          task.run(async (signal) => {
            const result = await post(
              '/main/analyze',
              {
                text,
                rubric:
                  'Give formative practice feedback on applying this principle: ' +
                  suggestion.reason,
              },
              { signal },
            );
            setFeedback(result.artifact.payload);
          });
        }}
      >
        <Field
          label="Your practice sentence"
          as="textarea"
          rows={3}
          value={text}
          maxLength={2000}
          required
          onChange={(event) => setText(event.target.value)}
        />
        <button className="button" disabled={task.busy}>
          Check my new sentence
        </button>
      </form>
      <ErrorNotice error={task.error} />
      {feedback && (
        <div className="notice">
          <strong>AI-assisted practice feedback</strong>
          <p>{feedback.summary}</p>
          {feedback.suggestions.map((item, index) => (
            <p key={index}>{item.reason}</p>
          ))}
        </div>
      )}
    </section>
  );
}
WritingExercise.propTypes = { suggestion: PropTypes.object.isRequired };
