import { useContext, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { AdminContext } from '../../context/AdminContext';

const PatientsList = () => {
  const { backendUrl, aToken } = useContext(AdminContext);
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    let active = true;
    axios
      .get(`${backendUrl}/api/admin/patients`, { headers: { atoken: aToken } })
      .then(({ data }) => {
        if (!active) return;
        if (data.success) {
          setPatients(data.patients || []);
        } else {
          toast.error(data.message || 'Unable to load patients.');
        }
      })
      .catch((error) => {
        if (active) toast.error(error.response?.data?.message || 'Unable to load patients.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [aToken, backendUrl]);

  const visiblePatients = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter((p) =>
      [p.name, p.email, p.phone, p.bloodGroup, p.allergies].some((val) =>
        val?.toLowerCase().includes(q)
      )
    );
  }, [patients, search]);

  return (
    <main className="m-5 w-full max-w-6xl">
      <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-gray-800">Patients Directory</h1>
          <p className="mt-1 text-sm text-gray-500">
            Registered patients, medical alerts, and visit history counts.
          </p>
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, email, blood group…"
          className="w-full sm:w-72 rounded-lg border bg-white px-3 py-2 text-sm"
        />
      </header>

      <section className="rounded-xl border bg-white shadow-sm">
        {loading ? (
          <p className="py-12 text-center text-sm text-gray-500">Loading patients…</p>
        ) : visiblePatients.length === 0 ? (
          <p className="py-12 text-center text-sm text-gray-500">No patients found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Patient</th>
                  <th className="px-5 py-3 font-medium">Contact</th>
                  <th className="px-5 py-3 font-medium">Gender / DOB</th>
                  <th className="px-5 py-3 font-medium">Medical Profile</th>
                  <th className="px-5 py-3 font-medium">Visits</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {visiblePatients.map((patient) => (
                  <tr key={patient._id} className="text-gray-700">
                    <td className="px-5 py-4">
                      <p className="font-medium text-gray-900">{patient.name}</p>
                      <p className="text-xs text-gray-500">{patient.email}</p>
                    </td>
                    <td className="px-5 py-4">
                      <p>{patient.phone || '—'}</p>
                      {patient.emergencyContact?.phone && (
                        <p className="text-xs text-gray-500">
                          ICE: {patient.emergencyContact.name || 'Contact'} ({patient.emergencyContact.phone})
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-4 text-xs text-gray-600">
                      <p>{patient.gender && patient.gender !== 'Not Selected' ? patient.gender : '—'}</p>
                      <p>{patient.dob && patient.dob !== 'Not Selected' ? patient.dob : '—'}</p>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex flex-wrap gap-1.5">
                        {patient.bloodGroup ? (
                          <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                            {patient.bloodGroup}
                          </span>
                        ) : (
                          <span className="text-xs text-gray-400">No blood group</span>
                        )}
                        {patient.allergies && (
                          <span
                            title={patient.allergies}
                            className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800"
                          >
                            Allergies: {patient.allergies.slice(0, 28)}
                            {patient.allergies.length > 28 ? '…' : ''}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-4 text-xs">
                      <p className="font-medium text-gray-900">{patient.totalAppointments || 0} total</p>
                      <p className="text-gray-500">{patient.completedAppointments || 0} completed</p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
};

export default PatientsList;
