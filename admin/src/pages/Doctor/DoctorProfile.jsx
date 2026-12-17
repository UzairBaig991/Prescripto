import { useContext, useEffect, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { DoctorContext } from '../../context/DoctorContext';
import TwoStepSignIn from '../../components/TwoStepSignIn';
import TimeOffEditor from '../../components/TimeOffEditor';
import getAssetUrl from '../../utils/imageUrl';

const dayLabels = [
  { id: 0, label: 'Sun' },
  { id: 1, label: 'Mon' },
  { id: 2, label: 'Tue' },
  { id: 3, label: 'Wed' },
  { id: 4, label: 'Thu' },
  { id: 5, label: 'Fri' },
  { id: 6, label: 'Sat' },
];

const DoctorProfile = () => {
  const { backendUrl, dToken, setDToken } = useContext(DoctorContext);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [fees, setFees] = useState('');
  const [available, setAvailable] = useState(true);
  const [about, setAbout] = useState('');
  const [line1, setLine1] = useState('');
  const [line2, setLine2] = useState('');
  const [workingDays, setWorkingDays] = useState([0, 1, 2, 3, 4, 5, 6]);
  const [startHour, setStartHour] = useState(10);
  const [endHour, setEndHour] = useState(17);
  const [slotDurationMinutes, setSlotDurationMinutes] = useState(30);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  useEffect(() => {
    let active = true;
    axios
      .get(`${backendUrl}/api/doctor/profile`, { headers: { dtoken: dToken } })
      .then(({ data }) => {
        if (!active) return;
        if (data.success && data.profileData) {
          const doc = data.profileData;
          setProfile(doc);
          setFees(String(doc.fees ?? ''));
          setAvailable(Boolean(doc.available));
          setAbout(doc.about || '');
          setLine1(doc.address?.line1 || '');
          setLine2(doc.address?.line2 || '');
          if (doc.schedule) {
            setWorkingDays(doc.schedule.workingDays?.length ? doc.schedule.workingDays : [0, 1, 2, 3, 4, 5, 6]);
            setStartHour(doc.schedule.startHour ?? 10);
            setEndHour(doc.schedule.endHour ?? 17);
            setSlotDurationMinutes(doc.schedule.slotDurationMinutes ?? 30);
          }
        } else {
          toast.error(data.message || 'Unable to load profile.');
        }
      })
      .catch((error) => {
        if (active) toast.error(error.response?.data?.message || 'Unable to load profile.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [backendUrl, dToken]);

  const toggleDay = (dayId) => {
    setWorkingDays((prev) => {
      if (prev.includes(dayId)) {
        if (prev.length === 1) {
          toast.info('At least one working day is required.');
          return prev;
        }
        return prev.filter((d) => d !== dayId);
      }
      return [...prev, dayId].sort();
    });
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (Number(endHour) <= Number(startHour)) {
      toast.error('End hour must be later than start hour.');
      return;
    }
    setSaving(true);
    try {
      const { data } = await axios.patch(
        `${backendUrl}/api/doctor/profile`,
        {
          fees: Number(fees),
          available,
          about,
          address: { line1, line2 },
          schedule: {
            workingDays,
            startHour: Number(startHour),
            endHour: Number(endHour),
            slotDurationMinutes: Number(slotDurationMinutes),
          },
        },
        { headers: { dtoken: dToken } }
      );
      if (data.success) {
        setProfile(data.profileData);
        toast.success('Profile updated successfully.');
      } else {
        toast.error(data.message || 'Unable to update profile.');
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to update profile.');
    } finally {
      setSaving(false);
    }
  };

  // Built on the saved schedule, so unsaved edits in the form above aren't applied.
  const saveLeave = async (timeOff) => {
    const { data } = await axios.patch(
      `${backendUrl}/api/doctor/profile`,
      { schedule: { ...profile.schedule, timeOff } },
      { headers: { dtoken: dToken } }
    );
    setProfile(data.profileData);
    return data;
  };

  const handlePasswordChange = async (event) => {
    event.preventDefault();
    if (newPassword.length < 8) {
      toast.error('New password must be at least 8 characters.');
      return;
    }
    setChangingPassword(true);
    try {
      const { data } = await axios.post(
        `${backendUrl}/api/doctor/change-password`,
        { currentPassword, newPassword },
        { headers: { dtoken: dToken } }
      );
      if (data.success) {
        // Older sessions were just signed out; keep this one going.
        if (data.token) {
          localStorage.setItem('dToken', data.token);
          setDToken(data.token);
        }
        toast.success(data.message || 'Password updated successfully.');
        setCurrentPassword('');
        setNewPassword('');
      } else {
        toast.error(data.message || 'Unable to change password.');
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to change password.');
    } finally {
      setChangingPassword(false);
    }
  };

  if (loading) {
    return <p className="m-8 text-gray-500">Loading profile…</p>;
  }

  if (!profile) {
    return <p className="m-8 text-gray-600">Profile could not be loaded.</p>;
  }

  return (
    <main className="m-5 w-full max-w-3xl">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold text-gray-800">My Profile</h1>
        <p className="mt-1 text-sm text-gray-500">Update your consultation fee, bio, clinic address, and availability.</p>
      </header>

      <form onSubmit={handleSave} className="rounded-xl border bg-white p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 border-b pb-5">
          <img
            src={getAssetUrl(profile.image, backendUrl)}
            alt={profile.name}
            className="h-24 w-24 rounded-xl object-cover bg-indigo-50"
          />
          <div>
            <h2 className="text-xl font-semibold text-gray-900">{profile.name}</h2>
            <p className="text-sm text-gray-600">
              {profile.degree} · {profile.speciality} · {profile.experience}
            </p>
            <p className="mt-1 text-xs text-gray-500">{profile.email}</p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 text-sm">
          <div>
            <label className="block font-medium text-gray-700">Consultation Fee (Rs.)</label>
            <input
              type="number"
              min="0"
              value={fees}
              onChange={(e) => setFees(e.target.value)}
              required
              className="mt-1 w-full rounded-lg border px-3 py-2"
            />
          </div>

          <div className="flex items-end">
            <label className="flex items-center gap-3 rounded-lg border px-4 py-2.5 w-full cursor-pointer">
              <input
                type="checkbox"
                checked={available}
                onChange={(e) => setAvailable(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              <span className="font-medium text-gray-700">Available for bookings</span>
            </label>
          </div>

          <div>
            <label className="block font-medium text-gray-700">Clinic Address Line 1</label>
            <input
              type="text"
              value={line1}
              onChange={(e) => setLine1(e.target.value)}
              required
              className="mt-1 w-full rounded-lg border px-3 py-2"
            />
          </div>

          <div>
            <label className="block font-medium text-gray-700">Clinic Address Line 2</label>
            <input
              type="text"
              value={line2}
              onChange={(e) => setLine2(e.target.value)}
              className="mt-1 w-full rounded-lg border px-3 py-2"
            />
          </div>
        </div>

        <div className="text-sm">
          <label className="block font-medium text-gray-700">About</label>
          <textarea
            rows={4}
            value={about}
            onChange={(e) => setAbout(e.target.value)}
            required
            className="mt-1 w-full rounded-lg border px-3 py-2"
          />
        </div>

        <div className="border-t pt-5 space-y-4 text-sm">
          <div>
            <h3 className="font-semibold text-gray-800">Weekly Schedule &amp; Slot Duration</h3>
            <p className="text-xs text-gray-500">Control which days and time slots patients can book.</p>
          </div>

          <div className="flex flex-wrap gap-2">
            {dayLabels.map((day) => {
              const active = workingDays.includes(day.id);
              return (
                <button
                  key={day.id}
                  type="button"
                  onClick={() => toggleDay(day.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium border transition ${
                    active
                      ? 'border-primary bg-primary text-white'
                      : 'border-gray-200 bg-gray-50 text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  {day.label}
                </button>
              );
            })}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-gray-700">
              Start Hour
              <select
                value={startHour}
                onChange={(e) => setStartHour(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border px-3 py-2"
              >
                {Array.from({ length: 15 }, (_, i) => i + 6).map((h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, '0')}:00
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-gray-700">
              End Hour
              <select
                value={endHour}
                onChange={(e) => setEndHour(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border px-3 py-2"
              >
                {Array.from({ length: 16 }, (_, i) => i + 8).map((h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, '0')}:00
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-gray-700">
              Slot Duration
              <select
                value={slotDurationMinutes}
                onChange={(e) => setSlotDurationMinutes(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border px-3 py-2"
              >
                <option value={15}>15 minutes</option>
                <option value={20}>20 minutes</option>
                <option value={30}>30 minutes</option>
                <option value={60}>60 minutes</option>
              </select>
            </label>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="rounded-full bg-primary px-8 py-2.5 text-sm font-medium text-white hover:opacity-95 disabled:opacity-60"
        >
          {saving ? 'Saving…' : 'Save Changes'}
        </button>
      </form>

      <section className="mt-6 rounded-xl border bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-gray-800">Leave</h2>
        <p className="mb-4 text-sm text-gray-500">Patients can&apos;t book you on these days.</p>
        <TimeOffEditor timeOff={profile.schedule?.timeOff} onSave={saveLeave} />
      </section>

      <div className="mt-6"><TwoStepSignIn /></div>

      <form onSubmit={handlePasswordChange} className="mt-6 rounded-xl border bg-white p-6 shadow-sm space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-gray-800">Change Password</h2>
          <p className="text-xs text-gray-500">Keep your doctor portal account secure with a strong password.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 text-sm">
          <div>
            <label className="block font-medium text-gray-700">Current Password</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              className="mt-1 w-full rounded-lg border px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-medium text-gray-700">New Password (min 8 chars)</label>
            <input
              type="password"
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              className="mt-1 w-full rounded-lg border px-3 py-2"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={changingPassword}
          className="rounded-full border border-primary px-6 py-2 text-sm font-medium text-primary hover:bg-indigo-50 disabled:opacity-60"
        >
          {changingPassword ? 'Updating…' : 'Update Password'}
        </button>
      </form>
    </main>
  );
};

export default DoctorProfile;
