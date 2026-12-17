const STATUS = {
  ordered: { label: 'Go to the clinic lab', tone: 'bg-amber-50 text-amber-700' },
  collected: { label: 'Being tested', tone: 'bg-indigo-50 text-indigo-700' },
  ready: { label: 'Result ready', tone: 'bg-emerald-50 text-emerald-700' },
};
const day = (value) => new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** Tests the patient's doctors ordered, with results as they arrive. */
const LabTests = ({ orders, onOpen }) => (
  <section className="mt-8">
    <h2 className="text-lg font-semibold text-gray-800">Lab tests from the clinic</h2>
    <ul className="mt-3 divide-y rounded-xl border bg-white text-sm text-gray-700">
      {orders.map((order) => (
        <li key={order._id} className="px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="break-words text-base font-medium text-gray-900">{order.testName}</p>
              <p className="text-gray-500">{order.patientName} · {order.doctorName} · {day(order.readyAt || order.createdAt)}</p>
            </div>
            <div className="flex items-center gap-4">
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS[order.status].tone}`}>{STATUS[order.status].label}</span>
              {order.recordId && <button type="button" onClick={() => onOpen(order.recordId)} className="font-medium text-primary hover:underline">Open report</button>}
            </div>
          </div>
          {order.resultText && <p className="mt-2 whitespace-pre-line rounded-lg bg-gray-50 px-3 py-2 text-gray-800">{order.resultText}</p>}
          {order.status === 'ready' && order.abnormal && (
            <p className="mt-2 text-amber-700">This is outside the usual range. That can have many causes, so talk to {order.doctorName} about it.</p>
          )}
        </li>
      ))}
    </ul>
  </section>
);

export default LabTests;
