import { useContext, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppContext } from '../Context/AppContext';
import getAssetUrl from '../utils/imageUrl';
import { assets } from '../assets/assets_frontend/assets';

const SavedDoctors = () => {
  const navigate = useNavigate();
  const { doctors, favorites, toggleFavorite, token, currencySymbol, backendUrl } = useContext(AppContext);

  const savedList = useMemo(
    () => doctors.filter((doc) => favorites.includes(String(doc._id))),
    [doctors, favorites]
  );

  if (!token) {
    return (
      <section className="py-16 text-center">
        <h1 className="text-2xl font-semibold text-gray-800">Saved Doctors</h1>
        <p className="mt-2 text-sm text-gray-500">Sign in to view and manage your bookmarked doctors.</p>
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="mt-5 rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-white"
        >
          Sign in
        </button>
      </section>
    );
  }

  return (
    <section className="min-h-[55vh] py-8">
      <div className="mb-6 border-b pb-3">
        <h1 className="text-2xl font-semibold text-gray-800">Saved Doctors</h1>
        <p className="mt-1 text-sm text-gray-500">Quick access to your favorite healthcare specialists.</p>
      </div>

      {savedList.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 px-6 py-14 text-center">
          <h2 className="text-lg font-medium text-gray-800">No saved doctors yet</h2>
          <p className="mt-2 text-sm text-gray-500">
            Click the heart icon on any doctor card to bookmark them for quick booking later.
          </p>
          <button
            type="button"
            onClick={() => navigate('/doctors')}
            className="mt-5 rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
          >
            Browse doctors
          </button>
        </div>
      ) : (
        <div className="fx-stagger grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {savedList.map((doctor) => (
            <div
              key={doctor._id}
              className="fx-card overflow-hidden rounded-2xl border border-indigo-100 bg-white shadow-sm flex flex-col"
            >
              <div className="relative">
                <img
                  src={getAssetUrl(doctor.image, backendUrl) || assets.profile_pic}
                  alt={doctor.name}
                  className="h-52 w-full bg-indigo-50 object-cover cursor-pointer"
                  onClick={() => {
                    navigate(`/appointment/${doctor._id}`);
                    window.scrollTo(0, 0);
                  }}
                  onError={(e) => {
                    e.currentTarget.src = assets.profile_pic;
                  }}
                />
                <button
                  type="button"
                  onClick={() => toggleFavorite(doctor._id)}
                  aria-label="Remove from saved doctors"
                  className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-red-500 shadow hover:bg-white"
                >
                  ♥
                </button>
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className={doctor.available ? 'text-green-600' : 'text-gray-500'}>
                      ● {doctor.available ? 'Available' : 'Unavailable'}
                    </span>
                    {doctor.reviewCount > 0 && (
                      <span className="font-medium text-amber-600">
                        ★ {doctor.rating} ({doctor.reviewCount})
                      </span>
                    )}
                  </div>
                  <h2 className="font-semibold text-gray-900">{doctor.name}</h2>
                  <p className="text-sm text-gray-600">
                    {doctor.speciality} · {doctor.degree}
                  </p>
                  <p className="mt-2 text-xs font-medium text-gray-700">
                    Consultation fee: {currencySymbol} {doctor.fees}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigate(`/appointment/${doctor._id}`);
                    window.scrollTo(0, 0);
                  }}
                  className="mt-4 w-full rounded-full bg-primary py-2 text-xs font-medium text-white hover:bg-blue-700"
                >
                  Book Appointment
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

export default SavedDoctors;
