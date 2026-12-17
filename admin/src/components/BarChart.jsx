const HEIGHT = 160;

/** Counts side by side. One series, so the heading above names it. Every bar carries its own number. */
const BarChart = ({ bars }) => {
  const top = Math.max(1, ...bars.map((bar) => bar.value));
  return (
    <ul className="flex items-end gap-0.5">
      {bars.map((bar) => (
        <li key={bar.label} className="group flex min-w-0 flex-1 flex-col items-center text-xs text-gray-600" title={`${bar.title || bar.label}: ${bar.value} ${bar.value === 1 ? 'visit' : 'visits'}`}>
          <span className="mb-1 font-medium text-gray-700">{bar.value || ''}</span>
          <span className="flex w-full items-end justify-center border-b border-gray-300" style={{ height: HEIGHT }}>
            <span className="block w-full max-w-8 rounded-t bg-primary group-hover:opacity-80" style={{ height: bar.value ? `max(2px, ${(bar.value / top) * 100}%)` : 0 }} />
          </span>
          <span className="mt-1">{bar.label}</span>
        </li>
      ))}
    </ul>
  );
};

export default BarChart;
