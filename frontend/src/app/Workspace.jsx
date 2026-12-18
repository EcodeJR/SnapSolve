import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  FiArrowRight,
  FiCamera,
  FiCheck,
  FiCopy,
  FiImage,
  FiRotateCw,
  FiUpload,
  FiZap,
} from 'react-icons/fi';
import { useAuth } from './context';
import { PageHeading, Field, ErrorNotice, MathContent, Status, useDraft, useTask } from './ui';
import CameraCapture from '../components/CameraCapture';
import { API_BASE, get, post } from '../utils/api';
export const sample = {
  kind: 'problem',
  title: 'Linear equation',
  payload: {
    title: 'Linear equation',
    topic: 'Linear equations',
    problem: '3x + 7 = 22',
    verification: 'checked',
    answer: 'x = 5',
    explanation: 'Keep both sides balanced by performing the same operation on each side.',
    hints: [
      'What would undo adding 7?',
      'Subtract 7 from both sides. You now have 3x = 15.',
      'Divide both sides by 3.',
    ],
    steps: [
      { expression: '3x = 15', reason: 'Subtract 7 from both sides to isolate the term with x.' },
      { expression: 'x = 5', reason: 'Divide both sides by 3. Check: 3 × 5 + 7 = 22.' },
    ],
  },
};
async function prepareImage(file, rotation, crop) {
  const bitmap = await createImageBitmap(file);
  if (bitmap.width * bitmap.height > 20000000) {
    bitmap.close();
    throw new Error('Choose an image with 20 megapixels or fewer.');
  }
  const cut = Math.max(0, Math.min(40, crop)) / 100,
    sw = bitmap.width * (1 - 2 * cut),
    sh = bitmap.height * (1 - 2 * cut);
  const scale = Math.min(1, 1800 / Math.max(sw, sh)),
    w = sw * scale,
    h = sh * scale;
  const canvas = document.createElement('canvas');
  const sideways = rotation % 180 !== 0;
  canvas.width = sideways ? h : w;
  canvas.height = sideways ? w : h;
  const ctx = canvas.getContext('2d');
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(bitmap, bitmap.width * cut, bitmap.height * cut, sw, sh, -w / 2, -h / 2, w, h);
  bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  if (!blob) throw new Error('Could not prepare the image. Try a different file.');
  return new File([blob], 'question.jpg', { type: 'image/jpeg' });
}
export default function Workspace() {
  const { id } = useParams(),
    [params] = useSearchParams(),
    navigate = useNavigate(),
    { user } = useAuth();
  const [problem, setProblem] = useDraft('capture-problem', ''),
    [working, setWorking] = useDraft('working:' + (id || 'capture'), '');
  const [record, setRecord] = useDraft('problem-result:' + (id || 'capture'), null),
    [file, setFile] = useState(null),
    [preview, setPreview] = useState(''),
    [assetId, setAssetId] = useState(null),
    [recognizedText, setRecognizedText] = useState(''),
    [uncertain, setUncertain] = useState([]);
  const [camera, setCamera] = useState(false),
    [rotation, setRotation] = useState(0),
    [crop, setCrop] = useState(0),
    [hint, setHint] = useState(0),
    [reveal, setReveal] = useState(false),
    [feedback, setFeedback] = useState(null),
    [notice, setNotice] = useState('');
  const task = useTask(),
    input = useRef(null),
    generation = useRef(0);
  const { setError } = task;
  useEffect(() => {
    if (params.has('sample')) {
      setProblem(sample.payload.problem);
      setRecord(sample);
    }
  }, [params, setProblem, setRecord]);
  useEffect(() => {
    if (params.has('resume')) {
      try {
        const saved = JSON.parse(sessionStorage.getItem('guest-save'));
        if (saved) setProblem(saved.problem);
        sessionStorage.removeItem('guest-save');
      } catch {
        /* Ignore invalid local drafts. */
      }
    }
  }, [params, setProblem]);
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    get('/main/artifacts/' + id, { signal: controller.signal })
      .then((value) => {
        setRecord(value);
        setProblem(value.payload.problem);
        setFeedback(value.payload.feedback || null);
        setWorking((previous) => previous || value.payload.working || '');
      })
      .catch((error) => {
        if (error.code !== 'ERR_CANCELED') setError(error);
      });
    return () => controller.abort();
  }, [id, setProblem, setRecord, setWorking, setError]);
  useEffect(() => {
    if (!file) {
      setPreview('');
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const select = (selected) => {
    if (task.busy) return;
    if (!selected) return;
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(selected.type) ||
      selected.size > 4 * 1024 * 1024
    ) {
      setError(new Error('Choose one JPEG, PNG or WebP image under 4 MB.'));
      return;
    }
    setError(null);
    setFile(selected);
    setRotation(0);
    setCrop(0);
    setRecord(null);
    setAssetId(null);
    setRecognizedText('');
    setUncertain([]);
  };
  const read = () =>
    task.run(async (signal) => {
      const image = await prepareImage(file, rotation, crop),
        body = new FormData();
      body.append('image', image);
      const result = await post('/main/recognize', body, { signal });
      setProblem(result.recognizedText);
      setRecognizedText(result.recognizedText);
      setUncertain(result.uncertain);
      setAssetId(result.assetId || null);
      setNotice(
        (result.qualityWarning ? result.qualityWarning + ' ' : '') +
          'Check what was read. Correct any symbols before continuing.',
      );
    });
  const solve = (event) => {
    event?.preventDefault();
    task.run(async (signal) => {
      const sequence = ++generation.current;
      const result = await post(
        '/main/solve',
        { problem, ...(assetId ? { assetId } : {}), ...(recognizedText ? { recognizedText } : {}) },
        { signal },
      );
      if (sequence !== generation.current) return;
      setRecord(result.artifact);
      setHint(0);
      setReveal(false);
      setFeedback(null);
      setNotice(
        user
          ? 'Saved to your Library.'
          : 'This result is in your guest workspace. Sign in to save it.',
      );
      if (result.artifact._id) navigate('/app/problems/' + result.artifact._id, { replace: true });
    });
  };
  const check = () =>
    task.run(async (signal) => {
      if (params.has('sample') && working.replace(/\s/g, '') === 'x=5') {
        setFeedback({
          status: 'equivalent',
          feedback: 'x = 5 is correct. Substitution gives 3 × 5 + 7 = 22.',
        });
        return;
      }
      setFeedback(
        await post(
          '/main/check',
          {
            problem: record?.payload.problem || problem,
            working,
            ...(record?._id ? { artifactId: record._id } : {}),
          },
          { signal },
        ),
      );
    });
  const saveMistake = () =>
    task.run(async () => {
      const saved = await post('/main/mistakes', {
        problem: record.payload.problem,
        working,
        diagnosis: feedback?.feedback || 'I want to revisit this concept.',
      });
      setNotice(
        saved.reviewScheduled
          ? 'Saved to your mistake notebook. A review question is ready in Practice.'
          : 'Saved to your mistake notebook. Checked review practice currently supports linear equations.',
      );
    });
  const payload = record?.payload;
  return (
    <>
      <PageHeading
        eyebrow="CAPTURE · UNDERSTAND · TRY AGAIN"
        title={record ? 'Let’s work through it.' : 'What are you working on?'}
        action={
          <button
            className="button small"
            onClick={() => {
              task.cancel();
              generation.current++;
              setRecord(null);
              setProblem('');
              setWorking('');
              setFile(null);
              setAssetId(null);
              setRecognizedText('');
              setUncertain([]);
              setFeedback(null);
              setNotice('');
              setHint(0);
              setReveal(false);
              navigate('/app/capture');
            }}
          >
            New question +
          </button>
        }
      >
        {record
          ? 'Your reasoning is the most important part. Take it one step at a time.'
          : 'A photo, a typed question, or a small place to start.'}
      </PageHeading>
      <div className="workflow-steps" aria-label="Learning stages">
        {['Capture', 'Confirm', 'Work', 'Practice'].map((label, i) => (
          <span
            key={label}
            className={(record ? i === 2 : problem ? i === 1 : i === 0) ? 'current' : ''}
          >
            <b>{i + 1}</b>
            {label}
          </span>
        ))}
      </div>
      <ErrorNotice error={task.error} />
      <Status busy={task.busy} onCancel={task.cancel} label="Working on your question…" />
      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
      {!record ? (
        <div className="capture-grid">
          <section className="panel">
            <div className="section-title">
              <h2>Start with your question</h2>
              <span className="badge">ONE AT A TIME</span>
            </div>
            <div
              className="dropzone"
              onPaste={(event) => {
                const image = [...event.clipboardData.files][0];
                if (image) {
                  event.preventDefault();
                  select(image);
                }
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (e.dataTransfer.files.length !== 1) {
                  setError(new Error('Choose one image at a time.'));
                  return;
                }
                select(e.dataTransfer.files[0]);
              }}
            >
              <span className="upload-icon">
                <FiImage />
              </span>
              <h3>Bring the question into focus.</h3>
              <p>Drop an image here, or choose how to capture it.</p>
              <div className="button-row">
                <button
                  className="button"
                  disabled={task.busy}
                  onClick={() => input.current.click()}
                >
                  <FiUpload /> Choose image
                </button>
                <button className="button" disabled={task.busy} onClick={() => setCamera(true)}>
                  <FiCamera /> Take photo
                </button>
              </div>
              <small>JPEG, PNG or WebP · up to 4 MB · one question</small>
              <input
                ref={input}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                aria-label="Choose question image"
                onChange={(e) => {
                  select(e.target.files[0]);
                  e.target.value = '';
                }}
              />
            </div>
            {preview && (
              <div className="image-review">
                <img
                  src={preview}
                  alt="Your selected question"
                  style={{
                    transform: 'rotate(' + rotation + 'deg)',
                    clipPath: 'inset(' + crop + '%)',
                  }}
                />
                <div className="button-row">
                  <button
                    className="button small"
                    disabled={task.busy}
                    onClick={() => setRotation((rotation + 90) % 360)}
                  >
                    <FiRotateCw />
                    Rotate
                  </button>
                  <button
                    className="text-button"
                    disabled={task.busy}
                    onClick={() => {
                      setFile(null);
                      setAssetId(null);
                      setRecognizedText('');
                      setUncertain([]);
                    }}
                  >
                    Remove
                  </button>
                </div>
                <Field
                  label="Crop edges equally (%)"
                  disabled={task.busy}
                  type="range"
                  min={0}
                  max={40}
                  value={crop}
                  onChange={(e) => setCrop(Number(e.target.value))}
                />
                <button className="button primary" disabled={task.busy} onClick={read}>
                  Read this question <FiArrowRight />
                </button>
              </div>
            )}
            <div className="divider-label">or type it out</div>
            <form className="stack" onSubmit={solve}>
              <Field
                label="Your question"
                as="textarea"
                rows={4}
                maxLength={6000}
                value={problem}
                required
                onChange={(e) => setProblem(e.target.value)}
                hint="For checked algebra, try 2(x + 3) = 18. Other topics receive an AI-assisted explanation."
              />
              {uncertain.length > 0 && (
                <div className="notice">Please check: {uncertain.join('; ')}</div>
              )}
              <button className="button primary" disabled={task.busy || !problem.trim()}>
                Confirm & start learning <FiArrowRight />
              </button>
            </form>
          </section>
          <aside className="stack">
            <div className="panel soft-panel">
              <p className="eyebrow">NO QUESTION? NO PROBLEM.</p>
              <h2>Try one together.</h2>
              <p>Get a feel for the process with a checked sample.</p>
              <div className="mini-equation">3x + 7 = 22</div>
              <button
                className="button"
                onClick={() => {
                  setProblem(sample.payload.problem);
                  setRecord(sample);
                  setHint(0);
                  setReveal(false);
                }}
              >
                Try the sample <FiArrowUpRightSafe />
              </button>
            </div>
            <div className="study-note">
              <FiZap />
              <h3>Clarity helps.</h3>
              <p>
                Good lighting, one question, and a quick check of the symbols make a big difference.
              </p>
            </div>
          </aside>
        </div>
      ) : (
        <div className="problem-grid">
          <aside className="stack">
            <section className="panel question-panel">
              <p className="eyebrow">YOUR QUESTION</p>
              <MathContent>{payload.problem}</MathContent>
              {payload.recognizedText && payload.recognizedText !== payload.problem && (
                <details>
                  <summary>Original recognition</summary>
                  <p className="plain-text">{payload.recognizedText}</p>
                </details>
              )}
              {record.assetId && !user?.preferences?.lowData && (
                <img
                  className="source-image"
                  src={API_BASE + '/main/assets/' + record.assetId}
                  alt="Original uploaded question"
                />
              )}
              <span className={'badge ' + (payload.verification === 'checked' ? 'checked' : '')}>
                {payload.verification === 'checked' ? (
                  <>
                    <FiCheck /> Algebra checked
                  </>
                ) : (
                  payload.verification
                )}
              </span>
              <small className="muted">
                Automatic checks support linear equations in x. Check other explanations with a
                trusted reference.
              </small>
              <Link
                className="text-button"
                to={'/help?artifact=' + encodeURIComponent(record._id || 'guest question')}
              >
                Report an issue
              </Link>
            </section>
            <Link
              className="context-link"
              to={'/app/tutor?context=' + encodeURIComponent(payload.problem)}
            >
              Talk this through with the tutor <FiArrowRight />
            </Link>
          </aside>
          <section className="stack">
            <div className="panel">
              <div className="section-title">
                <h2>Your working</h2>
                <span className="badge">THINK IT THROUGH</span>
              </div>
              <Field
                label="What would you try next?"
                as="textarea"
                rows={5}
                value={working}
                onChange={(e) => setWorking(e.target.value)}
                maxLength={4000}
                hint="Write one full equation per line. Different valid approaches are welcome."
              />
              <Field
                label="Or transcribe a photo of your working"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={task.busy}
                onChange={(event) => {
                  const selected = event.target.files[0];
                  event.target.value = '';
                  if (!selected) return;
                  task.run(async (signal) => {
                    if (
                      !['image/jpeg', 'image/png', 'image/webp'].includes(selected.type) ||
                      selected.size > 4 * 1024 * 1024
                    )
                      throw new Error('Choose a JPEG, PNG or WebP under 4 MB.');
                    const body = new FormData();
                    body.append('image', await prepareImage(selected, 0, 0));
                    body.append('purpose', 'working');
                    const result = await post('/main/recognize', body, { signal });
                    setWorking(result.recognizedText.slice(0, 4000));
                    setNotice(
                      'Check the transcribed steps before checking your working. ' +
                        (result.uncertain.length
                          ? 'Unclear symbols: ' + result.uncertain.join(', ')
                          : ''),
                    );
                  });
                }}
                hint="Check the transcription before submitting. This photo is processed for transcription and is not saved as a question image."
              />
              <div className="button-row">
                <button
                  className="button primary"
                  disabled={!working.trim() || task.busy}
                  onClick={check}
                >
                  Check my working <FiCheck />
                </button>
                <button
                  className="button"
                  onClick={() => setHint(Math.min(hint + 1, payload.hints.length))}
                >
                  <FiZap />
                  Give me a hint
                </button>
              </div>
              {feedback && (
                <div
                  className={'notice ' + (feedback.status === 'equivalent' ? 'success' : '')}
                  role="status"
                >
                  <strong>
                    {feedback.line
                      ? 'Check step ' + feedback.line
                      : feedback.status === 'equivalent'
                        ? 'That keeps the balance.'
                        : 'Let’s take another look.'}
                  </strong>
                  <p>{feedback.feedback}</p>
                  {user && (
                    <button className="text-button" onClick={saveMistake}>
                      Save this for review
                    </button>
                  )}
                </div>
              )}
            </div>
            {payload.hints.slice(0, hint).map((value, i) => (
              <div className="hint-card" key={i}>
                <span>HINT {i + 1}</span>
                <MathContent>{value}</MathContent>
              </div>
            ))}
            <section className="panel">
              <div className="section-title">
                <h2>Need to see the whole path?</h2>
                <button className="text-button" onClick={() => setReveal(!reveal)}>
                  {reveal ? 'Hide explanation' : 'Reveal explanation'} <FiArrowRight />
                </button>
              </div>
              {reveal ? (
                <>
                  <MathContent>{payload.explanation}</MathContent>
                  {payload.steps.map((step, i) => (
                    <div className="step-card" key={i}>
                      <span className="step-dot">{i + 1}</span>
                      <div>
                        <MathContent>{step.expression}</MathContent>
                        <p>{step.reason}</p>
                      </div>
                    </div>
                  ))}
                  <div className="answer-card">
                    <span>FINAL ANSWER</span>
                    <MathContent>{payload.answer}</MathContent>
                    <button
                      className="icon-button"
                      aria-label="Copy answer"
                      onClick={() =>
                        task.run(async () => {
                          await navigator.clipboard.writeText(payload.answer);
                          setNotice('Answer copied.');
                        })
                      }
                    >
                      <FiCopy />
                    </button>
                  </div>
                </>
              ) : (
                <p className="muted">
                  Try a hint first. You can reveal the steps whenever you need them.
                </p>
              )}
            </section>
            <div className="next-step">
              <div>
                <p className="eyebrow">MAKE IT YOURS</p>
                <h2>Ready to try one on your own?</h2>
                <p>A new question is where understanding starts to stick.</p>
              </div>
              <Link
                className="button primary"
                to={
                  payload.verification === 'checked'
                    ? '/app/practice'
                    : '/app/tutor?context=' + encodeURIComponent(payload.problem)
                }
              >
                {payload.verification === 'checked'
                  ? 'Try a related question'
                  : 'Explore the reasoning'}{' '}
                <FiArrowRight />
              </Link>
            </div>
            {!record._id && (
              <div className="notice">
                {user ? (
                  <button className="text-button" onClick={solve}>
                    Save this problem to Library
                  </button>
                ) : (
                  <>
                    <button
                      className="text-button"
                      onClick={() => {
                        sessionStorage.setItem(
                          'guest-save',
                          JSON.stringify({ problem: payload.problem }),
                        );
                        navigate('/signup');
                      }}
                    >
                      Create an account to save this question
                    </button>
                    <p>Saving will send the confirmed question to your account.</p>
                  </>
                )}
              </div>
            )}
          </section>
        </div>
      )}
      {camera && <CameraCapture onClose={() => setCamera(false)} onCapture={select} />}
    </>
  );
}
function FiArrowUpRightSafe() {
  return <span aria-hidden="true">↗</span>;
}
