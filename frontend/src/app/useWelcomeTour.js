import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { patch } from '../utils/api';
import { tourSteps } from './guide-content';
const keyFor = (identity) => 'ss:onboarding:' + identity;
function read(identity) {
  try {
    const value = JSON.parse(localStorage.getItem(keyFor(identity)));
    return value?.version === 1 &&
      Number.isInteger(value.step) &&
      value.step >= 0 &&
      value.step < tourSteps.length &&
      ['new', 'dismissed', 'completed'].includes(value.status)
      ? value
      : null;
  } catch {
    return null;
  }
}
function write(identity, value) {
  try {
    localStorage.setItem(keyFor(identity), JSON.stringify(value));
  } catch {
    /* The guide also works without browser storage. */
  }
}
export default function useWelcomeTour(user, refresh) {
  const { pathname, search } = useLocation(),
    navigate = useNavigate(),
    identity = user?.id || 'guest',
    status = user?.preferences?.onboarding?.status,
    serverStep = user?.preferences?.onboarding?.step || 0,
    offline = Boolean(user?.offline);
  const [tour, setTour] = useState(null),
    [notice, setNotice] = useState('');
  const dismissed = useRef(new Set());
  useEffect(() => {
    setTour((current) => (current?.owner === identity ? current : null));
    setNotice('');
  }, [identity]);
  useEffect(() => {
    const params = new URLSearchParams(search),
      local = read(identity);
    if (pathname === '/app/guide' && params.get('tour') === '1') {
      setTour({
        owner: identity,
        step: 0,
        wasCompleted: status === 'completed' || local?.status === 'completed',
      });
      params.delete('tour');
      navigate({ pathname, search: params.toString() }, { replace: true });
      return;
    }
    if (
      user &&
      !offline &&
      status === 'new' &&
      !dismissed.current.has(identity) &&
      pathname !== '/app/guide' &&
      (!local || local.status === 'new')
    )
      setTour((current) =>
        current?.owner === identity
          ? current
          : {
              owner: identity,
              step: local?.step ?? Math.min(4, Math.max(0, serverStep)),
              wasCompleted: false,
            },
      );
  }, [identity, status, serverStep, offline, pathname, search, navigate, user]);
  function onStep(step) {
    if (!tour) return;
    setTour({ ...tour, step });
    write(identity, { version: 1, status: tour.wasCompleted ? 'completed' : 'new', step });
  }
  function finish(choice) {
    if (!tour) return;
    const onboarding = {
      version: 1,
      status: tour.wasCompleted ? 'completed' : choice,
      step: choice === 'completed' || tour.wasCompleted ? tourSteps.length - 1 : tour.step,
    };
    write(identity, onboarding);
    setTour(null);
    dismissed.current.add(identity);
    if (user && !offline)
      patch('/main/settings', { preferences: { onboarding } })
        .then(() => refresh())
        .catch(() =>
          setNotice(
            'Your tour choice is saved on this device. We could not sync it to your account; you can reopen the Study guide anytime.',
          ),
        );
  }
  return {
    tour: tour?.owner === identity ? tour : null,
    onStep,
    onClose: () => finish('dismissed'),
    onComplete: () => finish('completed'),
    notice,
    clearNotice: () => setNotice(''),
  };
}
