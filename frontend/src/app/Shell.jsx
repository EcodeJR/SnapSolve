import { useState } from 'react';
import { NavLink, Link, Outlet, useLocation } from 'react-router-dom';
import {
  FiHome,
  FiCamera,
  FiLayers,
  FiBookOpen,
  FiTrendingUp,
  FiSettings,
  FiPlus,
  FiArrowUpRight,
  FiMenu,
  FiHelpCircle,
} from 'react-icons/fi';
import { Brand, Dialog } from './ui';
import { useAuth } from './context';
import WelcomeTour from './WelcomeTour';
import useWelcomeTour from './useWelcomeTour';
import { featureForPath } from './guide-content';
const links = [
  ['', 'Today', FiHome],
  ['capture', 'Capture', FiCamera],
  ['practice', 'Practice', FiLayers],
  ['subjects', 'Subjects', FiBookOpen],
  ['library', 'Library', FiBookOpen],
  ['progress', 'Progress', FiTrendingUp],
];
export default function Shell() {
  const { user, connectionError, refresh } = useAuth();
  const { pathname } = useLocation(),
    feature = featureForPath(pathname);
  const welcome = useWelcomeTour(user, refresh);
  const [pageHelp, setPageHelp] = useState(false);
  const [menu, setMenu] = useState(false),
    [newMenu, setNewMenu] = useState(false);
  const navigation = (
    <>
      {links.map(([path, label, Icon]) => (
        <NavLink key={path} to={'/app/' + path} end={!path} onClick={() => setMenu(false)}>
          <Icon aria-hidden="true" />
          {label}
        </NavLink>
      ))}
    </>
  );
  return (
    <div className="study-shell">
      <aside className="sidebar" aria-label="Workspace navigation">
        <Brand />
        <button className="button primary new-button" onClick={() => setNewMenu(true)}>
          <FiPlus /> New activity
        </button>
        <nav aria-label="Study navigation">{navigation}</nav>
        <div className="sidebar-bottom">
          <div className="sidebar-tip">
            <span>SMALL STEPS, REAL PROGRESS</span>
            <p>
              A little understanding today.
              <br />
              More confidence tomorrow.
            </p>
          </div>
          <NavLink to="/app/settings">
            <FiSettings />
            Settings
          </NavLink>
          <Link to="/app/classes">
            Classroom pilot <FiArrowUpRight />
          </Link>
          <Link to="/help">
            Help & feedback <FiArrowUpRight />
          </Link>
          <NavLink to="/app/guide">
            <FiBookOpen />
            Study guide
          </NavLink>
        </div>
      </aside>
      <div className="study-main">
        <header className="study-topbar">
          <button
            className="icon-button mobile-only"
            onClick={() => setMenu(true)}
            aria-label="Open navigation"
          >
            <FiMenu />
          </button>
          <span className="breadcrumb">
            Your study space <span>/</span> <strong>One step at a time</strong>
          </span>
          <div className="topbar-account">
            {pathname !== '/app/guide' && (
              <button
                className="icon-button"
                onClick={() => setPageHelp(true)}
                aria-label="Page help"
                title={'About ' + feature.name}
              >
                <FiHelpCircle />
              </button>
            )}
            <span className="connection-dot" />
            <span>{user ? user.name : 'Guest workspace'}</span>
            {!user && (
              <Link className="button small" to="/signin">
                Sign in
              </Link>
            )}
            {user && (
              <Link to="/app/settings" className="avatar" aria-label="Your account">
                {user.name[0].toUpperCase()}
              </Link>
            )}
          </div>
        </header>
        <main id="content" className="workspace-content">
          {welcome.notice && (
            <div className="notice guide-sync-notice" role="status">
              <p>{welcome.notice}</p>
              <button
                className="icon-button"
                aria-label="Dismiss guide notice"
                onClick={welcome.clearNotice}
              >
                ×
              </button>
            </div>
          )}
          {connectionError && (
            <div className="notice" role="status">
              Cloud connection unavailable. Samples and downloaded review sets still work.
            </div>
          )}
          <Outlet key={user?.id || 'guest'} />
        </main>
        <nav className="mobile-nav" aria-label="Quick navigation">
          {navigation}
        </nav>
      </div>
      {menu && (
        <Dialog title="Your study space" onClose={() => setMenu(false)}>
          <nav className="dialog-nav">
            {navigation}
            <Link to="/app/classes" onClick={() => setMenu(false)}>
              Classroom pilot
            </Link>
            <Link to="/app/settings" onClick={() => setMenu(false)}>
              Settings
            </Link>
            <Link to="/app/guide" onClick={() => setMenu(false)}>
              Study guide
            </Link>
            <Link to="/help" onClick={() => setMenu(false)}>
              Help & feedback
            </Link>
          </nav>
        </Dialog>
      )}
      {newMenu && (
        <Dialog title="What would you like to work on?" onClose={() => setNewMenu(false)}>
          <div className="action-list">
            {[
              ['capture', 'Scan or type a question', 'Understand the step you are stuck on.'],
              ['tutor', 'Talk it through', 'A focused conversation with your tutor.'],
              ['study', 'Build a study guide', 'Notes and questions for your next topic.'],
              ['writing', 'Improve your writing', 'Helpful feedback, in your own voice.'],
            ].map(([path, title, description]) => (
              <Link key={path} to={'/app/' + path} onClick={() => setNewMenu(false)}>
                <strong>{title}</strong>
                <span>{description}</span>
                <FiArrowUpRight />
              </Link>
            ))}
          </div>
        </Dialog>
      )}
      {welcome.tour && (
        <WelcomeTour
          step={welcome.tour.step}
          onStep={welcome.onStep}
          onClose={welcome.onClose}
          onComplete={welcome.onComplete}
        />
      )}
      {pageHelp && (
        <Dialog title={'About ' + feature.name} onClose={() => setPageHelp(false)}>
          <div className="page-guide">
            <p>{feature.purpose}</p>
            <p className="guide-location">Find it: {feature.where}</p>
            <ol>
              {feature.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            {feature.note && <p className="guide-note">{feature.note}</p>}
            <Link
              className="button primary"
              to={'/app/guide#guide-' + feature.id}
              onClick={() => setPageHelp(false)}
            >
              Explore the full Study guide <FiArrowUpRight />
            </Link>
          </div>
        </Dialog>
      )}
    </div>
  );
}
