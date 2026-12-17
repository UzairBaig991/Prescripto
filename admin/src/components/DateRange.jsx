import { dateKey, daysAgo } from '../utils/finance';
import { inputClass } from './finance/ui';

const monthStart = () => dateKey(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
const PRESETS = [
  ['Today', () => daysAgo(0)],
  ['7 days', () => daysAgo(6)],
  ['30 days', () => daysAgo(29)],
  ['This month', monthStart],
];

const DateRange = ({ range, onChange }) => (
  <div className="mb-5 flex flex-wrap items-center gap-2">
    {PRESETS.map(([label, from]) => {
      const selected = range.from === from() && range.to === daysAgo(0);
      return (
        <button
          key={label}
          type="button"
          aria-pressed={selected}
          onClick={() => onChange({ from: from(), to: daysAgo(0) })}
          className={`rounded-full px-4 py-1.5 text-sm font-medium ${selected ? 'bg-primary text-white' : 'border border-gray-300 text-gray-600 hover:bg-gray-50'}`}
        >
          {label}
        </button>
      );
    })}
    <input type="date" aria-label="From date" className={`${inputClass} !w-auto`} value={range.from} max={range.to} onChange={(event) => onChange({ ...range, from: event.target.value })} />
    <span className="text-sm text-gray-500">to</span>
    <input type="date" aria-label="To date" className={`${inputClass} !w-auto`} value={range.to} min={range.from} onChange={(event) => onChange({ ...range, to: event.target.value })} />
  </div>
);

export default DateRange;
