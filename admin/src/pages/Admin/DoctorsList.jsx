import { useState, useEffect, useContext } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { AdminContext } from '../../context/AdminContext';
import { useSecurityApi } from '../../utils/useFinanceApi';
import TimeOffEditor from '../../components/TimeOffEditor';
import { Modal } from '../../components/finance/ui';
import getAssetUrl from '../../utils/imageUrl';

const validDegrees = ['MBBS', 'MD', 'DO', 'BDS', 'MS', 'DNB', 'FCPS', 'PhD', 'DM'];
const specialities = [
  'General Physician',
  'Cardiologist',
  'Dermatologist',
  'Gynecologist',
  'Pediatrician',
  'Psychiatrist',
  'Endocrinologist',
  'Orthopedic Surgeon',
  'Neurologist',
  'Urologist',
  'ENT Specialist',
  'Oncologist',
  'Gastroenterologist',
  'Ophthalmologist',
  'Pulmonologist',
];

const DoctorsList = () => {
  const { backendUrl, aToken } = useContext(AdminContext);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [coverageDoctor, setCoverageDoctor] = useState(null);
  const security = useSecurityApi();
  const [leaveDoctorId, setLeaveDoctorId] = useState('');
  const [coverageMode, setCoverageMode] = useState('auto_reassign');
  const [coverageReason, setCoverageReason] = useState('Covering hospital rounds');
  const [runningCoverage, setRunningCoverage] = useState(false);
  const [selectedDoctorId, setSelectedDoctorId] = useState(null);
  const [editForm, setEditForm] = useState({
    docImg: null,
    name: '',
    email: '',
    experience: '1 Year',
    fees: '',
    speciality: 'General Physician',
    degree: 'MBBS',
    about: '',
    address1: '',
    address2: '',
    newPassword: '',
  });

  useEffect(() => {
    const fetchDoctors = async () => {
      try {
        const { data } = await axios.get(`${backendUrl}/api/admin/doctors`, {
          headers: { atoken: aToken },
        });
        if (data.success) {
          setDoctors(data.doctors);
        } else {
          toast.error(data.message);
        }
      } catch (error) {
        toast.error(error.response?.data?.message || 'Failed to fetch doctors');
      } finally {
        setLoading(false);
      }
    };

    fetchDoctors();
  }, [backendUrl, aToken]);

  const handleDelete = async () => {
    try {
      const { data } = await axios.delete(`${backendUrl}/api/admin/delete-doctor/${selectedDoctorId}`, {
        headers: { atoken: aToken },
      });
      if (data.success) {
        setDoctors((prev) => prev.filter((doctor) => doctor._id !== selectedDoctorId));
        toast.success(data.message);
      } else {
        toast.error(data.message);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to delete doctor');
    } finally {
      setShowDeleteModal(false);
      setSelectedDoctorId(null);
    }
  };

  const leaveDoctor = doctors.find((doctor) => doctor._id === leaveDoctorId);
  const resetTwoStep = (doctor) =>
    security
      .post(`/two-factor/reset/doctor/${doctor._id}`)
      .then((data) => toast.success(data.message))
      .catch((error) => toast.info(error.message));
  const saveLeave = async (timeOff) => {
    const { data } = await axios.put(
      `${backendUrl}/api/admin/doctors/${leaveDoctorId}/time-off`,
      { timeOff },
      { headers: { atoken: aToken } }
    );
    setDoctors((list) => list.map((doctor) => (doctor._id === leaveDoctorId ? data.doctor : doctor)));
    return data;
  };

  const openEditModal = (doctor) => {
    setEditForm({
      docImg: null,
      name: doctor.name,
      email: doctor.email,
      experience: doctor.experience,
      fees: String(doctor.fees ?? ''),
      speciality: doctor.speciality,
      degree: validDegrees.includes(doctor.degree) ? doctor.degree : 'MBBS',
      about: doctor.about,
      address1: doctor.address?.line1 || '',
      address2: doctor.address?.line2 || '',
      newPassword: '',
    });
    setSelectedDoctorId(doctor._id);
    setShowEditModal(true);
  };

  const handleEditChange = (e) => {
    const { name, value, files } = e.target;
    setEditForm((prev) => ({
      ...prev,
      [name]: files ? files[0] : value,
    }));
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    try {
      const formData = new FormData();
      if (editForm.docImg) formData.append('image', editForm.docImg);
      formData.append('name', editForm.name);
      formData.append('email', editForm.email);
      formData.append('experience', editForm.experience);
      formData.append('fees', Number(editForm.fees));
      formData.append('speciality', editForm.speciality);
      formData.append('degree', editForm.degree);
      formData.append('about', editForm.about);
      if (editForm.newPassword) formData.append('newPassword', editForm.newPassword);
      formData.append('address', JSON.stringify({ line1: editForm.address1, line2: editForm.address2 }));

      const { data } = await axios.patch(
        `${backendUrl}/api/admin/update-doctor/${selectedDoctorId}`,
        formData,
        { headers: { atoken: aToken } }
      );

      if (data.success) {
        setDoctors((prev) =>
          prev.map((doc) => (doc._id === selectedDoctorId ? { ...doc, ...data.doctor } : doc))
        );
        toast.success(data.message);
        setShowEditModal(false);
        setSelectedDoctorId(null);
      } else {
        toast.error(data.message);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to update doctor');
    }
  };

  const handleAvailabilityToggle = async (doctorId, currentStatus) => {
    const originalDoctors = [...doctors];
    setDoctors((prev) =>
      prev.map((doc) => (doc._id === doctorId ? { ...doc, available: !currentStatus } : doc))
    );

    try {
      const { data } = await axios.patch(
        `${backendUrl}/api/admin/toggle-availability/${doctorId}`,
        { available: !currentStatus },
        { headers: { atoken: aToken } }
      );
      if (data.success) {
        toast.success(data.message);
      } else {
        setDoctors(originalDoctors);
        toast.error(data.message);
      }
    } catch (error) {
      setDoctors(originalDoctors);
      toast.error(error.response?.data?.message || 'Failed to toggle availability');
    }
  };

  const handleCoverageSubmit = async (e) => {
    e.preventDefault();
    if (!coverageDoctor) return;
    setRunningCoverage(true);
    try {
      const { data } = await axios.post(
        `${backendUrl}/api/admin/doctors/${coverageDoctor._id}/coverage-alert`,
        { mode: coverageMode, reason: coverageReason, markUnavailable: true },
        { headers: { atoken: aToken } }
      );
      if (data.success) {
        toast.success(data.message);
        setDoctors((prev) =>
          prev.map((d) => (d._id === coverageDoctor._id ? { ...d, available: false } : d))
        );
        setCoverageDoctor(null);
      } else {
        toast.error(data.message || 'Coverage update failed.');
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Coverage update failed.');
    } finally {
      setRunningCoverage(false);
    }
  };

  const filteredDoctors = doctors.filter((doctor) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      doctor.name?.toLowerCase().includes(q) ||
      doctor.speciality?.toLowerCase().includes(q) ||
      doctor.degree?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="p-6 w-full max-w-6xl">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-gray-800">All Doctors</h1>
          <p className="text-sm text-gray-500">Manage doctor profiles, availability, and ratings.</p>
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search doctor or speciality"
          className="w-full sm:w-64 rounded-lg border bg-white px-3 py-2 text-sm"
        />
      </div>

      {loading ? (
        <p className="text-gray-500 text-center py-12">Loading…</p>
      ) : filteredDoctors.length === 0 ? (
        <p className="text-gray-500 text-center py-12">No doctors found.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
          {filteredDoctors.map((doctor) => (
            <div
              key={doctor._id}
              className="fx-card border border-indigo-100 rounded-2xl bg-white overflow-hidden shadow-sm group"
            >
              <div className="relative w-full h-48 overflow-hidden">
                <div className="absolute inset-0 bg-indigo-50 group-hover:bg-primary transition-all duration-500" />
                <img
                  src={getAssetUrl(doctor.image, backendUrl)}
                  alt={doctor.name}
                  className="fx-zoom relative w-full h-48 object-cover"
                />
              </div>
              <div className="p-4 text-center">
                <h3 className="text-neutral-800 text-base font-semibold">{doctor.name}</h3>
                <p className="text-zinc-600 text-xs">{doctor.speciality} · {doctor.degree}</p>
                {doctor.reviewCount > 0 && (
                  <p className="mt-1 text-xs font-medium text-amber-600">
                    ★ {doctor.rating} ({doctor.reviewCount})
                  </p>
                )}
                <div className="flex justify-center gap-3 my-3">
                  <button
                    type="button"
                    onClick={() => openEditModal(doctor)}
                    className="text-blue-600 hover:underline text-xs font-medium"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setLeaveDoctorId(doctor._id)}
                    className="text-primary hover:underline text-xs font-medium"
                  >
                    Leave
                  </button>
                  <button
                    type="button"
                    title="For a doctor who lost their phone"
                    onClick={() => resetTwoStep(doctor)}
                    className="text-gray-600 hover:underline text-xs font-medium"
                  >
                    Reset two-step
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCoverageDoctor(doctor);
                      setCoverageMode('auto_reassign');
                      setCoverageReason('Covering hospital rounds');
                    }}
                    className="text-amber-700 hover:underline text-xs font-medium"
                  >
                    Coverage
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDoctorId(doctor._id);
                      setShowDeleteModal(true);
                    }}
                    className="text-red-600 hover:underline text-xs font-medium"
                  >
                    Delete
                  </button>
                </div>
                <label className="flex justify-center items-center gap-2 text-gray-600 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(doctor.available)}
                    onChange={() => handleAvailabilityToggle(doctor._id, Boolean(doctor.available))}
                    className="w-4 h-4 accent-primary"
                  />
                  Available for Booking
                </label>
              </div>
            </div>
          ))}
        </div>
      )}

      {leaveDoctor && (
        <Modal title={`Leave for ${leaveDoctor.name}`} onClose={() => setLeaveDoctorId('')}>
          <TimeOffEditor timeOff={leaveDoctor.schedule?.timeOff} onSave={saveLeave} />
        </Modal>
      )}

      {coverageDoctor && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <form onSubmit={handleCoverageSubmit} className="bg-white p-6 rounded-xl shadow-lg max-w-md w-full space-y-4 text-sm">
            <div>
              <h3 className="text-lg font-semibold text-gray-900">Flexible Provider Coverage</h3>
              <p className="text-xs text-gray-500 mt-0.5">
                {coverageDoctor.name} ({coverageDoctor.speciality}) — handle upcoming visits when calling out.
              </p>
            </div>
            <div>
              <label className="block text-gray-700 font-medium">Coverage Action</label>
              <select
                value={coverageMode}
                onChange={(e) => setCoverageMode(e.target.value)}
                className="mt-1 w-full rounded-lg border px-3 py-2"
              >
                <option value="auto_reassign">Auto-Reassign to Available Same-Speciality Doctor</option>
                <option value="flag_only">Flag Affected Appointments for Manual Coverage</option>
              </select>
            </div>
            <div>
              <label className="block text-gray-700 font-medium">Reason</label>
              <input
                type="text"
                value={coverageReason}
                onChange={(e) => setCoverageReason(e.target.value)}
                required
                className="mt-1 w-full rounded-lg border px-3 py-2"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCoverageDoctor(null)}
                className="border text-gray-700 px-4 py-2 rounded-lg text-xs hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={runningCoverage}
                className="bg-amber-600 text-white px-4 py-2 rounded-lg text-xs font-medium hover:bg-amber-700 disabled:opacity-60"
              >
                {runningCoverage ? 'Updating…' : 'Apply Coverage'}
              </button>
            </div>
          </form>
        </div>
      )}

      {showDeleteModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white p-6 rounded-xl shadow-lg max-w-sm w-full">
            <h3 className="text-lg font-semibold mb-2">Confirm Deletion</h3>
            <p className="text-gray-600 text-sm mb-2">Are you sure you want to delete this doctor?</p>
            <p className="mb-6 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Their upcoming appointments will be cancelled and each patient notified. This can&apos;t be undone.
              To pause bookings instead, untick <strong>Available for Booking</strong>.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="border text-gray-700 px-4 py-2 rounded-lg text-sm hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="bg-red-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {showEditModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white p-6 rounded-xl shadow-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-semibold mb-4">Edit Doctor</h3>
            <form onSubmit={handleEditSubmit} className="flex flex-col gap-4 text-sm">
              <div className="flex items-center gap-4 text-gray-500">
                <label htmlFor="doc-img">
                  <img
                    className="w-16 h-16 bg-gray-100 rounded-full cursor-pointer object-cover"
                    src={
                      editForm.docImg
                        ? URL.createObjectURL(editForm.docImg)
                        : getAssetUrl(
                            doctors.find((d) => d._id === selectedDoctorId)?.image,
                            backendUrl
                          )
                    }
                    alt="Doctor"
                  />
                </label>
                <input
                  onChange={handleEditChange}
                  type="file"
                  id="doc-img"
                  name="docImg"
                  accept="image/*"
                  hidden
                />
                <p>Upload new doctor picture (optional)</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex flex-col">
                  <label className="text-gray-600">Doctor Name</label>
                  <input
                    name="name"
                    value={editForm.name}
                    onChange={handleEditChange}
                    className="border rounded px-3 py-2 mt-1"
                    type="text"
                    required
                  />
                </div>
                <div className="flex flex-col">
                  <label className="text-gray-600">Doctor Email</label>
                  <input
                    name="email"
                    value={editForm.email}
                    onChange={handleEditChange}
                    className="border rounded px-3 py-2 mt-1"
                    type="email"
                    required
                  />
                </div>
                <div className="flex flex-col">
                  <label className="text-gray-600">Experience</label>
                  <select
                    name="experience"
                    value={editForm.experience}
                    onChange={handleEditChange}
                    className="border rounded px-3 py-2 mt-1"
                  >
                    {['1 Year', '2 Year', '3 Year', '4 Year', '5 Year', '6 Year', '7 Year', '8 Year', '9 Year', '10 Year'].map((exp) => (
                      <option key={exp} value={exp}>{exp}</option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col">
                  <label className="text-gray-600">Fees</label>
                  <input
                    name="fees"
                    value={editForm.fees}
                    onChange={handleEditChange}
                    className="border rounded px-3 py-2 mt-1"
                    type="number"
                    required
                  />
                </div>
                <div className="flex flex-col">
                  <label className="text-gray-600">Speciality</label>
                  <select
                    name="speciality"
                    value={editForm.speciality}
                    onChange={handleEditChange}
                    className="border rounded px-3 py-2 mt-1"
                  >
                    {specialities.map((spec) => (
                      <option key={spec} value={spec}>{spec}</option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col">
                  <label className="text-gray-600">Education</label>
                  <select
                    name="degree"
                    value={editForm.degree}
                    onChange={handleEditChange}
                    className="border rounded px-3 py-2 mt-1"
                    required
                  >
                    {validDegrees.map((deg) => (
                      <option key={deg} value={deg}>{deg}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-col">
                <label className="text-gray-600">Address Line 1</label>
                <input
                  name="address1"
                  value={editForm.address1}
                  onChange={handleEditChange}
                  className="border rounded px-3 py-2 mt-1"
                  type="text"
                  required
                />
              </div>
              <div className="flex flex-col">
                <label className="text-gray-600">Address Line 2</label>
                <input
                  name="address2"
                  value={editForm.address2}
                  onChange={handleEditChange}
                  className="border rounded px-3 py-2 mt-1"
                  type="text"
                />
              </div>
              <div className="flex flex-col">
                <label className="text-gray-600" htmlFor="edit-new-password">
                  Set a new password (only if the doctor forgot theirs)
                </label>
                <input
                  id="edit-new-password"
                  name="newPassword"
                  value={editForm.newPassword}
                  onChange={handleEditChange}
                  className="border rounded px-3 py-2 mt-1"
                  type="text"
                  autoComplete="off"
                  placeholder="Leave blank to keep the current password"
                />
                <p className="mt-1 text-xs text-gray-500">
                  At least 8 characters with a letter and a number. The doctor is signed out everywhere.
                </p>
              </div>
              <div className="flex flex-col">
                <label className="text-gray-600">About Doctor</label>
                <textarea
                  name="about"
                  value={editForm.about}
                  onChange={handleEditChange}
                  className="border rounded px-3 py-2 mt-1"
                  rows={4}
                  required
                />
              </div>

              <div className="flex justify-end gap-2 mt-2">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="border text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-primary text-white px-5 py-2 rounded-lg hover:opacity-95"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default DoctorsList;
