import { useCallback, useContext, useEffect, useState } from 'react';
import axios from 'axios';
import { useParams, useSearchParams } from 'react-router-dom';
import { AppContext } from '../Context/AppContext';

const STATUS_STYLES = {
  completed: 'bg-green-50 text-green-700',
  scheduled: 'bg-blue-50 text-blue-700',
  cancelled: 'bg-red-50 text-red-700',
  valid: 'bg-green-50 text-green-700',
  withdrawn: 'bg-red-50 text-red-700',
};

const Row = ({ label, children }) => (
  <div className="flex justify-between gap-4 border-b border-gray-100 py-2.5 text-sm last:border-0">
    <dt className="text-gray-500">{label}</dt>
    <dd className="text-right font-medium text-gray-800">{children}</dd>
  </div>
);

/**
 * Public page for pharmacists, employers or insurers to confirm that a
 * Prescripto receipt or prescription is genuine. Only non-sensitive details
 * (initials, doctor, date, status) are ever shown.
 */
const VerifyDocument = () => {
  const { backendUrl } = useContext(AppContext);
  const params = useParams();
  const [searchParams] = useSearchParams();
  const [bookingRef, setBookingRef] = useState(params.bookingRef || '');
  const [code, setCode] = useState(searchParams.get('code') || '');
  const [state, setState] = useState({ status: 'idle', document: null, message: '' });

  const verify = useCallback(
    async (ref, verificationCode) => {
      const cleanRef = String(ref || '').trim().toUpperCase();
      const cleanCode = String(verificationCode || '').trim().toUpperCase();
      if (!cleanRef || !cleanCode) {
        setState({ status: 'error', document: null, message: 'Enter both the Booking Ref and the verification code.' });
        return;
      }
      setState({ status: 'loading', document: null, message: '' });
      try {
        const { data } = await axios.get(`${backendUrl}/api/verify/${encodeURIComponent(cleanRef)}`, {
          params: { code: cleanCode },
        });
        if (data.verified) {
          setState({ status: 'verified', document: data.document, message: '' });
        } else {
          setState({ status: 'error', document: null, message: data.message });
        }
      } catch (error) {
        setState({
          status: 'error',
          document: null,
          message: error.response?.data?.message || 'Verification service is unavailable. Please try again.',
        });
      }
    },
    [backendUrl]
  );

  // Auto-verify when opened from a link printed on a receipt or prescription.
  useEffect(() => {
    if (params.bookingRef && searchParams.get('code')) {
      verify(params.bookingRef, searchParams.get('code'));
    }
  }, [params.bookingRef, searchParams, verify]);

  const handleSubmit = (event) => {
    event.preventDefault();
    const ref = bookingRef.trim().toUpperCase();
    // Keep the address bar shareable without re-running the auto-verify effect.
    if (ref && code.trim()) {
      window.history.replaceState(
        null,
        '',
        `/verify/${encodeURIComponent(ref)}?code=${encodeURIComponent(code.trim().toUpperCase())}`
      );
    }
    verify(ref, code);
  };

  const doc = state.document;

  return (
    <section className="mx-auto max-w-xl py-12">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">Document verification</p>
      <h1 className="mt-2 text-3xl font-semibold text-gray-900">Is this Prescripto document genuine?</h1>
      <p className="mt-2 text-sm text-gray-500">
        Pharmacists, employers and insurers can check a receipt, prescription or letter here. Enter the reference and the
        8-character verification code printed at the bottom of the document.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 grid gap-3 rounded-2xl border border-gray-200 bg-white p-5 sm:grid-cols-[1fr_auto_auto]">
        <label className="sr-only" htmlFor="verify-ref">Reference</label>
        <input
          id="verify-ref"
          value={bookingRef}
          onChange={(e) => setBookingRef(e.target.value)}
          placeholder="PRS-20261215-A1B2"
          autoComplete="off"
          className="rounded-lg border border-gray-300 px-3 py-2 font-mono text-sm uppercase focus:border-primary focus:outline-none"
        />
        <label className="sr-only" htmlFor="verify-code">Verification code</label>
        <input
          id="verify-code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Code"
          maxLength={9}
          autoComplete="off"
          className="w-full rounded-lg border border-gray-300 px-3 py-2 font-mono text-sm uppercase tracking-widest focus:border-primary focus:outline-none sm:w-32"
        />
        <button
          type="submit"
          disabled={state.status === 'loading'}
          className="rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
        >
          {state.status === 'loading' ? 'Checking…' : 'Verify'}
        </button>
      </form>

      <div aria-live="polite">
        {state.status === 'verified' && doc?.kind === 'letter' && (
          <div className={`mt-6 overflow-hidden rounded-2xl border bg-white shadow-sm ${doc.status === 'valid' ? 'border-emerald-300' : 'border-red-300'}`}>
            <p className={`px-5 py-4 font-semibold ${doc.status === 'valid' ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`}>
              {doc.status === 'valid' ? '✓ Genuine letter from a Prescripto doctor' : '✗ The doctor withdrew this letter. It is no longer valid.'}
            </p>
            <dl className="px-5 py-3">
              <Row label="Letter">{doc.title}</Row>
              <Row label="Reference"><span className="font-mono">{doc.bookingRef}</span></Row>
              <Row label="Status"><span className={`rounded-full px-2.5 py-0.5 text-xs capitalize ${STATUS_STYLES[doc.status]}`}>{doc.status}</span></Row>
              <Row label="Patient">{doc.patientInitials}</Row>
              <Row label="Doctor">{doc.doctorName}{doc.speciality && <span className="block text-xs font-normal text-gray-500">{doc.speciality}</span>}</Row>
              <Row label="Written on">{new Date(doc.issuedAt).toLocaleDateString()}</Row>
              {doc.fromDate && <Row label={doc.toDate ? 'Leave' : 'Fit from'}>{doc.fromDate}{doc.toDate && ` to ${doc.toDate}`}</Row>}
            </dl>
            <p className="border-t border-gray-100 bg-gray-50 px-5 py-3 text-xs text-gray-500">
              For privacy, only initials are shown. Compare the dates with the paper letter.
            </p>
          </div>
        )}
        {state.status === 'verified' && doc && doc.kind !== 'letter' && (
          <div className="mt-6 overflow-hidden rounded-2xl border border-emerald-300 bg-white shadow-sm">
            <div className="flex items-center gap-3 bg-emerald-50 px-5 py-4">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-600 text-lg text-white">✓</span>
              <div>
                <p className="font-semibold text-emerald-800">Authentic Prescripto document</p>
                <p className="text-xs text-emerald-700">Issued by Prescripto Healthcare and matches our records.</p>
              </div>
            </div>
            <dl className="px-5 py-3">
              <Row label="Booking Ref"><span className="font-mono">{doc.bookingRef}</span></Row>
              <Row label="Status">
                <span className={`rounded-full px-2.5 py-0.5 text-xs capitalize ${STATUS_STYLES[doc.status] || ''}`}>
                  {doc.status}
                </span>
              </Row>
              <Row label="Patient">{doc.patientInitials}</Row>
              <Row label="Doctor">
                {doc.doctorName}
                {doc.speciality ? <span className="block text-xs font-normal text-gray-500">{doc.speciality}</span> : null}
              </Row>
              <Row label="Appointment">
                {doc.slotDate} at {doc.slotTime} · {doc.consultationType === 'video' ? 'Video' : 'In-clinic'}
              </Row>
              <Row label="Payment">{doc.paid ? 'Paid' : 'Pay at clinic'}</Row>
              <Row label="Prescription">
                {doc.prescriptionIssued
                  ? `Issued ${doc.prescriptionIssuedAt ? new Date(doc.prescriptionIssuedAt).toLocaleDateString() : ''}`
                  : 'Not issued'}
              </Row>
            </dl>
            <p className="border-t border-gray-100 bg-gray-50 px-5 py-3 text-[11px] text-gray-500">
              For privacy, only initials are shown. Medicines and diagnosis are never disclosed on this page. Compare
              them against the paper document.
            </p>
          </div>
        )}

        {state.status === 'error' && (
          <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
            <p className="font-semibold">✗ Not verified</p>
            <p className="mt-1">{state.message}</p>
          </div>
        )}
      </div>
    </section>
  );
};

export default VerifyDocument;
