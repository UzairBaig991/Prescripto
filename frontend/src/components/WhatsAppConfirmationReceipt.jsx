import React, { useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import { buildGoogleCalendarUrl } from '../utils/calendar';
import {
  buildAppointmentWhatsAppUrl,
  formatAppointmentSummaryText,
  normalizeWhatsAppPhone,
} from '../utils/whatsapp';
import { buildVerificationUrl, formatVerificationCode } from '../utils/verification';

const formatPaymentLabel = (appointment) => {
  if (appointment?.payment) return 'PAID';
  const method = appointment?.preVisitIntake?.preferredPaymentMethod;
  if (method === 'pay_online') return 'Online payment (not paid yet)';
  if (method === 'upfront_express') return 'Express check-in (pay on arrival)';
  if (method === 'insurance') {
    const provider = appointment?.preVisitIntake?.insuranceProvider;
    return provider ? `Insurance (${provider})` : 'Health Insurance';
  }
  return 'Pay at Clinic Reception';
};

const drawPaperReceiptToCanvas = (appointment, bookingRef, currencySymbol) => {
  const canvas = document.createElement('canvas');
  const width = 920;
  const height = 1180;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Crisp white paper background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Outer stationery frame
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, width - 48, height - 48);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.strokeRect(32, 32, width - 64, height - 64);

  // Top formal accent bars
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(32, 32, width - 64, 10);
  ctx.fillStyle = '#059669';
  ctx.fillRect(32, 42, width - 64, 5);

  // Subtle watermark
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate(-0.35);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.035)';
  ctx.font = 'bold 74px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PRESCRIPTO VERIFIED', 0, 0);
  ctx.restore();

  // Letterhead crest & title
  ctx.fillStyle = '#059669';
  ctx.fillRect(62, 74, 48, 48);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(82, 84, 8, 28);
  ctx.fillRect(72, 94, 28, 8);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('PRESCRIPTO HEALTHCARE', 126, 98);
  ctx.fillStyle = '#475569';
  ctx.font = '600 13px sans-serif';
  ctx.fillText('OFFICIAL APPOINTMENT CONFIRMATION LETTER & RECEIPT', 126, 120);

  // Confirmed stamp on top-right
  ctx.save();
  ctx.translate(770, 98);
  ctx.rotate(-0.07);
  ctx.fillStyle = '#ecfdf5';
  ctx.fillRect(-84, -24, 168, 48);
  ctx.strokeStyle = '#059669';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(-84, -24, 168, 48);
  ctx.fillStyle = '#047857';
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('✓ CONFIRMED', 0, 6);
  ctx.restore();
  ctx.textAlign = 'left';

  // Header divider
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(62, 148);
  ctx.lineTo(width - 62, 148);
  ctx.stroke();

  // Receipt Meta strip
  const issuedDate = new Date().toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(62, 164, width - 124, 58);
  ctx.strokeStyle = '#e2e8f0';
  ctx.strokeRect(62, 164, width - 124, 58);

  ctx.fillStyle = '#64748b';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText('RECEIPT / BOOKING REF', 80, 185);
  ctx.fillText('DATE ISSUED', 410, 185);
  ctx.fillText('CONSULTATION MODE', 640, 185);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 17px monospace';
  ctx.fillText(bookingRef || 'PRS-CONFIRMED', 80, 209);
  ctx.font = '600 15px sans-serif';
  ctx.fillText(issuedDate, 410, 209);
  ctx.fillStyle = appointment?.consultationType === 'video' ? '#6d28d9' : '#047857';
  ctx.fillText(
    appointment?.consultationType === 'video' ? 'Video Consultation' : 'In-Clinic Visit',
    640,
    209
  );

  // Formal greeting
  const patientName = appointment?.userData?.name || 'Valued Patient';
  ctx.fillStyle = '#334155';
  ctx.font = '15px sans-serif';
  ctx.fillText(`Dear ${patientName},`, 62, 260);
  ctx.fillText(
    'This official receipt confirms your scheduled medical consultation with Prescripto Healthcare.',
    62,
    284
  );

  const clinicAddress = [appointment?.docData?.address?.line1, appointment?.docData?.address?.line2]
    .filter(Boolean)
    .join(', ');

  const rows = [
    ['Patient Name', patientName],
    ['Email Address', appointment?.userData?.email || 'Not provided'],
    ['Phone / WhatsApp', appointment?.userData?.phone || 'Not provided'],
    [
      'Attending Doctor',
      `${appointment?.docData?.name || 'Doctor'}${appointment?.docData?.degree ? ` (${appointment.docData.degree})` : ''} — ${appointment?.docData?.speciality || ''}`,
    ],
    ['Appointment Date', appointment?.slotDate || 'TBD'],
    ['Appointment Time', appointment?.slotTime || 'TBD'],
    ...(appointment?.dualPhaseTiming
      ? [
          [
            'Dual-Phase Timing',
            `${appointment.dualPhaseTiming.intakeStart}–${appointment.dualPhaseTiming.doctorStart} Intake · ${appointment.dualPhaseTiming.doctorStart}–${appointment.dualPhaseTiming.visitEnd} Doctor`,
          ],
        ]
      : []),
    ...(clinicAddress ? [['Clinic Location', clinicAddress]] : []),
    ...(appointment?.consultationType === 'video' && appointment?.meetingLink
      ? [['Video Room Link', appointment.meetingLink]]
      : []),
    ['Reason / Notes', appointment?.reason || 'General consultation'],
  ];

  // Details table
  let y = 312;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(62, y, width - 124, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('PATIENT & CONSULTATION PARTICULARS', 78, y + 21);
  y += 34;

  rows.forEach(([label, value], idx) => {
    ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
    ctx.fillRect(62, y, width - 124, 44);
    ctx.strokeStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(62, y + 44);
    ctx.lineTo(width - 62, y + 44);
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.font = '600 13px sans-serif';
    ctx.fillText(label, 78, y + 27);

    ctx.fillStyle = '#0f172a';
    ctx.font = label.includes('Date') || label.includes('Time') ? 'bold 14px sans-serif' : '500 14px sans-serif';
    const text = String(value || '—');
    ctx.fillText(text.length > 62 ? `${text.slice(0, 61)}…` : text, 280, y + 27);
    y += 44;
  });

  // Fee Receipt Box
  y += 20;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(62, y, width - 124, 110);
  ctx.strokeStyle = '#cbd5e1';
  ctx.strokeRect(62, y, width - 124, 110);

  ctx.fillStyle = '#64748b';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText('FEE & PAYMENT SUMMARY', 78, y + 24);
  ctx.fillStyle = '#334155';
  ctx.font = '14px sans-serif';
  ctx.fillText('Standard Medical Consultation Fee', 78, y + 52);
  ctx.fillText(`Payment Mode: ${formatPaymentLabel(appointment)}`, 78, y + 80);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(`${currencySymbol} ${appointment?.billing?.net ?? appointment?.amount ?? 0}`, width - 78, y + 60);
  ctx.fillStyle = '#047857';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText(appointment?.payment ? 'STATUS: PAID' : 'STATUS: CONFIRMED', width - 78, y + 84);
  ctx.textAlign = 'left';

  // Footer perforation + verification line
  const footerY = height - 120;
  ctx.setLineDash([6, 5]);
  ctx.strokeStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.moveTo(62, footerY);
  ctx.lineTo(width - 62, footerY);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('Authorized Electronic Confirmation — Prescripto Healthcare', 62, footerY + 32);
  ctx.fillStyle = '#64748b';
  ctx.font = '12px sans-serif';
  ctx.fillText(
    'Please arrive 10 minutes before your scheduled slot and show this confirmation receipt at reception.',
    62,
    footerY + 54
  );
  if (appointment?.verificationCode) {
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(
      `Verify at ${window.location.host}/verify  ·  Ref ${bookingRef}  ·  Code ${formatVerificationCode(appointment.verificationCode)}`,
      62,
      footerY + 78
    );
  }

  return canvas.toDataURL('image/png');
};

