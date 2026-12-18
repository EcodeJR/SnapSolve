import { useState, useEffect, useCallback, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  FiFolder,
  FiAlertCircle,
  FiChevronLeft,
  FiChevronRight,
  FiX,
} from "react-icons/fi";
import { api } from "./api";
const date = (value) =>
  value
    ? new Date(value).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";
const number = (value) => new Intl.NumberFormat().format(value || 0);
function Brand() {
  return (
    <Link className="brand" to="/">
      <img src="/snapsolveLogo.png" alt="" width="48" height="48" />
      <span>
        SnapSolve<small>ADMIN WORKSPACE</small>
      </span>
    </Link>
  );
}
function Badge({ children }) {
  const value = String(children || "unknown");
  return (
    <span
      className={
        "badge " +
        ([
          "complete",
          "accepted",
          "connected",
          "open",
          "active",
          "owner",
        ].includes(value)
          ? "good"
          : ["failed", "suspended", "closed", "disabled"].includes(value)
            ? "bad"
            : "")
      }
    >
      {value}
    </span>
  );
}
function Empty({
  title = "Nothing here yet",
  children = "New activity will appear here as people use SnapSolve.",
}) {
  return (
    <div className="empty">
      <FiFolder />
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}
function ErrorNotice({ error, retry }) {
  return (
    <div className="notice error" role="alert">
      <FiAlertCircle />
      <span>{error}</span>
      {retry && <button onClick={retry}>Retry</button>}
    </div>
  );
}
function useData(path) {
  const [data, setData] = useState(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setData(null);
    api(path, "GET", undefined, controller.signal)
      .then(setData)
      .catch((e) => {
        if (e.name !== "AbortError") setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [path, version]);
  return { data, error, loading, reload };
}
function Load({ resource, children }) {
  if (resource.loading)
    return (
      <div className="loading" role="status">
        <span />
        Loading workspace…
      </div>
    );
  if (resource.error)
    return <ErrorNotice error={resource.error} retry={resource.reload} />;
  return children(resource.data);
}
function PageTitle({ eyebrow = "WORKSPACE", title, description, children }) {
  return (
    <div className="page-heading">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="muted">{description}</p>
      </div>
      <div className="heading-actions">{children}</div>
    </div>
  );
}
function Stats({ items }) {
  return (
    <div className="stats">
      {items.map(([label, value, detail]) => (
        <div className="stat" key={label}>
          <span>{label}</span>
          <strong>{typeof value === "number" ? number(value) : value}</strong>
          {detail && <small>{detail}</small>}
        </div>
      ))}
    </div>
  );
}
function Panel({ title, description, children, action }) {
  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
function Table({ columns, items, rowKey = "_id" }) {
  if (!items?.length) return <Empty />;
  return (
    <div className="table-wrap" tabIndex="0" aria-label="Scrollable data table">
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.label} scope="col">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((item, i) => (
            <tr key={item[rowKey] || i}>
              {columns.map((c) => (
                <td key={c.label}>{c.render(item)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Pagination({ data, page, change }) {
  return (
    <div className="pagination">
      <span>
        {number(data.total)} records · Page {page} of {data.pages}
      </span>
      <div>
        <button
          aria-label="Previous page"
          disabled={page <= 1}
          onClick={() => change(page - 1)}
        >
          <FiChevronLeft />
        </button>
        <button
          aria-label="Next page"
          disabled={page >= data.pages}
          onClick={() => change(page + 1)}
        >
          <FiChevronRight />
        </button>
      </div>
    </div>
  );
}
function useList() {
  const [params, setParams] = useSearchParams();
  const raw = Number(params.get("page") || 1);
  const page = Number.isInteger(raw) && raw > 0 ? raw : 1;
  const change = (next) =>
    setParams((current) => {
      const value = new URLSearchParams(current);
      for (const [k, v] of Object.entries(next))
        v ? value.set(k, v) : value.delete(k);
      return value;
    });
  return { params, page, change };
}
function Confirm({
  title,
  description,
  password = false,
  onClose,
  onConfirm,
  children,
  destructive = false,
}) {
  const ref = useRef(null),
    previous = useRef(document.activeElement),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    const dialog = ref.current,
      focus = previous.current;
    dialog.showModal();
    return () => {
      dialog.close();
      focus?.focus();
    };
  }, []);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onConfirm(Object.fromEntries(new FormData(e.currentTarget)));
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        if (busy) e.preventDefault();
        else onClose();
      }}
      aria-labelledby="confirm-title"
    >
      <form onSubmit={submit}>
        <div className="dialog-heading">
          <h2 id="confirm-title">{title}</h2>
          <button
            type="button"
            aria-label="Close dialog"
            disabled={busy}
            onClick={onClose}
          >
            <FiX />
          </button>
        </div>
        <p className="muted">{description}</p>
        {children}
        <label>
          Reason for this change
          <textarea name="reason" required maxLength="500" rows="3" autoFocus />
        </label>
        {password && (
          <label>
            Your admin password
            <input
              name="password"
              type="password"
              required
              autoComplete="current-password"
            />
          </label>
        )}
        {destructive && (
          <p className="notice error">
            This action permanently removes data. It cannot be undone.
          </p>
        )}
        {error && <ErrorNotice error={error} />}
        <div className="form-actions">
          <button type="button" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button
            className={destructive ? "danger" : "primary"}
            disabled={busy}
          >
            {busy ? "Working…" : "Confirm action"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export {
  date,
  number,
  Brand,
  Badge,
  Empty,
  ErrorNotice,
  useData,
  Load,
  PageTitle,
  Stats,
  Panel,
  Table,
  Pagination,
  useList,
  Confirm,
};
