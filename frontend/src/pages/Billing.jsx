import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { AppContext } from '../Context/AppContext';
import PaymentDialog from '../components/PaymentDialog';
import PaymentSlip from '../components/PaymentSlip';
import { formatMoment, formatRs, METHOD_LABELS, PAYMENT_STATUS, summarizeBills } from '../utils/billing';

const Billing = () => {
  const { backendUrl, token } = useContext(AppContext);
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const [appointments, setAppointments] = useState(null);
  const [payments, setPayments] = useState([]);
  const [failed, setFailed] = useState('');
  const [payTarget, setPayTarget] = useState(null);
  const [slip, setSlip] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const handledReturn = useRef('');

  const load = useCallback(async () => {
    const headers = { Authorization: `Bearer ${token}` };
    try {
      const [visits, history] = await Promise.all([
        axios.get(`${backendUrl}/api/user/my-appointments`, { headers }),
        axios.get(`${backendUrl}/api/payments/mine`, { headers }),
      ]);
      setAppointments(visits.data.appointments);
      setPayments(history.data.payments);
      setFailed('');
    } catch (error) {
      setFailed(error.response?.data?.message || 'Your bills could not be loaded.');
    }
  }, [backendUrl, token]);

  // Back from Stripe: ask the server for the real result, then clean the address.
  const sessionId = params.get('session_id');
  const cancelled = params.get('checkout') === 'cancelled';
  useEffect(() => {
    if (!token) return;
    if (!sessionId) {
      if (cancelled && handledReturn.current !== 'cancelled') {
        handledReturn.current = 'cancelled';
        toast.info('Card payment was cancelled. You have not been charged.');
        setParams({}, { replace: true });
      }
      load();
      return;
    }
    if (handledReturn.current === sessionId) return;
    handledReturn.current = sessionId;
    setConfirming(true);
    axios
      .post(`${backendUrl}/api/payments/checkout/confirm`, { sessionId }, { headers: { Authorization: `Bearer ${token}` } })
      .then(({ data }) => (data.paid ? toast.success(data.message) : toast.info(data.message)))
      .catch((error) => toast.error(error.response?.data?.message || 'We could not confirm your payment yet. It will appear here soon.'))
      .finally(() => {
        setConfirming(false);
        setParams({}, { replace: true });
      });
  }, [backendUrl, cancelled, load, sessionId, setParams, token]);

  const reviewing = useMemo(
    () => new Set(payments.filter((row) => row.status === 'pending').map((row) => row.appointmentId)),
    [payments]
  );
  if (!token) return <Navigate to="/login" state={{ from: location }} replace />;

  const totals = summarizeBills(appointments || []);
  const open = (appointments || []).filter((visit) => visit.billing?.balance > 0);

  return (
    <section className="min-h-[55vh] py-8">
      <h1 className="text-2xl font-semibold text-gray-800">Billing</h1>
      <p className="mt-1 text-sm text-gray-500">Pay for your visits and find your receipts.</p>

      {failed && (
        <p className="mt-6 rounded-xl border bg-white p-5 text-sm text-red-600">
          {failed} <button type="button" onClick={load} className="font-medium underline">Try again</button>
        </p>
      )}
      {(confirming || (!appointments && !failed)) && (
        <p className="py-16 text-center text-gray-500" role="status">{confirming ? 'Confirming your payment…' : 'Loading your bills…'}</p>
      )}

      {appointments && !confirming && (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {[
              ['Left to pay', totals.owed],
              ['Paid so far', totals.paid],
              ['Refunds on the way', totals.refundDue],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border bg-white p-5">
                <p className="text-sm text-gray-500">{label}</p>
                <p className="mt-1 text-2xl font-semibold text-gray-900">{formatRs(value)}</p>
              </div>
            ))}
          </div>

          <h2 className="mt-8 text-lg font-semibold text-gray-800">To pay</h2>
          {open.length === 0 ? (
            <p className="mt-2 text-sm text-gray-500">You have nothing to pay.</p>
          ) : (
            <ul className="mt-3 divide-y rounded-xl border bg-white">
              {open.map((visit) => (
                <li key={visit._id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <div>
                    <p className="font-medium text-gray-900">{visit.docData?.name}</p>
                    <p className="text-sm text-gray-500">{visit.slotDate}, {visit.slotTime} · {visit.bookingRef}</p>
                    {visit.charges?.length > 0 && (
                      <p className="text-sm text-gray-500">Consultation {formatRs(visit.billing.consultation)}{visit.charges.map((charge) => `, ${charge.label} ${formatRs(charge.amount)}`).join('')}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="font-semibold text-gray-900">{formatRs(visit.billing.balance)}</span>
                    {reviewing.has(visit._id) ? (
                      <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">Being checked</span>
                    ) : (
                      <button type="button" onClick={() => setPayTarget(visit)} className="rounded-full bg-primary px-5 py-2 text-sm font-medium text-white">
                        Pay now
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}

          <h2 className="mt-8 text-lg font-semibold text-gray-800">Payment history</h2>
          {payments.length === 0 ? (
            <p className="mt-2 text-sm text-gray-500">
              Your payments will appear here. <Link to="/my-appointment" className="text-primary hover:underline">See my appointments</Link>
            </p>
          ) : (
            <ul className="mt-3 divide-y rounded-xl border bg-white">
              {payments.map((row) => {
                const status = PAYMENT_STATUS[row.status] || { label: row.status, tone: 'bg-gray-100 text-gray-600' };
                return (
                  <li key={row._id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                    <div className="min-w-0">
                      <p className="font-medium text-gray-900">
                        {row.kind === 'refund' ? 'Refund' : 'Payment'} · {METHOD_LABELS[row.method]}
                      </p>
                      <p className="text-sm text-gray-500">{row.doctorName} · {formatMoment(row.confirmedAt || row.createdAt)}</p>
                      {row.status === 'rejected' && row.rejectionReason && <p className="text-sm text-red-600">{row.rejectionReason}</p>}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${status.tone}`}>{status.label}</span>
                      <span className="font-semibold text-gray-900">{row.kind === 'refund' && '+ '}{formatRs(row.amount)}</span>
                      {row.receiptNo && (
                        <button type="button" onClick={() => setSlip(row)} className="text-sm font-medium text-primary hover:underline">Receipt</button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {payTarget && (
        <PaymentDialog
          appointment={payTarget}
          onClose={() => setPayTarget(null)}
          onSubmitted={() => {
            setPayTarget(null);
            load();
          }}
        />
      )}
      {slip && <PaymentSlip payment={slip} onClose={() => setSlip(null)} />}
    </section>
  );
};

export default Billing;
