import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  NavLink,
  useLocation,
} from "react-router-dom";
import {
  FiGrid,
  FiUsers,
  FiCpu,
  FiMail,
  FiMessageSquare,
  FiFolder,
  FiBookOpen,
  FiActivity,
  FiShield,
  FiSettings,
  FiLogOut,
  FiArrowUpRight,
  FiMenu,
  FiX,
  FiCheck,
} from "react-icons/fi";
import { api, setCsrf, setExpired } from "./api";
import { Brand, ErrorNotice } from "./ui";
import Sessions from "./Sessions";
import "./styles.css";
import { Overview } from "./Overview";
import { Users, UserDetail } from "./Users";
import { AI } from "./AI";
import { Emails } from "./Emails";
import { Support, Ticket } from "./Support";
import { Content } from "./Content";
import { Audit } from "./Audit";
import { System } from "./System";
import { Settings } from "./Settings";
const sections = [
  ["/", "Overview", FiGrid],
  ["/users", "Users", FiUsers],
  ["/ai", "AI & usage", FiCpu],
  ["/emails", "Email", FiMail],
  ["/support", "Support inbox", FiMessageSquare],
  ["/content", "Study content", FiFolder],
  ["/classes", "Classrooms", FiBookOpen],
  ["/team", "Team & access", FiShield],
  ["/sessions", "Admin sessions", FiShield],
  ["/audit", "Audit log", FiActivity],
  ["/system", "System health", FiActivity],
  ["/settings", "Settings", FiSettings],
];
function Login({ onLogin, expired, connectionError }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await api(
        "/auth/signin",
        "POST",
        Object.fromEntries(new FormData(e.currentTarget)),
      );
      setCsrf(result.csrf);
      onLogin(result.user);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login">
      <div className="login-story">
        <Brand />
        <div>
          <p className="eyebrow">A LITTLE CARE. A BIG DIFFERENCE.</p>
          <h2>
            Keep the learning
            <br />
            moving forward.
          </h2>
          <p>
            Your place to care for the people, systems, and small details that
            make SnapSolve work.
          </p>
        </div>
        <span className="login-foot">SnapSolve · Operations workspace</span>
        <div className="orbit" aria-hidden="true" />
      </div>
      <section className="login-form">
        <div className="mobile-brand">
          <Brand />
        </div>
        <div className="login-card">
          <span className="icon-tile">
            <FiShield />
          </span>
          <p className="eyebrow">AUTHORIZED TEAM MEMBERS</p>
          <h1>Welcome to the console.</h1>
          <p className="muted">Sign in with your SnapSolve admin account.</p>
          {connectionError && <ErrorNotice error={connectionError} />}
          {expired && (
            <p className="notice">
              Your session ended. Sign in again to continue.
            </p>
          )}
          <form onSubmit={submit}>
            <label>
              Email address
              <input
                name="email"
                type="email"
                autoComplete="username"
                required
                placeholder="you@example.com"
              />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </label>
            {error && <ErrorNotice error={error} />}
            <button className="primary full" disabled={busy}>
              {busy ? "Signing in…" : "Sign in to admin"}
              <FiArrowUpRight />
            </button>
          </form>
          <p className="help-text">
            Access is granted by an owner. Account recovery is available on the{" "}
            <a href="https://snap-solve-ecodejr.vercel.app/forgot-password">
              SnapSolve website
            </a>
            .
          </p>
        </div>
      </section>
    </main>
  );
}
class Boundary extends React.Component {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? (
      <main className="fatal">
        <h1>The console needs a refresh.</h1>
        <p>Your server-side data is safe. Reload to continue.</p>
        <button onClick={() => window.location.reload()}>Reload console</button>
      </main>
    ) : (
      this.props.children
    );
  }
}
function App() {
  const [user, setUser] = useState(null),
    [ready, setReady] = useState(false),
    [expired, setWasExpired] = useState(false),
    [menu, setMenu] = useState(false),
    [toast, setToast] = useState(""),
    [signoutError, setSignoutError] = useState(""),
    [connectionError, setConnectionError] = useState(""),
    location = useLocation();
  useEffect(() => {
    setExpired(() => {
      setCsrf(null);
      setUser(null);
      setWasExpired(true);
    });
    api("/auth/me")
      .then((d) => {
        setCsrf(d.csrf);
        setUser(d.user);
      })
      .catch((error) => {
        if (error.code !== "ADMIN_SESSION") setConnectionError(error.message);
      })
      .finally(() => setReady(true));
    return () => setExpired(() => {});
  }, []);
  useEffect(() => {
    setMenu(false);
    document.getElementById("main")?.focus();
  }, [location.pathname]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 6000);
    return () => clearTimeout(timer);
  }, [toast]);
  async function signout() {
    try {
      await api("/auth/signout", "POST", {});
      setCsrf(null);
      setUser(null);
    } catch (e) {
      setSignoutError(e.message);
    }
  }
  if (!ready)
    return (
      <main className="initial-loading" role="status">
        <img src="/snapsolveLogo.png" alt="SnapSolve" />
        <span className="spinner" />
        Opening your operations workspace…
      </main>
    );
  if (!user)
    return (
      <Login
        expired={expired}
        connectionError={connectionError}
        onLogin={(value) => {
          setWasExpired(false);
          setUser(value);
        }}
      />
    );
  const current = sections.find(([path]) =>
    path === "/"
      ? location.pathname === "/"
      : location.pathname.startsWith(path),
  );
  const props = { user, notify: setToast };
  return (
    <div className="app">
      <a className="skip" href="#main">
        Skip to content
      </a>
      {menu && (
        <button
          className="nav-backdrop"
          aria-label="Close navigation"
          onClick={() => setMenu(false)}
        />
      )}
      <aside className={menu ? "sidebar open" : "sidebar"}>
        <Brand />
        <div className="nav-caption">MANAGE YOUR WORKSPACE</div>
        <nav aria-label="Admin navigation">
          {sections
            .filter(([path]) => path !== "/sessions" || user.role === "owner")
            .map(([path, label, Icon]) => (
              <NavLink end={path === "/"} key={path} to={path}>
                <Icon />
                <span>{label}</span>
              </NavLink>
            ))}
        </nav>
        <div className="sidebar-bottom">
          <span className="beta-dot" />
          Free beta · Learning first
          <a
            href="https://snap-solve-ecodejr.vercel.app"
            target="_blank"
            rel="noreferrer"
          >
            Open learner app
            <FiArrowUpRight />
          </a>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <button
            className="menu-button"
            aria-label="Toggle navigation"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            {menu ? <FiX /> : <FiMenu />}
          </button>
          <span className="breadcrumb">
            Workspace <span>/</span>{" "}
            <strong>{current?.[1] || "Details"}</strong>
          </span>
          <div className="account">
            <span className="avatar">
              {user.name.slice(0, 1).toUpperCase()}
            </span>
            <div>
              <strong>{user.name}</strong>
              <small>{user.role}</small>
            </div>
            <button title="Sign out" aria-label="Sign out" onClick={signout}>
              <FiLogOut />
            </button>
          </div>
        </header>
        <main id="main" tabIndex="-1">
          {signoutError && <ErrorNotice error={signoutError} />}
          <Routes>
            <Route path="/" element={<Overview />} />
            <Route path="/users" element={<Users {...props} />} />
            <Route path="/users/:id" element={<UserDetail {...props} />} />
            <Route path="/team" element={<Users team {...props} />} />
            <Route path="/ai" element={<AI />} />
            <Route path="/emails" element={<Emails {...props} />} />
            <Route path="/support" element={<Support {...props} />} />
            <Route path="/support/:id" element={<Ticket {...props} />} />
            <Route path="/content" element={<Content {...props} />} />
            <Route path="/classes" element={<Content classes {...props} />} />
            <Route path="/audit" element={<Audit />} />
            <Route path="/sessions" element={<Sessions {...props} />} />
            <Route path="/system" element={<System />} />
            <Route path="/settings" element={<Settings {...props} />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <footer className="footer">
            SnapSolve Admin<span>Built for thoughtful operations.</span>
          </footer>
        </main>
      </div>
      {toast && (
        <div className="toast" role="status">
          <FiCheck />
          {toast}
          <button
            aria-label="Dismiss notification"
            onClick={() => setToast("")}
          >
            <FiX />
          </button>
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(
  <Boundary>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </Boundary>,
);
