const VitalsChart = ({ vitals }) => {
  // Take up to 10 most recent readings with BP or HR in chronological order
  const points = [...(vitals || [])]
    .filter((v) => v.systolic || v.diastolic || v.heartRate)
    .slice(0, 10)
    .reverse();

  if (points.length < 2) return null;

  const width = 620;
  const height = 180;
  const padX = 36;
  const padY = 20;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const allValues = points.flatMap((p) => [p.systolic, p.diastolic, p.heartRate].filter((n) => typeof n === 'number'));
  const minVal = Math.max(40, Math.min(...allValues) - 10);
  const maxVal = Math.max(minVal + 20, Math.max(...allValues) + 10);

  const getX = (idx) => padX + (idx / (points.length - 1)) * plotW;
  const getY = (val) => padY + plotH - ((val - minVal) / (maxVal - minVal)) * plotH;

  const buildPath = (key) => {
    const valid = points
      .map((p, idx) => (typeof p[key] === 'number' ? { x: getX(idx), y: getY(p[key]) } : null))
      .filter(Boolean);
    if (valid.length < 2) return '';
    return valid.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');
  };

  const sysPath = buildPath('systolic');
  const diaPath = buildPath('diastolic');
  const hrPath = buildPath('heartRate');

  return (
    <div className="mt-5 rounded-xl border border-gray-200 bg-gray-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-600">
          Vitals Trend (Last {points.length} Readings)
        </p>
        <div className="flex items-center gap-3 text-[11px] text-gray-600">
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#5f6FFF]" /> Systolic
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-500" /> Diastolic
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-500" /> Heart Rate
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-44 overflow-visible">
        {[0, 0.5, 1].map((ratio) => {
          const y = padY + plotH * ratio;
          const labelVal = Math.round(maxVal - (maxVal - minVal) * ratio);
          return (
            <g key={ratio}>
              <line x1={padX} y1={y} x2={width - padX} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
              <text x={padX - 6} y={y + 4} textAnchor="end" fontSize="10" fill="#94a3b8">
                {labelVal}
              </text>
            </g>
          );
        })}

        {sysPath && <path d={sysPath} fill="none" stroke="#5f6FFF" strokeWidth="2.5" strokeLinecap="round" />}
        {diaPath && <path d={diaPath} fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" />}
        {hrPath && <path d={hrPath} fill="none" stroke="#f59e0b" strokeWidth="2" strokeDasharray="4 3" />}

        {points.map((p, idx) => {
          const x = getX(idx);
          return (
            <g key={p._id || idx}>
              {typeof p.systolic === 'number' && (
                <circle cx={x} cy={getY(p.systolic)} r="3.5" fill="#5f6FFF">
                  <title>{`Systolic: ${p.systolic} mmHg`}</title>
                </circle>
              )}
              {typeof p.diastolic === 'number' && (
                <circle cx={x} cy={getY(p.diastolic)} r="3.5" fill="#10b981">
                  <title>{`Diastolic: ${p.diastolic} mmHg`}</title>
                </circle>
              )}
              {typeof p.heartRate === 'number' && (
                <circle cx={x} cy={getY(p.heartRate)} r="3" fill="#f59e0b">
                  <title>{`Heart Rate: ${p.heartRate} bpm`}</title>
                </circle>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};

export default VitalsChart;
