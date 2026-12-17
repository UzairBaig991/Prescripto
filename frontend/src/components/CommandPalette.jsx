import { useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppContext } from '../Context/AppContext';

const staticPages = [
  { label: 'Home', hint: 'Main landing page', path: '/' },
  { label: 'My Health Hub', hint: 'Dashboard, Pill Tracker & Emergency Medical ID', path: '/dashboard' },
  { label: 'Smart Symptom Checker', hint: '3-step triage & specialist recommendation', path: '/symptom-checker' },
  { label: 'Find Doctors', hint: 'Browse, filter & compare specialists', path: '/doctors' },
  { label: 'My Appointments', hint: 'Manage bookings, calendar & prescriptions', path: '/my-appointment' },
  { label: 'Medical Records', hint: 'Keep lab reports and scans for your doctor', path: '/records' },
  { label: 'Family', hint: 'Book for your children or parents', path: '/family' },
  { label: 'Billing & Receipts', hint: 'Pay for visits and print receipts', path: '/billing' },
  { label: 'Health Tools & Vitals', hint: 'BMI, Hydration & Vitals Trend Chart', path: '/health-tools' },
  { label: 'Saved Doctors', hint: 'Your bookmarked specialists', path: '/saved-doctors' },
  { label: 'My Profile & Medical Info', hint: 'Update blood group, allergies & password', path: '/my-profile' },
  { label: 'Contact & FAQ', hint: 'Support form & WhatsApp chat', path: '/contact' },
];

const CommandPalette = () => {
  const { doctors } = useContext(AppContext);
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    const onCustomOpen = () => setOpen(true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('prescripto:open-command', onCustomOpen);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('prescripto:open-command', onCustomOpen);
    };
  }, []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matchedPages = staticPages
      .filter((p) => !q || p.label.toLowerCase().includes(q) || p.hint.toLowerCase().includes(q))
      .map((p) => ({ ...p, category: 'Page' }));

    const matchedDoctors = doctors
      .filter(
        (d) =>
          !q ||
          d.name?.toLowerCase().includes(q) ||
          d.speciality?.toLowerCase().includes(q) ||
          d.degree?.toLowerCase().includes(q)
      )
      .slice(0, 6)
      .map((d) => ({
        label: d.name,
        hint: `${d.speciality} · ${d.degree}`,
        path: `/appointment/${d._id}`,
        category: 'Doctor',
      }));

    return [...matchedDoctors, ...matchedPages].slice(0, 9);
  }, [doctors, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  if (!open) return null;

  const selectItem = (item) => {
    if (!item) return;
    setOpen(false);
    setQuery('');
    navigate(item.path);
    window.scrollTo(0, 0);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-4 pt-[12vh]"
      onMouseDown={() => setOpen(false)}
    >
      <div
        role="dialog"
        aria-label="Quick Command Search"
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl"
      >
        <div className="flex items-center border-b px-4 py-3">
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((i) => Math.min(results.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                selectItem(results[activeIndex]);
              }
            }}
            placeholder="Search doctors, specialities, or jump to any page…"
            className="w-full bg-transparent text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none"
          />
          <kbd className="rounded border bg-gray-100 px-1.5 py-0.5 text-[10px] text-gray-500">ESC</kbd>
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-gray-100">
          {results.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-gray-500">No matching doctors or pages.</p>
          ) : (
            results.map((item, idx) => (
              <button
                key={`${item.category}-${item.path}`}
                type="button"
                onClick={() => selectItem(item)}
                onMouseEnter={() => setActiveIndex(idx)}
                className={`flex w-full items-center justify-between px-4 py-3 text-left text-sm transition ${
                  idx === activeIndex ? 'bg-indigo-50 text-primary' : 'text-gray-700 hover:bg-gray-50'
                }`}
              >
                <div>
                  <p className="font-medium">{item.label}</p>
                  <p className="text-xs text-gray-500">{item.hint}</p>
                </div>
                <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-[10px] font-medium text-gray-600">
                  {item.category}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default CommandPalette;
