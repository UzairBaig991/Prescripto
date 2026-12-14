import React from 'react';
import {
  buildPrescriptionWhatsAppUrl,
  formatPrescriptionSummaryText,
} from '../utils/whatsapp';
import { buildVerificationUrl, formatVerificationCode } from '../utils/verification';

const DigitalPrescriptionLetter = ({
  appointment,
  formatDate,
  onTrackMedicine,
  onCopy,
  onClose,
}) => {
  if (!appointment) return null;
  const rx = appointment.prescription || {};

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Official Digital Prescription"
    >
      <div className="w-full max-w-xl my-auto">
        <div className="paper-receipt-sheet paper-receipt-print-area rounded-xl overflow-hidden">
          <div className="h-2.5 w-full bg-slate-900" />
          <div className="h-1 w-full bg-indigo-600" />

          <div className="relative p-5 sm:p-7">
            {/* Rx Letterhead */}
            <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-slate-200 paper-border pb-4">
              <div className="flex items-start gap-3">
                <div
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg font-serif text-xl font-black"
                  style={{ backgroundColor: '#4338ca', color: '#ffffff' }}
                >
                  ℞
                </div>
                <div>
                  <h2 className="text-lg font-extrabold tracking-tight text-slate-900 paper-ink">
                    {appointment.docData?.name || 'Attending Physician'}
                  </h2>
                  <p className="text-xs font-semibold text-slate-600 paper-ink-secondary">
                    {appointment.docData?.degree ? `${appointment.docData.degree} · ` : ''}
                    {appointment.docData?.speciality || 'Medical Specialist'}
                  </p>
                  <p className="text-[11px] uppercase tracking-wider text-slate-500 paper-ink-muted">
                    Prescripto Healthcare · Official Digital Prescription
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="text-right text-xs">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 paper-ink-muted">
                    Visit Date
                  </p>
                  <p className="font-semibold text-slate-900 paper-ink">
                    {formatDate ? formatDate(appointment.slotDate) : appointment.slotDate}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close prescription"
                  className="no-print rounded-full border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Patient Strip */}
            <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-slate-200 paper-border-soft bg-slate-50 paper-bg-subtle px-4 py-2.5 text-xs">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 paper-ink-muted">
                  Patient Name
                </p>
                <p className="font-semibold text-slate-900 paper-ink">
                  {appointment.userData?.name || 'Patient'}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 paper-ink-muted">
                  Reference
                </p>
                <p className="font-mono font-semibold text-slate-900 paper-ink">
                  {appointment.bookingRef || String(appointment._id || '').slice(-8).toUpperCase()}
                </p>
              </div>
            </div>

            {/* Clinical Diagnosis & Medicines */}
            <div className="mt-4 space-y-4 text-sm">
              {rx.diagnosis && (
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 paper-ink-muted">
                    Clinical Diagnosis
                  </p>
                  <p className="mt-1 rounded-lg border border-slate-200 paper-border-soft bg-slate-50 paper-bg-subtle px-3.5 py-2 font-semibold text-slate-900 paper-ink">
                    {rx.diagnosis}
                  </p>
                </div>
              )}

              {rx.medicines?.length > 0 && (
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 paper-ink-muted">
                    Prescribed Medications (℞)
                  </p>
                  <ol className="mt-1.5 divide-y divide-slate-200 paper-border-soft rounded-lg border border-slate-200 paper-border-soft overflow-hidden">
                    {rx.medicines.map((med, idx) => (
                      <li
                        key={idx}
                        className="flex items-center justify-between gap-2 bg-white paper-bg-white px-3.5 py-2.5 text-xs sm:text-sm"
                      >
                        <span className="font-medium text-slate-900 paper-ink">
                          <span className="mr-2 font-bold text-indigo-700 paper-ink-indigo">
                            {idx + 1}.
                          </span>
                          {med}
                        </span>
                        {onTrackMedicine && (
                          <button
                            type="button"
                            onClick={() => onTrackMedicine(med)}
                            className="no-print shrink-0 rounded-full border border-indigo-200 bg-indigo-50 paper-bg-indigo px-2.5 py-0.5 text-[11px] font-semibold hover:opacity-90"
                          >
                            + Track
                          </button>
                        )}
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {rx.notes && (
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 paper-ink-muted">
                    Doctor Advice &amp; Instructions
                  </p>
                  <p className="mt-1 whitespace-pre-line text-xs sm:text-sm leading-relaxed text-slate-700 paper-ink-secondary">
                    {rx.notes}
                  </p>
                </div>
              )}

              {rx.followUpDate && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 paper-bg-emerald px-3.5 py-2 text-xs font-semibold">
                  Recommended Follow-Up:{' '}
                  {formatDate ? formatDate(rx.followUpDate) : rx.followUpDate}
                </div>
              )}
            </div>

            {/* Doctor Electronic Signature Footer */}
            <div className="mt-6 pt-4 paper-perforation flex items-end justify-between gap-4">
              <div className="max-w-xs space-y-1">
                <p className="text-[10px] text-slate-500 paper-ink-muted">
                  Electronically signed &amp; issued via Prescripto Healthcare. Present this digital Rx at any licensed pharmacy.
                </p>
                {appointment.verificationCode && (
                  <p className="text-[10px] text-slate-600 paper-ink-secondary">
                    Pharmacist check: verify at{' '}
                    <a href={buildVerificationUrl(appointment)} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
                      {window.location.host}/verify
                    </a>{' '}
                    · Code <span className="font-mono font-bold tracking-widest">{formatVerificationCode(appointment.verificationCode)}</span>
                  </p>
                )}
              </div>
              <div className="text-right">
                <p
                  className="text-base italic font-serif"
                  style={{ color: '#0f172a', fontFamily: 'Georgia, serif' }}
                >
                  {appointment.docData?.name || 'Doctor'}
                </p>
                <div className="ml-auto mt-0.5 h-px w-32 bg-slate-300" />
                <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 paper-ink-muted">
                  Authorized Physician
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Action Toolbar */}
        <div className="no-print mt-3 rounded-2xl bg-slate-900/90 backdrop-blur-md border border-slate-700/80 p-3 flex flex-wrap justify-end gap-2 shadow-xl">
          <a
            href={buildPrescriptionWhatsAppUrl(appointment)}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full bg-[#25D366] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#1ebe5d] transition"
          >
            Share Rx on WhatsApp
          </a>
          <button
            type="button"
            onClick={() => onCopy?.(formatPrescriptionSummaryText(appointment), 'Prescription')}
            className="rounded-full border border-slate-600 bg-slate-800 px-4 py-2 text-xs sm:text-sm font-medium text-slate-100 hover:bg-slate-700"
          >
            Copy Text
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-full border border-slate-600 bg-slate-800 px-4 py-2 text-xs sm:text-sm font-medium text-slate-100 hover:bg-slate-700"
          >
            Print / PDF
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-primary px-5 py-2 text-xs sm:text-sm font-semibold text-white"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default DigitalPrescriptionLetter;
