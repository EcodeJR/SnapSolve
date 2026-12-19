import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Providers } from './app/context';
import LoadingScreen from './app/LoadingScreen';
const StudyGuide = lazy(() => import('./app/StudyGuide'));
const PublicPages = lazy(() => import('./app/PublicPages'));
const AuthPage = lazy(() => import('./app/AuthPage'));
const Shell = lazy(() => import('./app/Shell'));
const Workspace = lazy(() => import('./app/Workspace'));
const Library = lazy(() => import('./app/Library'));
const StudyTools = lazy(() => import('./app/StudyTools'));
const Learning = lazy(() => import('./app/Learning'));
const Settings = lazy(() => import('./app/Settings'));
const Subjects = lazy(() => import('./app/Subjects'));
const Classes = lazy(() => import('./app/Classes'));
function RouteEffects() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0 });
    document.title =
      'SnapSolve · ' +
      (pathname.includes('/app') ? 'Your study space' : 'Understand your next step');
  }, [pathname]);
  return null;
}
export default function App() {
  return (
    <BrowserRouter>
      <Providers>
        <a className="skip-link" href="#content">
          Skip to content
        </a>
        <RouteEffects />
        <Suspense fallback={<LoadingScreen />}>
          <Routes>
            <Route path="/" element={<PublicPages page="home" />} />
            <Route path="/privacy" element={<PublicPages page="privacy" />} />
            <Route path="/guidelines" element={<PublicPages page="guidelines" />} />
            <Route path="/help" element={<PublicPages page="help" />} />
            <Route path="/privacy_policy" element={<Navigate replace to="/privacy" />} />
            <Route path="/rules" element={<Navigate replace to="/guidelines" />} />
            {[
              'signin',
              'signup',
              'forgot-password',
              'reset-password/:token',
              'verify-email/:token',
            ].map((path) => (
              <Route key={path} path={'/' + path} element={<AuthPage />} />
            ))}
            <Route path="/dashboard" element={<Navigate replace to="/app" />} />
            <Route path="/app" element={<Shell />}>
              <Route index element={<Learning page="today" />} />
              <Route path="capture" element={<Workspace />} />
              <Route path="problems/:id" element={<Workspace />} />
              <Route path="library" element={<Library />} />
              <Route path="tutor/:id?" element={<StudyTools tool="tutor" />} />
              <Route path="study/:id?" element={<StudyTools tool="study" />} />
              <Route path="writing/:id?" element={<StudyTools tool="writing" />} />
              <Route path="practice" element={<Learning page="practice" />} />
              <Route path="progress" element={<Learning page="progress" />} />
              <Route path="settings" element={<Settings />} />
              <Route path="guide" element={<StudyGuide />} />
              <Route path="subjects/:id?" element={<Subjects />} />
              <Route path="sources/:id" element={<Subjects source />} />
              <Route path="classes/:id?" element={<Classes />} />
            </Route>
            <Route path="/share/:token" element={<PublicPages page="share" />} />
            <Route path="*" element={<PublicPages page="404" />} />
          </Routes>
        </Suspense>
      </Providers>
    </BrowserRouter>
  );
}