const WhatsAppConfirmationReceipt = ({
  appointment,
  bookingRef: propBookingRef,
  currencySymbol = 'Rs.',
  emailSent = false,
  emailRecipient = '',
  whatsappAutoSent = false,
  whatsappPhone: propWhatsappPhone = '',
  whatsappUrl: propWhatsappUrl = '',
  primaryActionLabel = 'Done',
  onPrimaryAction,
  onClose,
}) => {
  const [downloadingPng, setDownloadingPng] = useState(false);

  const bookingRef =
    propBookingRef ||
    appointment?.bookingRef ||
    `PRS-${String(appointment?._id || 'CONFIRMED').slice(-6).toUpperCase()}`;

  const normalizedWaPhone =
    propWhatsappPhone || normalizeWhatsAppPhone(appointment?.userData?.phone || '');

  const whatsappUrl =
    propWhatsappUrl || buildAppointmentWhatsAppUrl(appointment, currencySymbol, normalizedWaPhone);

  const issuedDate = useMemo(
    () =>
      new Date(appointment?.date || Date.now()).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }),
    [appointment?.date]
  );

  const clinicAddress = [appointment?.docData?.address?.line1, appointment?.docData?.address?.line2]
    .filter(Boolean)
    .join(', ');

  // Deterministic decorative barcode bars from bookingRef
  const barcodeBars = useMemo(() => {
    const seed = String(bookingRef || 'PRESCRIPTO-001');
    const bars = [];
    for (let i = 0; i < 42; i++) {
      const code = seed.charCodeAt(i % seed.length) + i * 17;
      bars.push({
        w: (code % 3) + 1,
        gap: (code % 2) + 1,
      });
    }
    return bars;
  }, [bookingRef]);

  if (!appointment) return null;

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(
        formatAppointmentSummaryText({ ...appointment, bookingRef }, currencySymbol)
      );
      toast.success('WhatsApp receipt letter copied to clipboard.');
    } catch {
      toast.error('Unable to copy receipt text.');
    }
  };

  const handleDownloadPng = () => {
    setDownloadingPng(true);
    try {
      const dataUrl = drawPaperReceiptToCanvas(appointment, bookingRef, currencySymbol);
      const link = document.createElement('a');
      link.download = `Prescripto-Receipt-${bookingRef}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success('White-paper confirmation receipt downloaded as PNG!');
    } catch {
      toast.error('Unable to generate receipt image.');
    } finally {
      setDownloadingPng(false);
    }
  };

  const isVideo = appointment.consultationType === 'video';
  const paymentLabel = formatPaymentLabel(appointment);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Official Appointment Confirmation Letter and Receipt"
    >
      <div className="w-full max-w-2xl my-auto">
        {/* WHITE PAPER STATIONERY SHEET */}
        <div className="paper-receipt-sheet paper-receipt-print-area rounded-xl overflow-hidden">
          {/* Top formal clinic double-stripe */}
          <div className="h-2.5 w-full bg-slate-900" />
          <div className="h-1 w-full bg-emerald-600" />

          {/* Diagonal faint watermark */}
          <div
            aria-hidden="true"
            className="pointer-events-none select-none absolute inset-0 flex items-center justify-center overflow-hidden"
          >
            <span
              className="text-4xl sm:text-5xl font-black tracking-[0.28em] uppercase -rotate-12"
              style={{ color: 'rgba(15, 23, 42, 0.035)' }}
            >
              PRESCRIPTO VERIFIED
            </span>
          </div>

          <div className="relative p-5 sm:p-8">
            {/* Official Letterhead Row */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-200 paper-border pb-4">
              <div className="flex items-start gap-3">
                {/* Medical Crest */}
                <div
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg shadow-sm"
                  style={{ backgroundColor: '#059669', color: '#ffffff' }}
                >
                  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden="true">
                    <path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6V4z" />
                  </svg>
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 paper-ink leading-tight">
                    PRESCRIPTO HEALTHCARE
                  </h2>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500 paper-ink-muted">
                    Official Appointment Confirmation Letter &amp; Receipt
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 paper-ink-muted">
                    Electronic Medical Scheduling Desk · Verified Patient Slip
                  </p>
                </div>
              </div>

              {/* Green Ink Rubber Stamp Seal */}
              <div className="flex items-center gap-3">
                <div className="paper-stamp rounded-md px-3 py-1.5 text-center select-none">
                  <p className="text-xs font-extrabold tracking-widest uppercase leading-none">
                    ✓ CONFIRMED
                  </p>
                  <p className="mt-0.5 text-[9px] font-bold tracking-[0.18em] uppercase opacity-80">
                    OFFICIAL SLIP
                  </p>
                </div>
                {onClose && (
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close receipt"
                    className="no-print rounded-full border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            {/* Receipt Metadata Strip */}
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-lg border border-slate-200 paper-border-soft bg-slate-50 paper-bg-subtle px-4 py-3 text-xs">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 paper-ink-muted">
                  Receipt / Booking Ref
                </p>
                <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 paper-ink">
                  {bookingRef}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 paper-ink-muted">
                  Date Issued
                </p>
                <p className="mt-0.5 text-sm font-semibold text-slate-800 paper-ink-secondary">
                  {issuedDate}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 paper-ink-muted">
                  Consultation Mode
                </p>
                <p
                  className="mt-0.5 text-sm font-bold"
                  style={{ color: isVideo ? '#6d28d9' : '#047857' }}
                >
                  {isVideo ? 'Video Teleconsultation' : 'In-Clinic Visit'}
                </p>
              </div>
            </div>

            {/* Live Notification Delivery Pills */}
            {(emailSent || emailRecipient || whatsappAutoSent || normalizedWaPhone) && (
              <div className="no-print mt-3 flex flex-wrap gap-2 text-[11px]">
                {emailSent ? (
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 paper-bg-emerald px-3 py-1 font-semibold">
                    ✓ Emailed to {emailRecipient}
                  </span>
                ) : emailRecipient ? (
                  <span className="rounded-full border border-slate-200 bg-slate-100 paper-bg-tint px-3 py-1 font-medium text-slate-600 paper-ink-secondary">
                    Email on file: {emailRecipient}
                  </span>
                ) : null}
                {whatsappAutoSent ? (
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 paper-bg-emerald px-3 py-1 font-semibold">
                    ✓ Delivered via WhatsApp API
                  </span>
                ) : normalizedWaPhone ? (
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 paper-bg-emerald px-3 py-1 font-semibold">
                    ✓ WhatsApp Ready (+{normalizedWaPhone})
                  </span>
                ) : null}
              </div>
            )}

            {/* Formal Salutation */}
            <div className="mt-4 text-xs sm:text-sm leading-relaxed text-slate-700 paper-ink-secondary">
              <p>
                Dear <strong className="text-slate-900 paper-ink">{appointment.userData?.name || 'Patient'}</strong>,
              </p>
              <p className="mt-1">
                We are pleased to confirm your medical appointment with{' '}
                <strong className="text-slate-900 paper-ink">{appointment.docData?.name}</strong>. Please
                review your official receipt particulars below and keep this confirmation letter handy.
              </p>
            </div>

            {/* Formal Receipt Details Table */}
            <div className="mt-4 overflow-hidden rounded-lg border border-slate-200 paper-border-soft text-xs sm:text-sm">
              <div
                className="flex items-center justify-between px-4 py-2 text-[11px] font-bold uppercase tracking-wider"
                style={{ backgroundColor: '#0f172a', color: '#ffffff' }}
              >
                <span>Patient &amp; Consultation Particulars</span>
                <span>Verified Record</span>
              </div>

              <dl className="divide-y divide-slate-200 paper-border-soft">
                <div className="grid grid-cols-3 bg-white paper-bg-white px-4 py-2.5">
                  <dt className="font-semibold text-slate-500 paper-ink-muted">Patient Name</dt>
                  <dd className="col-span-2 font-semibold text-slate-900 paper-ink">
                    {appointment.userData?.name || 'Patient'}
                  </dd>
                </div>

                <div className="grid grid-cols-3 bg-slate-50 paper-bg-subtle px-4 py-2.5">
                  <dt className="font-semibold text-slate-500 paper-ink-muted">Email Address</dt>
                  <dd className="col-span-2 text-slate-800 paper-ink-secondary break-all">
                    {appointment.userData?.email || 'Not provided'}
                  </dd>
                </div>

                <div className="grid grid-cols-3 bg-white paper-bg-white px-4 py-2.5">
                  <dt className="font-semibold text-slate-500 paper-ink-muted">WhatsApp / Phone</dt>
                  <dd className="col-span-2 font-medium text-slate-800 paper-ink-secondary">
                    {appointment.userData?.phone || 'Not provided'}
                  </dd>
                </div>

                <div className="grid grid-cols-3 bg-slate-50 paper-bg-subtle px-4 py-2.5">
                  <dt className="font-semibold text-slate-500 paper-ink-muted">Attending Doctor</dt>
                  <dd className="col-span-2 font-semibold text-slate-900 paper-ink">
                    {appointment.docData?.name}
                    {appointment.docData?.degree ? ` (${appointment.docData.degree})` : ''}{' '}
                    <span className="font-normal text-slate-600 paper-ink-secondary">
                      — {appointment.docData?.speciality}
                    </span>
                  </dd>
                </div>

                <div className="grid grid-cols-3 bg-white paper-bg-white px-4 py-2.5">
                  <dt className="font-semibold text-slate-500 paper-ink-muted">Date &amp; Time</dt>
                  <dd className="col-span-2 font-bold text-indigo-700 paper-ink-indigo">
                    {appointment.slotDate} at {appointment.slotTime}
                  </dd>
                </div>

                {appointment.dualPhaseTiming && (
                  <div className="grid grid-cols-3 bg-slate-50 paper-bg-subtle px-4 py-2.5">
                    <dt className="font-semibold text-slate-500 paper-ink-muted">Visit Schedule</dt>
                    <dd className="col-span-2 text-slate-800 paper-ink-secondary">
                      Intake: <strong>{appointment.dualPhaseTiming.intakeStart}–{appointment.dualPhaseTiming.doctorStart}</strong>{' '}
                      ({appointment.dualPhaseTiming.intakeMinutes}m) · Doctor:{' '}
                      <strong>{appointment.dualPhaseTiming.doctorStart}–{appointment.dualPhaseTiming.visitEnd}</strong>{' '}
                      ({appointment.dualPhaseTiming.doctorMinutes}m)
                    </dd>
                  </div>
                )}

                {clinicAddress && (
                  <div className="grid grid-cols-3 bg-slate-50 paper-bg-subtle px-4 py-2.5">
                    <dt className="font-semibold text-slate-500 paper-ink-muted">Clinic Address</dt>
                    <dd className="col-span-2 text-slate-800 paper-ink-secondary">{clinicAddress}</dd>
                  </div>
                )}

                {isVideo && appointment.meetingLink && (
                  <div className="grid grid-cols-3 bg-white paper-bg-white px-4 py-2.5">
                    <dt className="font-semibold text-slate-500 paper-ink-muted">Video Room</dt>
                    <dd className="col-span-2 break-all text-indigo-700 paper-ink-indigo underline">
                      {appointment.meetingLink}
                    </dd>
                  </div>
                )}

                {appointment.triage?.level && appointment.triage.level !== 'Routine' && (
                  <div className="grid grid-cols-3 bg-slate-50 paper-bg-subtle px-4 py-2.5">
                    <dt className="font-semibold text-slate-500 paper-ink-muted">Triage Priority</dt>
                    <dd className="col-span-2 font-bold" style={{ color: '#b45309' }}>
                      {appointment.triage.level} (Score {appointment.triage.score}/100)
                    </dd>
                  </div>
                )}

                <div className="grid grid-cols-3 bg-white paper-bg-white px-4 py-2.5">
                  <dt className="font-semibold text-slate-500 paper-ink-muted">Reason / Notes</dt>
                  <dd className="col-span-2 text-slate-800 paper-ink-secondary">
                    {appointment.reason || 'General consultation'}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Itemized Fee & Payment Receipt Box */}
            <div className="mt-4 rounded-lg border border-slate-200 paper-border bg-slate-50 paper-bg-subtle p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 paper-ink-muted">
                    Fee &amp; Payment Receipt
                  </p>
                  <p className="mt-0.5 text-xs sm:text-sm font-medium text-slate-800 paper-ink-secondary">
                    Medical Consultation Charge · <span className="font-semibold">{paymentLabel}</span>
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xl sm:text-2xl font-extrabold text-slate-900 paper-ink leading-none">
                    {currencySymbol} {appointment.billing?.net ?? appointment.amount ?? 0}
                  </p>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700 paper-ink-emerald">
                    {appointment.payment ? '✓ Payment Settled' : '✓ Slot Confirmed'}
                  </p>
                </div>
              </div>
            </div>

            {/* Perforated Receipt Footer with Barcode & Authorized Signature */}
            <div className="mt-5 pt-4 paper-perforation flex flex-wrap items-end justify-between gap-4">
              {/* Mini Verification Barcode */}
              <div>
                <div className="flex items-end gap-[1.5px] h-7" aria-hidden="true">
                  {barcodeBars.map((bar, idx) => (
                    <span
                      key={idx}
                      style={{
                        width: `${bar.w}px`,
                        height: idx % 5 === 0 ? '28px' : '22px',
                        backgroundColor: '#0f172a',
                        marginRight: `${bar.gap}px`,
                      }}
                    />
                  ))}
                </div>
                <p className="mt-1 font-mono text-[10px] tracking-widest text-slate-500 paper-ink-muted">
                  {bookingRef}
                </p>
                {appointment?.verificationCode && (
                  <p className="mt-0.5 text-[10px] text-slate-500 paper-ink-muted">
                    Verify code{' '}
                    <a
                      href={buildVerificationUrl({ ...appointment, bookingRef })}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono font-bold tracking-widest text-slate-700 underline"
                    >
                      {formatVerificationCode(appointment.verificationCode)}
                    </a>
                  </p>
                )}
              </div>

              {/* Electronic Signature Block */}
              <div className="text-right">
                <p
                  className="text-base italic font-serif tracking-wide"
                  style={{ color: '#0f172a', fontFamily: 'Georgia, serif' }}
                >
                  Prescripto Desk
                </p>
                <div className="ml-auto mt-0.5 h-px w-36 bg-slate-300" />
                <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 paper-ink-muted">
                  Authorized Electronic Verification
                </p>
                <p className="text-[10px] text-slate-500 paper-ink-muted">
                  Please arrive 10 mins prior to your slot
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Action Toolbar Below the White Paper Sheet (Hidden on Print) */}
        <div className="no-print mt-3 rounded-2xl bg-slate-900/90 backdrop-blur-md border border-slate-700/80 p-3.5 shadow-xl space-y-2.5">
          {isVideo && appointment.meetingLink && (
            <a
              href={appointment.meetingLink}
              target="_blank"
              rel="noopener noreferrer"
              className="block w-full rounded-full bg-purple-600 py-2.5 text-center text-sm font-semibold text-white hover:bg-purple-700 transition"
            >
              Join Video Consultation Room
            </a>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 rounded-full bg-[#25D366] py-2.5 px-4 text-center text-sm font-semibold text-white shadow-sm hover:bg-[#1ebe5d] transition"
            >
              <span>
                {normalizedWaPhone
                  ? `Send on WhatsApp (+${normalizedWaPhone})`
                  : 'Send Confirmation on WhatsApp'}
              </span>
            </a>

            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={downloadingPng}
              className="rounded-full bg-white py-2.5 px-4 text-sm font-semibold text-slate-900 hover:bg-slate-100 transition disabled:opacity-60"
            >
              {downloadingPng ? 'Generating PNG…' : 'Download Paper Receipt (PNG)'}
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-full border border-slate-600 bg-slate-800/80 py-2 px-2 text-xs font-medium text-slate-100 hover:bg-slate-700 transition"
            >
              Print / PDF
            </button>
            <button
              type="button"
              onClick={handleCopyText}
              className="rounded-full border border-slate-600 bg-slate-800/80 py-2 px-2 text-xs font-medium text-slate-100 hover:bg-slate-700 transition"
            >
              Copy WA Text
            </button>
            <a
              href={buildGoogleCalendarUrl(appointment)}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full border border-slate-600 bg-slate-800/80 py-2 px-2 text-center text-xs font-medium text-slate-100 hover:bg-slate-700 transition"
            >
              Add Calendar
            </a>
          </div>

          {onPrimaryAction && (
            <button
              type="button"
              onClick={onPrimaryAction}
              className="w-full rounded-full bg-primary py-2.5 text-sm font-semibold text-white hover:opacity-95 transition"
            >
              {primaryActionLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default WhatsAppConfirmationReceipt;
