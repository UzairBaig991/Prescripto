import { useState } from 'react';
import { toast } from 'react-toastify';
import { dateKey, formatVisitDate } from '../utils/finance';
import { inputClass, quietButton } from './finance/ui';

/**
 * Days a doctor is away. Saves as soon as something is added or removed.
 * `onSave(timeOff)` returns the server's answer.
 */
const TimeOffEditor = ({ timeOff = [], onSave }) => {
  const today = dateKey(new Date());
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [clashes, setClashes] = useState(0);
  const upcoming = timeOff.filter((leave) => leave.to >= today);

  const save = async (next, after) => {
    if (busy) return;
    setBusy(true);
    try {
      const data = await onSave(next);
      setClashes(data.visitsDuringLeave || 0);
      toast.success('Leave saved.');
      after?.();
    } catch (error) {
      toast.error(error.response?.data?.message || error.message || 'Leave could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  const add = () => {
    if (!from) return toast.error('Choose the first day of leave.');
    const until = to || from;
    if (until < from) return toast.error('The last day must be after the first.');
    return save([...upcoming, { from, to: until }], () => {
      setFrom('');
      setTo('');
    });
  };

  return (
    <div className="space-y-3 text-sm">
      {upcoming.length === 0 ? (
        <p className="text-gray-500">No leave planned.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {upcoming.map((leave) => (
            <li key={`${leave.from}-${leave.to}`} className="flex items-center justify-between gap-3 px-3 py-2">
              <span className="text-gray-800">
                {formatVisitDate(leave.from)}{leave.to !== leave.from && ` to ${formatVisitDate(leave.to)}`}
              </span>
              <button type="button" disabled={busy} onClick={() => save(upcoming.filter((row) => row !== leave))} className="text-xs font-medium text-red-600 hover:underline disabled:opacity-50">
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      {clashes > 0 && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-800" role="alert">
          {clashes} {clashes === 1 ? 'visit is' : 'visits are'} already booked on these days. They are not cancelled: ask the clinic to move or cover them.
        </p>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-gray-700">
          First day
          <input type="date" min={today} value={from} onChange={(event) => setFrom(event.target.value)} className={`${inputClass} mt-1`} />
        </label>
        <label className="text-gray-700">
          Last day
          <input type="date" min={from || today} value={to} onChange={(event) => setTo(event.target.value)} className={`${inputClass} mt-1`} />
        </label>
        <button type="button" disabled={busy} onClick={add} className={quietButton}>{busy ? 'Saving…' : 'Add leave'}</button>
      </div>
    </div>
  );
};

export default TimeOffEditor;
