import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { AppContext } from '../Context/AppContext';
import getAssetUrl from '../utils/imageUrl';
import { assets } from '../assets/assets_frontend/assets';

const emptyAddress = { line1: '', line2: '' };

const MyProfile = () => {
  const { backendUrl, token, setToken } = useContext(AppContext);
  const navigate = useNavigate();
  const [userData, setUserData] = useState(null);
  const [formData, setFormData] = useState(null);
  const [isEdit, setIsEdit] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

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
      };
      setUserData(profile);
      setFormData({
        name: profile.name || '',
        phone: profile.phone || '',
        address: profile.address,
        gender: profile.gender || 'Not Selected',
        dob: profile.dob === 'Not Selected' ? '' : profile.dob || '',
        image: null,
      });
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
    () => formData?.image ? URL.createObjectURL(formData.image) : null,
    [formData?.image]
  );
  useEffect(() => () => {
    if (imagePreview) URL.revokeObjectURL(imagePreview);
  }, [imagePreview]);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((current) => {
      if (name.startsWith('address.')) {
        const field = name.split('.')[1];
        return { ...current, address: { ...current.address, [field]: value } };
      }
      return { ...current, [name]: value };
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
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
      };
      setUserData(profile);
      setFormData({
        name: profile.name || '',
        phone: profile.phone || '',
        address: profile.address,
        gender: profile.gender || 'Not Selected',
        dob: profile.dob === 'Not Selected' ? '' : profile.dob || '',
        image: null,
      });
      setIsEdit(false);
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

  if (loading) {
    return <p className="py-16 text-center text-gray-500">Loading your profile…</p>;
  }
  if (!userData || !formData) {
    return (
      <div className="py-16 text-center">
        <p className="text-gray-700">Your profile could not be loaded.</p>
        <button type="button" onClick={loadProfile} className="mt-3 text-primary underline">Try again</button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto my-10 flex max-w-2xl flex-col gap-5">
      <div className="flex items-center gap-5">
        <label htmlFor="profile-image" className={isEdit ? 'cursor-pointer' : ''}>
          <img
            src={imagePreview || userData.image}
            className="h-28 w-28 rounded-full object-cover"
            alt="Profile"
            onError={(event) => { event.currentTarget.src = assets.profile_pic; }}
          />
        </label>
        {isEdit && (
          <div>
            <label htmlFor="profile-image" className="cursor-pointer font-medium text-primary">Change photo</label>
            <input id="profile-image" type="file" accept="image/*" className="sr-only" onChange={(event) => {
              const image = event.target.files?.[0] || null;
              if (image && image.size > 5 * 1024 * 1024) {
                toast.error('Please choose an image smaller than 5 MB.');
                return;
              }
              setFormData((current) => ({ ...current, image }));
            }} />
            <p className="mt-1 text-xs text-gray-500">JPEG or PNG, up to 5 MB</p>
          </div>
        )}
      </div>

      <div>
        <h1 className="text-2xl font-semibold text-gray-900">
          {isEdit ? 'Edit your profile' : userData.name}
        </h1>
        {!isEdit && <p className="mt-1 text-sm text-gray-500">Keep your contact details up to date.</p>}
      </div>

      <section className="rounded-xl border bg-white p-5">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-gray-500">Contact information</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm text-gray-600">
            Full name
            {isEdit ? (
              <input name="name" value={formData.name} onChange={handleChange} required className="mt-1 w-full rounded border px-3 py-2 text-gray-900" />
            ) : <span className="mt-1 block font-medium text-gray-900">{userData.name}</span>}
          </label>
          <label className="text-sm text-gray-600">
            Email address
            <span className="mt-1 block font-medium text-gray-900">{userData.email}</span>
          </label>
          <label className="text-sm text-gray-600">
            Phone
            {isEdit ? (
              <input name="phone" value={formData.phone} onChange={handleChange} className="mt-1 w-full rounded border px-3 py-2 text-gray-900" />
            ) : <span className="mt-1 block font-medium text-gray-900">{userData.phone || 'Not provided'}</span>}
          </label>
          <label className="text-sm text-gray-600">
            Address line 1
            {isEdit ? (
              <input name="address.line1" value={formData.address.line1 || ''} onChange={handleChange} className="mt-1 w-full rounded border px-3 py-2 text-gray-900" />
            ) : <span className="mt-1 block font-medium text-gray-900">{userData.address.line1 || 'Not provided'}</span>}
          </label>
          <label className="text-sm text-gray-600">
            Address line 2
            {isEdit ? (
              <input name="address.line2" value={formData.address.line2 || ''} onChange={handleChange} className="mt-1 w-full rounded border px-3 py-2 text-gray-900" />
            ) : <span className="mt-1 block font-medium text-gray-900">{userData.address.line2 || 'Not provided'}</span>}
          </label>
        </div>
      </section>

      <section className="rounded-xl border bg-white p-5">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-gray-500">Personal information</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm text-gray-600">
            Gender
            {isEdit ? (
              <select name="gender" value={formData.gender} onChange={handleChange} className="mt-1 w-full rounded border px-3 py-2 text-gray-900">
                <option value="Not Selected">Prefer not to say</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
              </select>
            ) : <span className="mt-1 block font-medium text-gray-900">{userData.gender || 'Not provided'}</span>}
          </label>
          <label className="text-sm text-gray-600">
            Date of birth
            {isEdit ? (
              <input type="date" name="dob" value={formData.dob} onChange={handleChange} className="mt-1 w-full rounded border px-3 py-2 text-gray-900" />
            ) : <span className="mt-1 block font-medium text-gray-900">{userData.dob && userData.dob !== 'Not Selected' ? userData.dob : 'Not provided'}</span>}
          </label>
        </div>
      </section>

      <div className="flex gap-3">
        {isEdit ? (
          <>
            <button type="submit" disabled={saving} className="rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60">
              {saving ? 'Saving…' : 'Save changes'}
            </button>
            <button type="button" disabled={saving} onClick={() => {
              setFormData({
                name: userData.name || '',
                phone: userData.phone || '',
                address: userData.address || emptyAddress,
                gender: userData.gender || 'Not Selected',
                dob: userData.dob === 'Not Selected' ? '' : userData.dob || '',
                image: null,
              });
              setIsEdit(false);
            }} className="rounded-full border px-6 py-2.5 text-sm text-gray-700">
              Discard
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setIsEdit(true)} className="rounded-full border border-primary px-6 py-2.5 text-sm font-medium text-primary hover:bg-indigo-50">
            Edit profile
          </button>
        )}
      </div>
    </form>
  );
};

export default MyProfile;
