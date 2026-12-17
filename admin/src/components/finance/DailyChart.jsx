import { useState } from 'react';
import { formatRs, formatVisitDate } from '../../utils/finance';

const HEIGHT = 200;

/** Round the top of the scale up to 1, 2 or 5 times a power of ten. */
const niceMax = (value) => {
  if (value <= 0) return 100;
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 5, 10].map((step) => step * power).find((step) => step >= value);
};

/** Money collected per day. One series, so the title names it and no legend is needed. */
const DailyChart = ({ days }) => {
  const [active, setActive] = useState(null);
  const top = niceMax(Math.max(...days.map((day) => day.collected)));
  const labelEvery = Math.ceil(days.length / 7);
  const hovered = active === null ? null : days[active];

  return (
    <div>
      <div className="flex gap-3">
        <div className="relative w-14 shrink-0 text-right text-[11px] text-gray-500" style={{ height: HEIGHT }} aria-hidden="true">
          {[1, 0.5, 0].map((part) => (
            <span key={part} className="absolute right-0 -translate-y-1/2" style={{ top: `${(1 - part) * 100}%` }}>
              {(top * part).toLocaleString('en-US')}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1" style={{ height: HEIGHT }} onMouseLeave={() => setActive(null)}>
          {[0, 50, 100].map((line) => (
            <span key={line} className="absolute inset-x-0 border-t border-gray-200" style={{ top: `${line}%` }} />
          ))}
          <div className="absolute inset-0 flex items-end">
            {days.map((day, index) => (
              <button
                key={day.date}
                type="button"
                aria-label={`${formatVisitDate(day.date)}: ${formatRs(day.collected)} collected, ${formatRs(day.refunded)} refunded`}
                onMouseEnter={() => setActive(index)}
                onFocus={() => setActive(index)}
                onBlur={() => setActive(null)}
                className="flex h-full min-w-0 flex-1 cursor-default items-end justify-center px-px focus:outline-none"
              >
                <span
                  className={`block w-full max-w-6 rounded-t bg-primary transition-opacity ${active !== null && active !== index ? 'opacity-40' : ''}`}
                  style={{ height: day.collected > 0 ? `max(2px, ${(day.collected / top) * 100}%)` : 0 }}
                />
              </button>
            ))}
          </div>
          {hovered && (
            <div
              className="pointer-events-none absolute top-0 z-10 whitespace-nowrap rounded-lg border bg-white px-3 py-2 text-xs text-gray-600 shadow-lg"
              style={
                active < days.length / 2
                  ? { left: `${((active + 1) / days.length) * 100}%` }
                  : { right: `${((days.length - active) / days.length) * 100}%` }
              }
            >
              <p className="font-semibold text-gray-900">{formatVisitDate(hovered.date)}</p>
              <p>Collected {formatRs(hovered.collected)}</p>
              {hovered.refunded > 0 && <p>Refunded {formatRs(hovered.refunded)}</p>}
            </div>
          )}
        </div>
      </div>
      <div className="ml-[68px] mt-2 flex text-[11px] text-gray-500" aria-hidden="true">
        {days.map((day, index) => (
          <span key={day.date} className="min-w-0 flex-1 overflow-visible whitespace-nowrap">
            {index % labelEvery === 0
              ? new Date(`${day.date}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
              : ''}
          </span>
        ))}
      </div>
    </div>
  );
};

export default DailyChart;
