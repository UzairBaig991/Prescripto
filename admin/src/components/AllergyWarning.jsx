/** Shown when a medicine may clash with an allergy. Going ahead takes a deliberate tick. */
const AllergyWarning = ({ clashes, confirmed, onConfirm }) => (
  <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-3 text-sm text-red-800">
    <p className="font-semibold">Possible allergy</p>
    <ul className="ml-5 mt-1 list-disc">
      {clashes.map((clash) => <li key={clash.medicine}>{clash.medicine}: allergy to {clash.allergy} on file</li>)}
    </ul>
    <label className="mt-3 flex items-start gap-2 font-medium">
      <input type="checkbox" className="mt-0.5 h-4 w-4" checked={confirmed} onChange={(event) => onConfirm(event.target.checked)} />
      I checked this and it is right for the patient
    </label>
  </div>
);

export default AllergyWarning;
