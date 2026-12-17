import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { AppContext } from '../Context/AppContext';
import getAssetUrl from '../utils/imageUrl';
import { assets } from '../assets/assets_frontend/assets';
import PasswordStrength from '../components/PasswordStrength';
import { passwordProblem } from '../utils/password';

const emptyAddress = { line1: '', line2: '' };
const emptyEmergency = { name: '', phone: '' };
const bloodGroups = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

const MyProfile = () => {
  const { backendUrl, token, setToken, loadUserProfile } = useContext(AppContext);
  const navigate = useNavigate();
  const [userData, setUserData] = useState(null);
  const [formData, setFormData] = useState(null);
  const [isEdit, setIsEdit] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [signingOutAll, setSigningOutAll] = useState(false);

  const hydrateForm = (profile) => ({
    name: profile.name || '',
    phone: profile.phone || '',
    address: profile.address || emptyAddress,
    gender: profile.gender || 'Not Selected',
    dob: profile.dob === 'Not Selected' ? '' : profile.dob || '',
    bloodGroup: profile.bloodGroup || '',
    allergies: profile.allergies || '',
    chronicConditions: profile.chronicConditions || '',
    emergencyContact: profile.emergencyContact || emptyEmergency,
    image: null,
  });

  const downloadMyData = async () => {
    setExporting(true);
    try {
      const { data } = await axios.get(`${backendUrl}/api/user/export`, { headers: { Authorization: `Bearer ${token}` }, responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'prescripto-my-data.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      toast.error('Your data could not be downloaded. Please try again.');
    } finally {
      setExporting(false);
    }
  };

  const loadProfile = useCallback(async () => {
    if (!token) {
      navigate('/login', { replace: true });
      return;
    }

    setLoading(true);
    try {
      const { data } = await axios.get(`${backendUrl}/api/user/get-profile`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!data.success) {
        toast.error(data.message || 'Unable to load your profile.');
        return;
      }

      const profile = {
        ...data.userData,
        image: getAssetUrl(data.userData.image, backendUrl) || assets.profile_pic,
        address: data.userData.address || emptyAddress,
        emergencyContact: data.userData.emergencyContact || emptyEmergency,
      };
      setUserData(profile);
      setFormData(hydrateForm(profile));
    } catch (error) {
      const status = error.response?.status;
      toast.error(error.response?.data?.message || 'Unable to load your profile.');
      if (status === 401) {
        setToken(null);
        navigate('/login', { replace: true });
      }
    } finally {
      setLoading(false);
    }
  }, [backendUrl, navigate, setToken, token]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const imagePreview = useMemo(
    () => (formData?.image ? URL.createObjectURL(formData.image) : null),
    [formData?.image]
  );
  useEffect(
    () => () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    },
    [imagePreview]
  );

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((current) => {
      if (name.startsWith('address.')) {
        const field = name.split('.')[1];
        return { ...current, address: { ...current.address, [field]: value } };
      }
      if (name.startsWith('emergencyContact.')) {
        const field = name.split('.')[1];
        return { ...current, emergencyContact: { ...current.emergencyContact, [field]: value } };
      }
      return { ...current, [name]: value };
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!isEdit) return;
    if (!formData.name.trim()) {
      toast.error('Please enter your name.');
      return;
    }

    setSaving(true);
    const payload = new FormData();
    payload.append('name', formData.name.trim());
    payload.append('phone', formData.phone);
    payload.append('address', JSON.stringify(formData.address));
    payload.append('gender', formData.gender);
    payload.append('dob', formData.dob);
    payload.append('bloodGroup', formData.bloodGroup);
    payload.append('allergies', formData.allergies);
    payload.append('chronicConditions', formData.chronicConditions);
    payload.append('emergencyContact', JSON.stringify(formData.emergencyContact));
    if (formData.image) payload.append('image', formData.image);

    try {
      const { data } = await axios.post(`${backendUrl}/api/user/update-profile`, payload, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!data.success) {
        toast.error(data.message || 'Unable to save your profile.');
        return;
      }

      const profile = {
        ...data.userData,
        image: getAssetUrl(data.userData.image, backendUrl) || assets.profile_pic,
        address: data.userData.address || emptyAddress,
        emergencyContact: data.userData.emergencyContact || emptyEmergency,
      };
      setUserData(profile);
      setFormData(hydrateForm(profile));
      setIsEdit(false);
      loadUserProfile();
      toast.success('Profile updated.');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to save your profile.');
      if (error.response?.status === 401) {
        setToken(null);
        navigate('/login', { replace: true });
      }
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (event) => {
    event.preventDefault();
    const problem = passwordProblem(newPassword, { email: userData?.email, name: userData?.name });
    if (problem) {
      toast.error(problem);
      return;
    }
    setChangingPassword(true);
    try {
      const { data } = await axios.post(
        `${backendUrl}/api/user/change-password`,
        { currentPassword, newPassword },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (data.success) {
        // The server revoked every other session and issued a fresh token for this device.
        if (data.token) setToken(data.token);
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

  const handleSignOutEverywhere = async () => {
    if (!window.confirm('Sign out of Prescripto on every other phone, tablet and computer?')) return;
    setSigningOutAll(true);
    try {
      const { data } = await axios.post(
        `${backendUrl}/api/user/logout-all`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (data.success) {
        setToken(data.token);
        toast.success(data.message);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to sign out other devices.');
    } finally {
      setSigningOutAll(false);
    }
  };

  if (loading) {
    return <p className="py-16 text-center text-gray-500">Loading your profile…</p>;
  }
  if (!userData || !formData) {
    return (
      <div className="py-16 text-center">
        <p className="text-gray-700">Your profile could not be loaded.</p>
        <button type="button" onClick={loadProfile} className="mt-3 text-primary underline">
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto my-10 flex max-w-2xl flex-col gap-6">
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <div className="flex items-center gap-5">
          <label htmlFor="profile-image" className={isEdit ? 'cursor-pointer' : ''}>
            <img
              src={imagePreview || userData.image}
              className="h-28 w-28 rounded-full object-cover border"
              alt="Profile"
              onError={(event) => {
                event.currentTarget.src = assets.profile_pic;
              }}
            />
          </label>
          {isEdit && (
            <div>
              <label htmlFor="profile-image" className="cursor-pointer font-medium text-primary">
                Change photo
              </label>
              <input
                id="profile-image"
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(event) => {
                  const image = event.target.files?.[0] || null;
                  if (image && image.size > 5 * 1024 * 1024) {
                    toast.error('Please choose an image smaller than 5 MB.');
                    return;
                  }
                  setFormData((current) => ({ ...current, image }));
                }}
              />
              <p className="mt-1 text-xs text-gray-500">JPEG or PNG, up to 5 MB</p>
            </div>
          )}
        </div>

        <div>
          <h1 className="text-2xl font-semibold text-gray-900">
            {isEdit ? 'Edit your profile' : userData.name}
          </h1>
          {!isEdit && (
            <p className="mt-1 text-sm text-gray-500">
              Keep your contact and medical information up to date for safer consultations.
            </p>
          )}
        </div>

        <section className="rounded-xl border bg-white p-5">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-gray-500">
            Contact information
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm text-gray-600">
              Full name
              {isEdit ? (
                <input
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  required
                  className="mt-1 w-full rounded border px-3 py-2 text-gray-900"
                />
              ) : (
                <span className="mt-1 block font-medium text-gray-900">{userData.name}</span>
              )}
            </label>
            <label className="text-sm text-gray-600">
              Email address
              <span className="mt-1 block font-medium text-gray-900">{userData.email}</span>
            </label>
            <label className="text-sm text-gray-600">
              Phone
              {isEdit ? (
                <input
                  name="phone"
                  value={formData.phone}
                  onChange={handleChange}
                  className="mt-1 w-full rounded border px-3 py-2 text-gray-900"
                />
              ) : (
                <span className="mt-1 block font-medium text-gray-900">{userData.phone || 'Not provided'}</span>
              )}
            </label>
            <label className="text-sm text-gray-600">
              Address line 1
              {isEdit ? (
                <input
                  name="address.line1"
                  value={formData.address.line1 || ''}
                  onChange={handleChange}
                  className="mt-1 w-full rounded border px-3 py-2 text-gray-900"
                />
              ) : (
                <span className="mt-1 block font-medium text-gray-900">
                  {userData.address.line1 || 'Not provided'}
                </span>
              )}
            </label>
            <label className="text-sm text-gray-600 sm:col-span-2">
              Address line 2
              {isEdit ? (
                <input
                  name="address.line2"
                  value={formData.address.line2 || ''}
                  onChange={handleChange}
                  className="mt-1 w-full rounded border px-3 py-2 text-gray-900"
                />
              ) : (
                <span className="mt-1 block font-medium text-gray-900">
                  {userData.address.line2 || 'Not provided'}
                </span>
              )}
            </label>
          </div>
        </section>

        <section className="rounded-xl border bg-white p-5">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-gray-500">
            Personal & Medical information
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm text-gray-600">
              Gender
              {isEdit ? (
                <select
                  name="gender"
                  value={formData.gender}
                  onChange={handleChange}
                  className="mt-1 w-full rounded border px-3 py-2 text-gray-900"
                >
                  <option value="Not Selected">Prefer not to say</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              ) : (
                <span className="mt-1 block font-medium text-gray-900">{userData.gender || 'Not provided'}</span>
              )}
            </label>
            <label className="text-sm text-gray-600">
              Date of birth
              {isEdit ? (
                <input
                  type="date"
                  name="dob"
                  value={formData.dob}
                  onChange={handleChange}
                  className="mt-1 w-full rounded border px-3 py-2 text-gray-900"
                />
              ) : (
                <span className="mt-1 block font-medium text-gray-900">
                  {userData.dob && userData.dob !== 'Not Selected' ? userData.dob : 'Not provided'}
                </span>
              )}
            </label>
            <label className="text-sm text-gray-600">
              Blood group
              {isEdit ? (
                <select
                  name="bloodGroup"
                  value={formData.bloodGroup}
                  onChange={handleChange}
                  className="mt-1 w-full rounded border px-3 py-2 text-gray-900"
                >
                  {bloodGroups.map((bg) => (
                    <option key={bg || 'none'} value={bg}>
                      {bg || 'Not specified'}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="mt-1 block font-medium text-gray-900">
                  {userData.bloodGroup || 'Not provided'}
                </span>
              )}
            </label>
            <label className="text-sm text-gray-600">
              Known allergies
              {isEdit ? (
                <input
                  name="allergies"
                  value={formData.allergies}
                  onChange={handleChange}
                  placeholder="e.g., Penicillin, peanuts"
                  className="mt-1 w-full rounded border px-3 py-2 text-gray-900"
                />
              ) : (
                <span className="mt-1 block font-medium text-gray-900">
                  {userData.allergies || 'None listed'}
                </span>
              )}
            </label>
            <label className="text-sm text-gray-600 sm:col-span-2">
              Chronic conditions / Medications
              {isEdit ? (
                <input
                  name="chronicConditions"
                  value={formData.chronicConditions}
                  onChange={handleChange}
                  placeholder="e.g., Asthma, Hypertension"
                  className="mt-1 w-full rounded border px-3 py-2 text-gray-900"
                />
              ) : (
                <span className="mt-1 block font-medium text-gray-900">
                  {userData.chronicConditions || 'None listed'}
                </span>
              )}
            </label>
            <label className="text-sm text-gray-600">
              Emergency contact name
              {isEdit ? (
                <input
                  name="emergencyContact.name"
                  value={formData.emergencyContact.name || ''}
                  onChange={handleChange}
                  className="mt-1 w-full rounded border px-3 py-2 text-gray-900"
                />
              ) : (
                <span className="mt-1 block font-medium text-gray-900">
                  {userData.emergencyContact?.name || 'Not provided'}
                </span>
              )}
            </label>
            <label className="text-sm text-gray-600">
              Emergency contact phone
              {isEdit ? (
                <input
                  name="emergencyContact.phone"
                  value={formData.emergencyContact.phone || ''}
                  onChange={handleChange}
                  className="mt-1 w-full rounded border px-3 py-2 text-gray-900"
                />
              ) : (
                <span className="mt-1 block font-medium text-gray-900">
                  {userData.emergencyContact?.phone || 'Not provided'}
                </span>
              )}
            </label>
          </div>
        </section>

        <div className="flex gap-3">
          {isEdit ? (
            <>
              <button
                key="save-profile-btn"
                type="submit"
                disabled={saving}
                className="rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {saving ? 'Saving…' : 'Save changes'}
              </button>
              <button
                key="discard-profile-btn"
                type="button"
                disabled={saving}
                onClick={() => {
                  setFormData(hydrateForm(userData));
                  setIsEdit(false);
                }}
                className="rounded-full border px-6 py-2.5 text-sm text-gray-700"
              >
                Discard
              </button>
            </>
          ) : (
            <button
              key="edit-profile-btn"
              type="button"
              onClick={(event) => {
                event.preventDefault();
                setIsEdit(true);
              }}
              className="rounded-full border border-primary px-6 py-2.5 text-sm font-medium text-primary hover:bg-indigo-50"
            >
              Edit profile
            </button>
          )}
        </div>
      </form>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-white p-5 text-sm">
        <div>
          <h2 className="font-semibold text-gray-800">Download my data</h2>
          <p className="mt-1 max-w-md text-gray-500">One file with your profile, family, visits, prescriptions, lab results and payments. Keep it somewhere private.</p>
        </div>
        <button type="button" disabled={exporting} onClick={downloadMyData} className="rounded-full border border-primary px-5 py-2 font-medium text-primary hover:bg-indigo-50 disabled:opacity-60">
          {exporting ? 'Preparing…' : 'Download'}
        </button>
      </section>

      {/* Change Password */}
      <form onSubmit={handlePasswordChange} className="rounded-xl border bg-white p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Account Security</h2>
          <p className="mt-1 text-xs text-gray-500">
            Changing your password signs you out everywhere else. Forgot it?{' '}
            <Link to="/forgot-password" state={{ email: userData?.email }} className="text-primary hover:underline">
              Reset by email
            </Link>
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 text-sm">
          <label className="text-gray-600">
            Current password
            <input
              type="password"
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1 w-full rounded border px-3 py-2 text-gray-900"
            />
          </label>
          <label className="text-gray-600">
            New password
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              aria-describedby="profile-password-strength"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 w-full rounded border px-3 py-2 text-gray-900"
            />
            <PasswordStrength
              id="profile-password-strength"
              password={newPassword}
              email={userData?.email}
              name={userData?.name}
            />
          </label>
        </div>
        <button
          type="submit"
          disabled={changingPassword}
          className="rounded-full border border-gray-300 px-6 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
        >
          {changingPassword ? 'Updating…' : 'Update password'}
        </button>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <p className="text-xs text-gray-500">Lost a phone or used a shared computer? End all other sessions.</p>
          <button
            type="button"
            onClick={handleSignOutEverywhere}
            disabled={signingOutAll}
            className="rounded-full border border-red-200 px-4 py-2 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-60"
          >
            {signingOutAll ? 'Signing out…' : 'Sign out of all other devices'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default MyProfile;
