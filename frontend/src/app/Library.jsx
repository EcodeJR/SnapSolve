import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FiArrowRight, FiDownload, FiFileText, FiSearch, FiTrash2 } from 'react-icons/fi';
import { useAuth } from './context';
import { PageHeading, Field, Empty, Dialog, ErrorNotice, MathContent, useTask } from './ui';
import { get, post, patch, remove } from '../utils/api';
export const artifactPath = (item) =>
  item.kind === 'note'
    ? '/app/library?open=' + item._id
    : '/app/' +
      ({ problem: 'problems', study: 'study', writing: 'writing', note: 'library' }[item.kind] ||
        'library') +
      '/' +
      item._id;
function readDownloads() {
  try {
    return JSON.parse(localStorage.getItem('ss:downloads') || '[]');
  } catch {
    return [];
  }
}
export default function Library() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const subjectFilter = searchParams.get('subjectId');
  const openId = searchParams.get('open');
  const [items, setItems] = useState([]),
    [conversations, setConversations] = useState([]),
    [olderConversations, setOlderConversations] = useState(null),
    [mistakes, setMistakes] = useState([]),
    [q, setQ] = useState(''),
    [since, setSince] = useState(''),
    [pinnedOnly, setPinnedOnly] = useState(false),
    [kind, setKind] = useState(''),
    [next, setNext] = useState(null),
    [selected, setSelected] = useState(null),
    [deleting, setDeleting] = useState(null),
    [notice, setNotice] = useState(''),
    [downloads, setDownloads] = useState(readDownloads),
    [title, setTitle] = useState(''),
    [subjects, setSubjects] = useState([]),
    [subject, setSubject] = useState(''),
    [tab, setTab] = useState('saved');
  const task = useTask();
  const { setError } = task;
  useEffect(() => {
    if (!user) return;
    const controller = new AbortController(),
      timer = setTimeout(() => {
        const query = new URLSearchParams({
          ...(q ? { q } : {}),
          ...(kind ? { kind } : {}),
          ...(subjectFilter ? { subjectId: subjectFilter } : {}),
          ...(since ? { since } : {}),
          ...(pinnedOnly ? { pinned: 'true' } : {}),
        });
        get('/main/artifacts?' + query, { signal: controller.signal })
          .then((data) => {
            setItems(data.items);
            setNext(data.next);
          })
          .catch((error) => {
            if (error.code !== 'ERR_CANCELED') setError(error);
          });
      }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, kind, user, subjectFilter, since, pinnedOnly, setError]);
  useEffect(() => {
    if (!user || !openId) return;
    const controller = new AbortController();
    get('/main/artifacts/' + openId, { signal: controller.signal })
      .then((record) => {
        setSelected(record);
        setTitle(record.title);
        setSubject(record.subjectId || '');
      })
      .catch((error) => {
        if (error.code !== 'ERR_CANCELED') setError(error);
      });
    return () => controller.abort();
  }, [openId, user, setError]);
  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    Promise.allSettled([
      get('/main/mistakes', { signal: controller.signal }).then(setMistakes),
      get('/main/subjects', { signal: controller.signal }).then(setSubjects),
      get('/main/conversations', { signal: controller.signal }).then((value) => {
        setConversations(value);
        setOlderConversations(value.length === 100 ? value.at(-1)._id : null);
      }),
    ]).then((results) => {
      if (!controller.signal.aborted && results.some((result) => result.status === 'rejected'))
        setNotice(
          'Some Library sections could not load. Saved work is still available; refresh to retry.',
        );
    });
    return () => controller.abort();
  }, [user]);
  const load = (item) =>
    task.run(async () => {
      let record;
      try {
        record = await get('/main/artifacts/' + item._id);
      } catch (error) {
        record = downloads.find((d) => d._id === item._id);
        if (!record) throw error;
        setNotice('Opened your downloaded copy. Cloud changes may not be included.');
      }
      setSelected(record);
      setTitle(record.title);
      setSubject(record.subjectId || '');
    });
  const download = () =>
    task.run(async () => {
      const saved = [selected, ...downloads.filter((d) => d._id !== selected._id)].slice(0, 20);
      localStorage.setItem('ss:downloads', JSON.stringify(saved));
      setDownloads(saved);
      setNotice(
        'Saved a text copy on this device. Images remain online. Clear downloads in Settings.',
      );
    });
  const exportSelected = () => {
    const data = JSON.stringify(selected, null, 2),
      url = URL.createObjectURL(new Blob([data], { type: 'application/json' })),
      a = document.createElement('a');
    a.href = url;
    a.download = 'snapsolve-note.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <>
      <PageHeading
        eyebrow="YOUR GROWING COLLECTION"
        title="Keep what clicked."
        action={
          <Link className="button primary" to="/app/capture">
            New question +
          </Link>
        }
      >
        Questions, discoveries, and the mistakes that helped you learn.
      </PageHeading>
      <ErrorNotice error={task.error} />
      {notice && (
        <div role="status" className="notice">
          {notice}
        </div>
      )}
      <div className="tabs">
        <button onClick={() => setTab('saved')} aria-pressed={tab === 'saved'}>
          Saved work
        </button>
        <button onClick={() => setTab('mistakes')} aria-pressed={tab === 'mistakes'}>
          Mistake notebook
        </button>
        <button onClick={() => setTab('conversations')} aria-pressed={tab === 'conversations'}>
          Conversations
        </button>
        <button onClick={() => setTab('downloads')} aria-pressed={tab === 'downloads'}>
          On this device
        </button>
      </div>
      {!user && tab !== 'downloads' ? (
        <Empty
          title="Make a little space for your progress."
          action={
            <Link className="button primary" to="/signin">
              Sign in to open Library
            </Link>
          }
        >
          Your saved work and mistakes will live here. Guest drafts stay in this browser.
        </Empty>
      ) : tab === 'mistakes' ? (
        <div className="stack">
          {mistakes.length === 0 ? (
            <Empty title="Mistakes are useful. Save the next one.">
              After checking your working, save a step you want to revisit.
            </Empty>
          ) : (
            mistakes.map((m) => (
              <article className="panel" key={m._id}>
                <span className="badge">{m.topic}</span>
                <MathContent>{m.problem}</MathContent>
                <p className="plain-text">{m.working}</p>
                {m.diagnosisHistory?.length > 0 && (
                  <details>
                    <summary>Earlier diagnoses</summary>
                    {m.diagnosisHistory.map((entry, index) => (
                      <p key={index}>{entry.diagnosis}</p>
                    ))}
                  </details>
                )}
                <label className="field">
                  <span>Your diagnosis (editable)</span>
                  <textarea
                    defaultValue={m.diagnosis}
                    rows={3}
                    maxLength={3000}
                    id={'mistake-' + m._id}
                  />
                </label>
                <div className="button-row">
                  <button
                    className="button small"
                    onClick={() =>
                      task.run(async () => {
                        await patch('/main/mistakes/' + m._id, {
                          diagnosis: document.getElementById('mistake-' + m._id).value,
                        });
                        setNotice('Diagnosis updated.');
                      })
                    }
                  >
                    Save diagnosis
                  </button>
                  <Link className="button small" to="/app/practice">
                    Review
                  </Link>
                  <button
                    className="text-button danger"
                    onClick={() => setDeleting({ ...m, kind: 'mistake' })}
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      ) : tab === 'conversations' ? (
        <div className="artifact-list">
          {conversations.map((c) => (
            <Link className="artifact-row" key={c._id} to={'/app/tutor/' + c._id}>
              <FiFileText />
              <strong>{c.title}</strong>
              <span>{new Date(c.createdAt).toLocaleDateString()}</span>
              <FiArrowRight />
            </Link>
          ))}
          {!conversations.length && (
            <Empty
              title="Good conversations start with a question."
              action={
                <Link to="/app/tutor" className="button">
                  Open tutor
                </Link>
              }
            >
              Your saved conversations will appear here.
            </Empty>
          )}
          {olderConversations && (
            <button
              className="button"
              disabled={task.busy}
              onClick={() =>
                task.run(async (signal) => {
                  const page = await get('/main/conversations?before=' + olderConversations, {
                    signal,
                  });
                  setConversations((previous) => [...previous, ...page]);
                  setOlderConversations(page.length === 100 ? page.at(-1)._id : null);
                  if (!page.length) setNotice('All conversations loaded.');
                })
              }
            >
              Load earlier conversations
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="library-toolbar">
            <div className="search-field">
              <FiSearch />
              <Field
                label="Search saved titles"
                value={q}
                maxLength={100}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Find a question, note or idea…"
              />
            </div>
            <Field label="Type" as="select" value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="">All types</option>
              <option value="problem">Questions</option>
              <option value="study">Study guides</option>
              <option value="writing">Writing</option>
              <option value="note">Notes</option>
            </Field>
            <Field
              label="Saved since"
              type="date"
              value={since}
              onChange={(event) => setSince(event.target.value)}
            />
            <label className="check-row">
              <input
                type="checkbox"
                checked={pinnedOnly}
                onChange={(event) => setPinnedOnly(event.target.checked)}
              />
              Pinned only
            </label>
          </div>
          <div className="artifact-list">
            {(tab === 'downloads'
              ? downloads.filter(
                  (d) =>
                    (!kind || d.kind === kind) && d.title.toLowerCase().includes(q.toLowerCase()),
                )
              : items
            ).map((item) => (
              <article className="artifact-row" key={item._id}>
                <div className={'artifact-icon ' + item.kind}>
                  <FiFileText />
                </div>
                <button
                  className="artifact-open"
                  onClick={() =>
                    tab === 'downloads'
                      ? (setSelected(item), setTitle(item.title), setSubject(item.subjectId || ''))
                      : load(item)
                  }
                >
                  <strong>{item.title}</strong>
                  <small>
                    {item.kind} · {new Date(item.updatedAt || item.createdAt).toLocaleDateString()}
                    {item.pinned ? ' · Pinned' : ''}
                  </small>
                </button>
                <button
                  className="icon-button danger"
                  aria-label={'Delete ' + item.title}
                  onClick={() => setDeleting(item)}
                >
                  <FiTrash2 />
                </button>
                <Link
                  className="icon-button"
                  to={artifactPath(item)}
                  aria-label={'Continue ' + item.title}
                >
                  <FiArrowRight />
                </Link>
              </article>
            ))}
          </div>
          {(tab === 'downloads' ? downloads : items).length === 0 && (
            <Empty
              title={q ? 'No matching notes yet.' : 'A good place for your next discovery.'}
              action={
                <Link className="button" to="/app/capture">
                  Capture a question
                </Link>
              }
            >
              {q
                ? 'Try a different title or type.'
                : 'Save a question or study guide and find it here.'}
            </Empty>
          )}
          {next && tab === 'saved' && (
            <button
              className="button"
              onClick={() =>
                task.run(async () => {
                  const data = await get(
                    '/main/artifacts?' +
                      new URLSearchParams({
                        before: next,
                        ...(q ? { q } : {}),
                        ...(kind ? { kind } : {}),
                        ...(subjectFilter ? { subjectId: subjectFilter } : {}),
                        ...(since ? { since } : {}),
                        ...(pinnedOnly ? { pinned: 'true' } : {}),
                      }),
                  );
                  setItems([...items, ...data.items]);
                  setNext(data.next);
                })
              }
            >
              Load more
            </button>
          )}
        </>
      )}
      {selected && (
        <Dialog title={selected.title} onClose={() => setSelected(null)}>
          <div className="stack">
            <span className="badge">{selected.kind}</span>
            <MathContent>
              {selected.payload.problem ||
                selected.payload.studyNotes ||
                selected.payload.revised ||
                selected.payload.original ||
                selected.payload.content}
            </MathContent>
            {selected.payload.steps?.map((s, i) => (
              <div className="step-card" key={i}>
                <MathContent>{s.expression}</MathContent>
                <p>{s.reason}</p>
              </div>
            ))}
            <Field
              label="Title"
              value={title}
              maxLength={100}
              onChange={(e) => setTitle(e.target.value)}
            />
            <Field
              label="Subject"
              as="select"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            >
              <option value="">No subject</option>
              {subjects.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.title}
                </option>
              ))}
            </Field>
            <div className="button-row">
              <button
                className="button"
                onClick={() =>
                  task.run(async () => {
                    const pinned = !selected.pinned;
                    await patch('/main/artifacts/' + selected._id, { pinned });
                    setSelected({ ...selected, pinned });
                    setItems(
                      items.map((item) => (item._id === selected._id ? { ...item, pinned } : item)),
                    );
                    setNotice(pinned ? 'Pinned for later.' : 'Unpinned.');
                  })
                }
              >
                {selected.pinned ? 'Unpin' : 'Pin for later'}
              </button>
              <button
                className="button"
                onClick={() =>
                  task.run(async () => {
                    await patch('/main/artifacts/' + selected._id, {
                      title,
                      subjectId: subject || null,
                    });
                    setItems(items.map((i) => (i._id === selected._id ? { ...i, title } : i)));
                    setNotice('Changes saved.');
                  })
                }
              >
                Save details
              </button>
              <Link
                className="button primary"
                to={artifactPath(selected)}
                onClick={() => setSelected(null)}
              >
                Continue <FiArrowRight />
              </Link>
            </div>
            <div className="button-row">
              <button className="text-button" onClick={download}>
                <FiDownload />
                Keep offline text
              </button>
              <button className="text-button" onClick={exportSelected}>
                Export JSON
              </button>
              <button className="text-button" onClick={() => window.print()}>
                Print
              </button>
              <button
                className="text-button"
                onClick={() =>
                  task.run(async () => {
                    const result = await post('/main/artifacts/' + selected._id + '/share', {});
                    const link = location.origin + '/share/' + result.token;
                    await navigator.clipboard.writeText(link);
                    setNotice(
                      'Read-only link copied. Anyone with it can view the result for seven days.',
                    );
                  })
                }
              >
                Create share link
              </button>
              <button
                className="text-button"
                onClick={() =>
                  task.run(async () => {
                    await remove('/main/artifacts/' + selected._id + '/share');
                    setNotice('Share links revoked.');
                  })
                }
              >
                Revoke links
              </button>
            </div>
            <ErrorNotice error={task.error} />
          </div>
        </Dialog>
      )}
      {deleting && (
        <Dialog title="Delete this item?" onClose={() => setDeleting(null)}>
          <p>
            This permanently deletes the saved item and its attached image. Export anything you want
            to keep first.
          </p>
          <ErrorNotice error={task.error} />
          <div className="button-row">
            <button className="button" onClick={() => setDeleting(null)}>
              Cancel
            </button>
            <button
              className="button destructive"
              disabled={task.busy}
              onClick={() =>
                task.run(async () => {
                  await remove(
                    '/main/' +
                      (deleting.kind === 'mistake' ? 'mistakes' : 'artifacts') +
                      '/' +
                      deleting._id,
                  );
                  setItems(items.filter((i) => i._id !== deleting._id));
                  setMistakes(mistakes.filter((i) => i._id !== deleting._id));
                  const remaining = downloads.filter((i) => i._id !== deleting._id);
                  localStorage.setItem('ss:downloads', JSON.stringify(remaining));
                  setDownloads(remaining);
                  if (selected?._id === deleting._id) setSelected(null);
                  setDeleting(null);
                  setNotice('Item deleted.');
                })
              }
            >
              Delete permanently
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
