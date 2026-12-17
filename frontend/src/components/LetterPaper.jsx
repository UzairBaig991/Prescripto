// The same paper is in admin/src/components/doctor/LetterPaper.jsx. Keep the two alike.
const ink = '#0f172a';
const faint = '#64748b';
const day = (value) => new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { dateStyle: 'long' });

const statement = (letter) => {
  const seen = `${letter.patientName} was seen at this clinic on ${day(letter.visitDate)}`;
  if (letter.type === 'sick_leave') {
    const days = Math.round((new Date(letter.toDate) - new Date(letter.fromDate)) / 86400000) + 1;
    return `${seen} and is advised to rest for ${days} ${days === 1 ? 'day' : 'days'}, from ${day(letter.fromDate)} to ${day(letter.toDate)}.`;
  }
  if (letter.type === 'fitness') return `${seen} and is fit to return to work or study from ${day(letter.fromDate)}.`;
  return `${seen}. I would be grateful if you could see them.`;
};

/** A printable letter on white paper. */
const LetterPaper = ({ letter, onClose }) => (
  <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/70 p-4 sm:items-center">
    <div role="dialog" aria-modal="true" aria-label={letter.title} className="paper-receipt-sheet paper-receipt-print-area paper-letter w-full !max-w-xl overflow-hidden rounded-xl shadow-2xl" style={{ backgroundColor: '#ffffff', color: ink }}>
      <div className="h-2" style={{ backgroundColor: '#4338ca' }} />
      <div className="p-7">
        <div className="flex flex-wrap justify-between gap-3 border-b-2 pb-4" style={{ borderColor: '#e2e8f0' }}>
          <div>
            <p className="text-lg font-extrabold">{letter.doctorName}</p>
            <p className="text-sm" style={{ color: faint }}>{[letter.degree, letter.speciality].filter(Boolean).join(' · ')}</p>
            <p className="text-xs" style={{ color: faint }}>Prescripto Healthcare</p>
          </div>
          <p className="text-sm">{new Date(letter.createdAt).toLocaleDateString(undefined, { dateStyle: 'long' })}</p>
        </div>
        <h2 className="mt-6 text-xl font-bold">{letter.title}</h2>
        {letter.referTo && <p className="mt-3 text-sm">To: <strong>{letter.referTo}</strong></p>}
        <p className="mt-4 text-sm leading-relaxed">{statement(letter)}</p>
        {letter.body && <p className="mt-3 whitespace-pre-line break-words text-sm leading-relaxed">{letter.body}</p>}
        <div className="mt-12 w-52 border-t pt-2 text-sm" style={{ borderColor: ink }}>{letter.doctorName}</div>
        {letter.withdrawnAt && <p className="mt-4 rounded border-2 border-red-600 p-2 text-center text-sm font-bold text-red-700">WITHDRAWN: NO LONGER VALID</p>}
        <div className="mt-6 border-t pt-3 text-xs" style={{ borderColor: '#e2e8f0', color: faint }}>
          <p>Reference <span className="font-mono">{letter.ref}</span> · Code <span className="font-mono">{letter.verificationCode}</span></p>
          <p className="break-all">Check this letter at {letter.verifyUrl}</p>
        </div>
        <div className="no-print mt-5 flex justify-end gap-2">
          <button type="button" className="rounded-lg border px-4 py-2 text-sm font-medium" style={{ borderColor: '#cbd5e1', color: ink }} onClick={() => window.print()}>Print</button>
          <button type="button" autoFocus className="rounded-lg px-4 py-2 text-sm font-medium" style={{ backgroundColor: '#4338ca', color: '#ffffff' }} onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  </div>
);

export default LetterPaper;
