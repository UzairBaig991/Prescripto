const TRACE =
  'M0 60 H150 l14 -10 14 10 h26 l10 8 14 -56 16 84 12 -36 h30 l18 -16 18 16 H560 l14 -10 14 10 h26 l10 8 14 -56 16 84 12 -36 h30 l18 -16 18 16 H1200';

/** Decorative ECG trace with a pulse travelling along it. */
const HeartbeatLine = ({ className = '' }) => (
  <svg
    className={`fx-ecg pointer-events-none absolute inset-x-0 w-full ${className}`}
    viewBox="0 0 1200 120"
    preserveAspectRatio="none"
    aria-hidden="true"
  >
    <path d={TRACE} vectorEffect="non-scaling-stroke" />
    <path d={TRACE} pathLength="100" />
  </svg>
);

export default HeartbeatLine;
