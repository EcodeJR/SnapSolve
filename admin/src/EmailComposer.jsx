import { useState, useRef, useEffect } from "react";
import { FiX, FiEye, FiSend } from "react-icons/fi";
import { api } from "./api";
import { ErrorNotice, number } from "./ui";
export default function EmailComposer({ user, userId, onClose, onSent }) {
  const ref = useRef(null),
    previous = useRef(document.activeElement);
  const [draft, setDraft] = useState({
    audience: userId ? "user" : "test",
    userId: userId || "",
    subject: "",
    message: "",
  });
  const [reason, setReason] = useState(""),
    [password, setPassword] = useState(""),
    [preview, setPreview] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [requestKey] = useState(() => crypto.randomUUID());
  const bulk = ["all", "learners", "staff"].includes(draft.audience);
  useEffect(() => {
    const dialog = ref.current,
      focus = previous.current;
    dialog.showModal();
    return () => {
      dialog.close();
      focus?.focus();
    };
  }, []);
  const update = (key, value) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setPreview(null);
    setError("");
  };
  async function getPreview(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      setPreview(await api("/emails/preview", "POST", draft));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function send(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = bulk
        ? await api("/emails/campaigns", "POST", {
            ...draft,
            reason,
            password,
            requestKey,
            expectedCount: preview.recipients,
          })
        : await api("/emails", "POST", {
            subject: draft.subject,
            message: draft.message,
            test: draft.audience === "test",
            userId: draft.audience === "user" ? draft.userId : undefined,
            reason,
          });
      onSent(result);
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      className="email-composer"
      ref={ref}
      aria-labelledby="compose-title"
      onCancel={(e) => {
        if (busy) e.preventDefault();
        else onClose();
      }}
    >
      <div className="dialog-heading">
        <h2 id="compose-title">Write a SnapSolve email</h2>
        <button aria-label="Close composer" disabled={busy} onClick={onClose}>
          <FiX />
        </button>
      </div>
      <p className="muted">
        Your message uses the SnapSolve template and original logo. Each
        recipient receives a separate email.
      </p>
      <form onSubmit={getPreview}>
        <label>
          Recipient
          <select
            aria-label="Recipient"
            value={draft.audience}
            onChange={(e) => update("audience", e.target.value)}
            disabled={busy}
          >
            <option value="test">My admin email · Test</option>
            <option value="user">One account · User ID below</option>
            {user.role === "owner" && (
              <>
                <option value="all">
                  All active accounts · Learners and staff
                </option>
                <option value="learners">All learners · No admin role</option>
                <option value="staff">All staff · Admin team</option>
              </>
            )}
          </select>
        </label>
        {draft.audience === "user" && (
          <label>
            Learner user ID
            <input
              required
              maxLength="24"
              pattern="[a-fA-F0-9]{24}"
              value={draft.userId}
              onChange={(e) => update("userId", e.target.value)}
              disabled={busy}
            />
          </label>
        )}
        <label>
          Subject
          <input
            required
            maxLength="160"
            value={draft.subject}
            onChange={(e) => update("subject", e.target.value)}
            disabled={busy}
          />
        </label>
        <label>
          Message
          <textarea
            required
            maxLength="10000"
            rows="6"
            value={draft.message}
            onChange={(e) => update("message", e.target.value)}
            disabled={busy}
          />
        </label>
        {bulk && (
          <p className="help-text">
            Suspended accounts and accounts being deleted are excluded. Staff
            means owners, operators, and viewers. Duplicate email addresses are
            counted once.
          </p>
        )}
        <button type="submit" disabled={busy}>
          <FiEye />
          {busy ? "Working…" : "Preview email & recipients"}
        </button>
      </form>
      {preview && (
        <section className="email-review">
          <div className="notice">
            <strong>
              {number(preview.recipients)} recipient
              {preview.recipients === 1 ? "" : "s"}
            </strong>
            <span>Review the branded message before sending.</span>
          </div>
          <iframe
            title="Branded email preview"
            sandbox=""
            srcDoc={preview.html}
          />
          <form onSubmit={send}>
            <label>
              Reason for this message
              <textarea
                required
                maxLength="500"
                rows="2"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                disabled={busy}
              />
            </label>
            {bulk && (
              <label>
                Your admin password
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={busy}
                />
              </label>
            )}
            <div className="form-actions">
              <button type="button" onClick={onClose} disabled={busy}>
                Cancel
              </button>
              <button
                className="primary"
                disabled={busy || !preview.recipients}
              >
                <FiSend />
                {busy
                  ? "Working…"
                  : bulk
                    ? `Queue email for ${number(preview.recipients)} recipients`
                    : "Send message"}
              </button>
            </div>
          </form>
        </section>
      )}
      {error && <ErrorNotice error={error} />}
    </dialog>
  );
}
