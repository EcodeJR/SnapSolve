import { useState } from 'react';
import { NavLink, Link, Outlet } from 'react-router-dom';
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
} from 'react-icons/fi';
import { Brand, Dialog } from './ui';
import { useAuth } from './context';
const links = [
  ['', 'Today', FiHome],
  ['capture', 'Capture', FiCamera],
  ['practice', 'Practice', FiLayers],
  ['subjects', 'Subjects', FiBookOpen],
  ['library', 'Library', FiBookOpen],
  ['progress', 'Progress', FiTrendingUp],
];
export default function Shell() {
  const { user, connectionError } = useAuth();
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
    </div>
  );
}
