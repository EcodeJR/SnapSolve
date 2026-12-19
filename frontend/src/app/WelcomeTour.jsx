import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import PropTypes from 'prop-types';
import { FiArrowRight, FiArrowLeft, FiCheck } from 'react-icons/fi';
import { Dialog } from './ui';
import { GuideIcon } from './StudyGuide';
import { guideFeatures, tourSteps } from './guide-content';
import logo from '../assets/snapsolveLogo.png';
export default function WelcomeTour({ step, onStep, onClose, onComplete }) {
  const heading = useRef(null),
    current = tourSteps[step];
  useEffect(() => {
    heading.current?.focus();
  }, [step]);
  return (
    <Dialog title="Welcome to SnapSolve" onClose={onClose}>
      <div className="welcome-tour">
        <div className="tour-brand">
          <img src={logo} alt="" width="74" height="74" />
          <div>
            <p className="eyebrow" role="status">
              Step {step + 1} of {tourSteps.length}
            </p>
            <p>A little less stuck. A little more understood.</p>
          </div>
        </div>
        <ol className="tour-progress" aria-label="Tour progress">
          {tourSteps.map((item, index) => (
            <li key={item.title} aria-current={index === step ? 'step' : undefined}>
              <button
                className={index <= step ? 'reached' : ''}
                aria-label={'Go to step ' + (index + 1) + ': ' + item.title}
                onClick={() => onStep(index)}
              >
                <span className="sr-only">Step {index + 1}</span>
              </button>
            </li>
          ))}
        </ol>
        <section className="tour-step" key={step} aria-labelledby="tour-step-heading" tabIndex="0">
          <h3 id="tour-step-heading" ref={heading} tabIndex="-1">
            {current.title}
          </h3>
          <p>{current.intro}</p>
          <div className="tour-features">
            {current.features.map((value) => {
              const item = guideFeatures.find((feature) => feature.id === value);
              return (
                <div className="tour-feature" key={value}>
                  <span className="guide-icon">
                    <GuideIcon name={item.icon} />
                  </span>
                  <div>
                    <h4>{item.name}</h4>
                    <p>{item.purpose}</p>
                    <small>{item.where}</small>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
        <div className="tour-actions">
          <button className="button" disabled={!step} onClick={() => onStep(step - 1)}>
            <FiArrowLeft />
            Back
          </button>
          {step < tourSteps.length - 1 ? (
            <button className="button primary" onClick={() => onStep(step + 1)}>
              Next step <FiArrowRight />
            </button>
          ) : (
            <button className="button primary" onClick={onComplete}>
              <FiCheck />
              Finish tour
            </button>
          )}
        </div>
        <div className="tour-secondary">
          <button className="text-button" onClick={onClose}>
            Maybe later
          </button>
          <Link className="text-button" to="/app/guide" onClick={onClose}>
            Read the full Study guide
          </Link>
        </div>
      </div>
    </Dialog>
  );
}
WelcomeTour.propTypes = {
  step: PropTypes.number.isRequired,
  onStep: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
  onComplete: PropTypes.func.isRequired,
};
