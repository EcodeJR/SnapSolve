import { useState } from 'react';
import { Field } from './ui';
export default function ConceptLab() {
  const [slope, setSlope] = useState(2),
    [intercept, setIntercept] = useState(1),
    [prediction, setPrediction] = useState(''),
    [reveal, setReveal] = useState(false);
  const points = Array.from({ length: 5 }, (_, i) => i - 2).map((x) => ({
    x,
    y: slope * x + intercept,
  }));
  const path =
    'M 0 ' + (130 - (-5 * slope + intercept) * 8) + ' L 300 ' + (130 - (5 * slope + intercept) * 8);
  return (
    <section className="panel stack">
      <span className="badge">CONCEPT LAB · CHECKED ARITHMETIC</span>
      <h2>What changes when a line gets steeper?</h2>
      <p className="muted">
        Move the coefficient and constant. Predict the value before revealing it.
      </p>
      <div className="form-grid">
        <Field
          label={'Coefficient a: ' + slope}
          type="range"
          min={-5}
          max={5}
          value={slope}
          onChange={(e) => {
            setSlope(Number(e.target.value));
            setReveal(false);
          }}
        />
        <Field
          label={'Constant b: ' + intercept}
          type="range"
          min={-10}
          max={10}
          value={intercept}
          onChange={(e) => {
            setIntercept(Number(e.target.value));
            setReveal(false);
          }}
        />
      </div>
      <p>
        y = {slope}x {intercept >= 0 ? '+' : '−'} {Math.abs(intercept)}
      </p>
      <svg
        viewBox="0 0 300 260"
        role="img"
        aria-label={
          'Graph of y equals ' + slope + ' times x plus ' + intercept + '. A data table follows.'
        }
        style={{ width: '100%', maxWidth: 420, background: 'var(--canvas)', borderRadius: 10 }}
      >
        <defs>
          <clipPath id="graph-clip">
            <rect width="300" height="260" />
          </clipPath>
        </defs>
        <path d="M0 130H300M150 0V260" stroke="var(--muted)" strokeWidth=".7" />
        <g clipPath="url(#graph-clip)">
          <path d={path} stroke="var(--brand)" strokeWidth="3" fill="none" />
        </g>
        <text x="282" y="148" fill="var(--muted)" fontSize="12">
          x
        </text>
        <text x="160" y="15" fill="var(--muted)" fontSize="12">
          y
        </text>
      </svg>
      <div className="form-grid">
        <Field
          label="What is y when x = 2?"
          value={prediction}
          onChange={(e) => setPrediction(e.target.value)}
          inputMode="decimal"
        />
        <button className="button" onClick={() => setReveal(true)}>
          Check my prediction
        </button>
      </div>
      {reveal && (
        <div className="notice" role="status">
          {prediction.trim() && Number(prediction) === slope * 2 + intercept
            ? 'You’ve got it. '
            : ''}
          y = {slope} × 2 {intercept >= 0 ? '+' : '−'} {Math.abs(intercept)} ={' '}
          {slope * 2 + intercept}.
        </div>
      )}
      <details>
        <summary>Read the values as a table</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">x</th>
              <th scope="col">y</th>
            </tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.x}>
                <td>{p.x}</td>
                <td>{p.y}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
