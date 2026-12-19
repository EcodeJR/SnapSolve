import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  FiHome,
  FiCamera,
  FiLayers,
  FiBookOpen,
  FiMessageCircle,
  FiEdit3,
  FiFolder,
  FiFileText,
  FiTrendingUp,
  FiDownload,
  FiShare2,
  FiUsers,
  FiSettings,
  FiHelpCircle,
  FiZap,
  FiArrowUpRight,
  FiPlay,
} from 'react-icons/fi';
import PropTypes from 'prop-types';
import { PageHeading, Field } from './ui';
import { guideFeatures } from './guide-content';
const icons = {
  home: FiHome,
  camera: FiCamera,
  layers: FiLayers,
  book: FiBookOpen,
  chat: FiMessageCircle,
  edit: FiEdit3,
  folder: FiFolder,
  file: FiFileText,
  chart: FiTrendingUp,
  download: FiDownload,
  share: FiShare2,
  people: FiUsers,
  settings: FiSettings,
  help: FiHelpCircle,
  bulb: FiZap,
};
export function GuideIcon({ name }) {
  const Icon = icons[name] || FiBookOpen;
  return <Icon aria-hidden="true" />;
}
GuideIcon.propTypes = { name: PropTypes.string };
export default function StudyGuide() {
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' });
  }, [hash]);
  const [query, setQuery] = useState(''),
    [group, setGroup] = useState('All');
  const filtered = guideFeatures.filter(
    (item) =>
      (group === 'All' || item.group === group) &&
      [item.name, item.purpose, item.where, ...item.steps]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <PageHeading
        eyebrow="A LITTLE GUIDANCE GOES A LONG WAY"
        title="Find your feet. Then find your next step."
      >
        A guide to every tab and tool in your SnapSolve workspace. Browse at your own pace, or take
        the quick tour.
      </PageHeading>
      <section className="guide-welcome panel">
        <div>
          <span className="badge">YOUR FIRST FIVE MINUTES</span>
          <h2>Start with one clear question.</h2>
          <p>
            Try the sample, read a hint, and explain the next step in your own words. You can
            explore the rest when you need it.
          </p>
        </div>
        <div className="guide-start-actions">
          <Link className="button primary" to="/app/guide?tour=1">
            <FiPlay />
            Start quick tour
          </Link>
          <Link className="button" to="/app/capture?sample=1">
            Try a sample question <FiArrowUpRight />
          </Link>
        </div>
      </section>
      <div className="guide-search">
        <Field
          label="Find a page or feature"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Try notes, quizzes, mistakes, or downloads…"
        />
        <div className="guide-filters" role="group" aria-label="Feature categories">
          {['All', 'Start', 'Create', 'Organize', 'Practice', 'Account'].map((value) => (
            <button
              className="button small"
              key={value}
              aria-pressed={group === value}
              onClick={() => setGroup(value)}
            >
              {value}
            </button>
          ))}
        </div>
      </div>
      <p className="muted guide-count" role="status">
        {filtered.length} feature{filtered.length === 1 ? '' : 's'} to explore
      </p>
      <div className="guide-feature-grid">
        {filtered.map((item) => (
          <article className="panel guide-feature" id={'guide-' + item.id} key={item.id}>
            <div className="guide-feature-top">
              <span className="guide-icon">
                <GuideIcon name={item.icon} />
              </span>
              <span className="eyebrow">{item.group}</span>
            </div>
            <h2>{item.name}</h2>
            <p>{item.purpose}</p>
            <p className="guide-location">Find it: {item.where}</p>
            <details>
              <summary>How to use {item.name}</summary>
              <ol>
                {item.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              {item.note && <p className="guide-note">{item.note}</p>}
            </details>
            <Link className="text-button" to={item.href}>
              Open {item.name} <FiArrowUpRight />
            </Link>
          </article>
        ))}
      </div>
      {!filtered.length && (
        <section className="panel empty">
          <h2>No matching feature yet.</h2>
          <p>Try another search, or show all categories.</p>
          <button
            className="button"
            onClick={() => {
              setGroup('All');
              setQuery('');
            }}
          >
            Show every feature
          </button>
        </section>
      )}
      <section className="notice guide-reminder">
        <FiHelpCircle aria-hidden="true" />
        <p>
          Use the <strong>Page help</strong> button in your workspace for guidance on the page you
          are using. You can reopen this guide from the sidebar, mobile menu, or Settings.
        </p>
      </section>
    </>
  );
}
