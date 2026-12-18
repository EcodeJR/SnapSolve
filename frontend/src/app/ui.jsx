import { useEffect, useRef, useState, useId, useCallback, lazy, Suspense } from 'react';
import { Link, useLocation } from 'react-router-dom';
import PropTypes from 'prop-types';
import logo from '../assets/snapsolveLogo.png';
const MathRenderer = lazy(() => import('./MathRenderer'));
export function Brand() {
  return (
    <Link to="/" className="brand" aria-label="SnapSolve home">
      <img className="brand-logo" src={logo} alt="" aria-hidden="true" width="56" height="56" />
      <span className="brand-name">SnapSolve</span>
    </Link>
  );
}
export function MathContent({ children }) {
  return (
    <Suspense
      fallback={
        <div className="math-content plain-text" aria-busy="true">
          {String(children || '')}
        </div>
      }
    >
      <MathRenderer>{children}</MathRenderer>
    </Suspense>
  );
}
MathContent.propTypes = { children: PropTypes.node };
export function ErrorNotice({ error }) {
  return error ? (
    <div className="notice error" role="alert">
      {typeof error === 'string' ? error : error.message}
      {error.requestId && <small> Reference: {error.requestId}</small>}
    </div>
  ) : null;
}
ErrorNotice.propTypes = { error: PropTypes.oneOfType([PropTypes.string, PropTypes.object]) };
export function Empty({ title, children, action }) {
  return (
    <div className="empty">
      <span className="empty-symbol" aria-hidden="true">
        ✦
      </span>
      <h2>{title}</h2>
      <p>{children}</p>
      {action}
    </div>
  );
}
Empty.propTypes = { title: PropTypes.string, children: PropTypes.node, action: PropTypes.node };
export function PageHeading({ eyebrow, title, children, action }) {
  return (
    <header className="page-heading">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {children && <p className="muted">{children}</p>}
      </div>
      {action}
    </header>
  );
}
PageHeading.propTypes = {
  eyebrow: PropTypes.string,
  title: PropTypes.string,
  children: PropTypes.node,
  action: PropTypes.node,
};
export function Field({ label, hint, as = 'input', ...props }) {
  const fieldId = useId();
  const Tag = as;
  return (
    <div className="field">
      <label htmlFor={fieldId}>{label}</label>
      <Tag id={fieldId} aria-describedby={hint ? fieldId + '-hint' : undefined} {...props} />
      {hint && <small id={fieldId + '-hint'}>{hint}</small>}
    </div>
  );
}
Field.propTypes = { label: PropTypes.string, hint: PropTypes.string, as: PropTypes.string };
export function Dialog({ title, onClose, children }) {
  const ref = useRef(null),
    titleId = useId(),
    closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const element = ref.current;
    const previous = document.activeElement;
    element.showModal();
    return () => {
      element.close();
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        closeRef.current();
      }}
    >
      <div className="dialog-heading">
        <h2 id={titleId}>{title}</h2>
        <button className="icon-button" onClick={onClose} aria-label="Close dialog">
          ×
        </button>
      </div>
      {children}
    </dialog>
  );
}
Dialog.propTypes = {
  title: PropTypes.string,
  onClose: PropTypes.func.isRequired,
  children: PropTypes.node,
};
export function useDraft(key, initial = '') {
  const initialRef = useRef(initial);
  const read = useCallback(() => {
    try {
      return JSON.parse(sessionStorage.getItem('ss:draft:' + key)) ?? initialRef.current;
    } catch {
      return initialRef.current;
    }
  }, [key]);
  const [entry, setEntry] = useState(() => ({ key, value: read() }));
  const value = entry.key === key ? entry.value : read();
  const setValue = useCallback(
    (update) =>
      setEntry((previous) => {
        const oldValue = previous.key === key ? previous.value : read();
        return { key, value: typeof update === 'function' ? update(oldValue) : update };
      }),
    [key, read],
  );
  useEffect(() => {
    try {
      sessionStorage.setItem('ss:draft:' + key, JSON.stringify(value));
    } catch {
      /* Storage can be unavailable in private mode. */
    }
  }, [key, value]);
  return [value, setValue];
}
export function useTask() {
  const { pathname } = useLocation();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(null);
  const controller = useRef(null),
    mounted = useRef(true);
  useEffect(() => () => controller.current?.abort(), [pathname]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
    };
  }, []);
  const run = async (work) => {
    if (controller.current) return;
    const active = new AbortController();
    controller.current = active;
    setBusy(true);
    setError(null);
    try {
      return await work(active.signal);
    } catch (err) {
      if (mounted.current && err.code !== 'ERR_CANCELED') setError(err);
      return undefined;
    } finally {
      if (mounted.current) setBusy(false);
      if (controller.current === active) controller.current = null;
    }
  };
  const cancel = () => controller.current?.abort();
  return { busy, error, setError, run, cancel };
}
export function Status({ busy, onCancel, label = 'Working on your request…' }) {
  return busy ? (
    <div className="status" role="status">
      <span className="spinner" />
      {label}
      {onCancel && (
        <button className="text-button" onClick={onCancel}>
          Stop
        </button>
      )}
    </div>
  ) : null;
}
Status.propTypes = { busy: PropTypes.bool, onCancel: PropTypes.func, label: PropTypes.string };
