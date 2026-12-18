import logo from '../assets/snapsolveLogo.png';

export default function LoadingScreen() {
  return (
    <main id="content" className="route-loading" role="status" aria-live="polite" aria-busy="true">
      <section className="loading-card">
        <div className="loading-art" aria-hidden="true">
          <span className="loading-orbit" />
          <span className="loading-note loading-note-first">x + 2</span>
          <span className="loading-note loading-note-last">one step →</span>
          <img className="loading-logo" src={logo} alt="" width="156" height="156" />
        </div>
        <p className="eyebrow">SNAPSOLVE · YOUR NEXT CLEAR MOMENT</p>
        <h1>One step closer to clarity.</h1>
        <p className="loading-caption">Preparing your study space…</p>
        <div className="loading-track" aria-hidden="true">
          <span />
        </div>
        <p className="loading-footnote">Capture · Understand · Practise</p>
      </section>
    </main>
  );
}
