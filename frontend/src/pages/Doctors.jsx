import { useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AppContext } from '../Context/AppContext';
import getAssetUrl from '../utils/imageUrl';
import { assets } from '../assets/assets_frontend/assets';

const parseExperienceYears = (exp) => {
  const match = String(exp || '').match(/\d+/);
  return match ? Number(match[0]) : 0;
};

const Doctors = () => {
  const { speciality } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { doctors, doctorsLoading, getDoctorsData, currencySymbol, backendUrl, favorites, toggleFavorite, token } = useContext(AppContext);
  const [showFilter, setShowFilter] = useState(false);

  useEffect(() => {
    getDoctorsData();
  }, [getDoctorsData]);
  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') || '');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [maxFee, setMaxFee] = useState('all');
  const [sortBy, setSortBy] = useState('recommended');
  const [compareIds, setCompareIds] = useState([]);
  const [showCompareModal, setShowCompareModal] = useState(false);

  const toggleCompare = (doctorId) => {
    setCompareIds((prev) => {
      if (prev.includes(doctorId)) return prev.filter((id) => id !== doctorId);
      if (prev.length >= 3) return prev;
      return [...prev, doctorId];
    });
  };

  const comparedDoctors = useMemo(
    () => doctors.filter((d) => compareIds.includes(d._id)),
    [compareIds, doctors]
  );

  const specialities = useMemo(
    () => [...new Set(doctors.map((doctor) => doctor.speciality).filter(Boolean))].sort(),
    [doctors]
  );

  const filteredDoctors = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const targetSpeciality = speciality ? decodeURIComponent(speciality).trim().toLowerCase() : '';
    const list = doctors.filter((doctor) => {
      if (targetSpeciality && doctor.speciality?.trim().toLowerCase() !== targetSpeciality) return false;
      if (availableOnly && !doctor.available) return false;
      if (savedOnly && !favorites.includes(String(doctor._id))) return false;
      if (maxFee !== 'all' && Number(doctor.fees || 0) > Number(maxFee)) return false;
      if (!query) return true;
      return [doctor.name, doctor.speciality, doctor.degree, doctor.about].some((val) =>
        val?.toLowerCase().includes(query)
      );
    });

    if (sortBy === 'rating') {
      return [...list].sort((a, b) => (b.rating || 0) - (a.rating || 0) || (b.reviewCount || 0) - (a.reviewCount || 0));
    }
    if (sortBy === 'fee-asc') {
      return [...list].sort((a, b) => (a.fees || 0) - (b.fees || 0));
    }
    if (sortBy === 'fee-desc') {
      return [...list].sort((a, b) => (b.fees || 0) - (a.fees || 0));
    }
    if (sortBy === 'experience') {
      return [...list].sort((a, b) => parseExperienceYears(b.experience) - parseExperienceYears(a.experience));
    }
    return list;
  }, [availableOnly, doctors, favorites, maxFee, savedOnly, searchQuery, sortBy, speciality]);

  const openDoctor = (doctorId) => {
    navigate(`/appointment/${doctorId}`);
    window.scrollTo(0, 0);
  };

  return (
    <section className="py-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-gray-800">Find a doctor</h1>
          <p className="mt-1 text-sm text-gray-500">
            Browse experienced specialists, compare fees and ratings, and book instantly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, speciality, degree…"
            className="w-full sm:w-64 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none"
          />
          <select
            value={maxFee}
            onChange={(e) => setMaxFee(e.target.value)}
            aria-label="Filter by consultation fee"
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700"
          >
            <option value="all">Fee: Any</option>
            <option value="1500">Under {currencySymbol} 1,500</option>
            <option value="3000">Under {currencySymbol} 3,000</option>
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort doctors"
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700"
          >
            <option value="recommended">Sort: Recommended</option>
            <option value="rating">Sort: Highest Rated</option>
            <option value="fee-asc">Fee: Low to High</option>
            <option value="fee-desc">Fee: High to Low</option>
            <option value="experience">Most Experienced</option>
          </select>
          <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              checked={availableOnly}
              onChange={(e) => setAvailableOnly(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            Available only
          </label>
          {token && (
            <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={savedOnly}
                onChange={(e) => setSavedOnly(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              Saved only
            </label>
          )}
        </div>
      </div>

      <div className="mt-6 flex flex-col items-start gap-5 sm:flex-row">
        <button
          type="button"
          className={`rounded border px-4 py-2 text-sm sm:hidden ${showFilter ? 'bg-primary text-white' : 'text-gray-700'}`}
          onClick={() => setShowFilter((visible) => !visible)}
          aria-expanded={showFilter}
        >
          Specialities
        </button>

        <aside className={`${showFilter ? 'flex' : 'hidden'} w-full flex-col gap-2 sm:flex sm:w-56`}>
          <button
            type="button"
            onClick={() => {
              navigate('/doctors');
              setShowFilter(false);
            }}
            className={`rounded border px-4 py-2 text-left text-sm transition ${
              !speciality ? 'border-primary bg-indigo-50 text-gray-900 font-medium' : 'border-gray-300 text-gray-600 hover:bg-gray-50'
            }`}
          >
            All specialities
          </button>
          {specialities.map((item) => (
            <button
              type="button"
              key={item}
              onClick={() => {
                navigate(`/doctors/${encodeURIComponent(item)}`);
                setShowFilter(false);
              }}
              className={`rounded border px-4 py-2 text-left text-sm transition ${
                speciality?.toLowerCase() === item.toLowerCase() ? 'border-primary bg-indigo-50 text-gray-900 font-medium' : 'border-gray-300 text-gray-600 hover:bg-gray-50'
              }`}
            >
              {item}
            </button>
          ))}
        </aside>

        <div className="w-full flex-1">
          {doctorsLoading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((idx) => (
                <div key={idx} className="overflow-hidden rounded-xl border border-gray-200 bg-white animate-pulse">
                  <div className="h-52 w-full bg-gray-200" />
                  <div className="p-4 space-y-2.5">
                    <div className="h-3 w-20 rounded bg-gray-200" />
                    <div className="h-5 w-40 rounded bg-gray-200" />
                    <div className="h-4 w-28 rounded bg-gray-100" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredDoctors.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-300 px-6 py-14 text-center">
              <p className="font-medium text-gray-800">No doctors match your filters</p>
              <p className="mt-1 text-sm text-gray-500">Try clearing your search or choosing another speciality.</p>
              <button
                type="button"
                className="mt-4 text-sm text-primary underline"
                onClick={() => {
                  setSearchQuery('');
                  setAvailableOnly(false);
                  setSortBy('recommended');
                  navigate('/doctors');
                }}
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div key={speciality || 'all'} className="fx-stagger grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredDoctors.map((doctor) => {
                const isSaved = favorites.includes(String(doctor._id));
                return (
                  <div
                    key={doctor._id}
                    onClick={() => openDoctor(doctor._id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openDoctor(doctor._id);
                      }
                    }}
                    className="fx-card relative overflow-hidden rounded-2xl border border-indigo-100 bg-white text-left cursor-pointer"
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFavorite(doctor._id);
                      }}
                      aria-label={isSaved ? 'Remove from saved doctors' : 'Save doctor'}
                      className={`absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 shadow transition hover:scale-105 ${
                        isSaved ? 'text-red-500' : 'text-gray-400 hover:text-red-400'
                      }`}
                    >
                      {isSaved ? '♥' : '♡'}
                    </button>
                    <img
                      className="fx-zoom h-52 w-full bg-indigo-50 object-cover"
                      src={getAssetUrl(doctor.image, backendUrl) || assets.profile_pic}
                      alt={doctor.name}
                      onError={(event) => {
                        event.currentTarget.src = assets.profile_pic;
                      }}
                    />
                    <div className="p-4">
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className={`flex items-center gap-1.5 ${doctor.available ? 'text-green-600' : 'text-gray-500'}`}>
                          <span className={`h-2 w-2 rounded-full ${doctor.available ? 'bg-green-500' : 'bg-gray-400'}`} />
                          {doctor.available ? 'Available' : 'Unavailable'}
                        </span>
                        {doctor.reviewCount > 0 && (
                          <span className="font-medium text-amber-600">
                            ★ {doctor.rating} ({doctor.reviewCount})
                          </span>
                        )}
                      </div>
                      <h2 className="font-semibold text-gray-900">{doctor.name}</h2>
                      <p className="text-sm text-gray-600">{doctor.speciality}</p>
                      <div className="mt-2 flex items-center justify-between text-xs text-gray-500">
                        <span>{doctor.degree} · {doctor.experience}</span>
                        <span className="font-semibold text-gray-800">{currencySymbol} {doctor.fees}</span>
                      </div>
                      <div className="mt-3 pt-2.5 border-t border-gray-100 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleCompare(doctor._id);
                          }}
                          className={`text-xs font-medium transition ${
                            compareIds.includes(doctor._id)
                              ? 'text-primary'
                              : 'text-gray-500 hover:text-primary'
                          }`}
                        >
                          {compareIds.includes(doctor._id) ? '✓ Selected to compare' : '+ Compare'}
                        </button>
                        <span className="text-xs font-medium text-primary">Book →</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Floating Compare Bar (appears only when 2+ doctors selected) */}
      {comparedDoctors.length >= 2 && (
        <div className="fixed bottom-5 left-1/2 z-30 -translate-x-1/2 flex items-center gap-3 rounded-full border border-indigo-200 bg-white px-5 py-2.5 shadow-xl">
          <span className="text-xs font-medium text-gray-700">
            {comparedDoctors.length} doctors selected
          </span>
          <button
            type="button"
            onClick={() => setShowCompareModal(true)}
            className="rounded-full bg-primary px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
          >
            Compare Side-by-Side
          </button>
          <button
            type="button"
            onClick={() => setCompareIds([])}
            className="text-xs text-gray-400 hover:text-gray-600"
          >
            Clear
          </button>
        </div>
      )}

      {/* Side-by-Side Doctor Comparison Modal */}
      {showCompareModal && comparedDoctors.length >= 2 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="w-full max-w-4xl rounded-2xl bg-white p-6 shadow-2xl my-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Compare Specialists</h2>
                <p className="text-xs text-gray-500">Side-by-side comparison of fees, experience, and ratings.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowCompareModal(false)}
                className="rounded-full px-2.5 py-1 text-sm text-gray-500 hover:bg-gray-100"
              >
                ✕
              </button>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {comparedDoctors.map((doc) => {
                const lowestFee = Math.min(...comparedDoctors.map((d) => Number(d.fees) || Infinity));
                const highestRating = Math.max(...comparedDoctors.map((d) => Number(d.rating) || 0));
                return (
                  <div key={doc._id} className="rounded-xl border border-gray-200 p-4 flex flex-col justify-between">
                    <div>
                      <img
                        src={getAssetUrl(doc.image, backendUrl) || assets.profile_pic}
                        alt={doc.name}
                        className="h-36 w-full rounded-lg bg-indigo-50 object-cover object-top"
                        onError={(e) => {
                          e.currentTarget.src = assets.profile_pic;
                        }}
                      />
                      <h3 className="mt-3 font-semibold text-gray-900">{doc.name}</h3>
                      <p className="text-xs text-gray-500">
                        {doc.speciality} · {doc.degree}
                      </p>

                      <dl className="mt-3 space-y-2 text-xs">
                        <div className="flex justify-between">
                          <dt className="text-gray-500">Consultation Fee</dt>
                          <dd className="font-semibold text-gray-900">
                            {currencySymbol} {doc.fees}{' '}
                            {Number(doc.fees) === lowestFee && (
                              <span className="ml-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-700">
                                Lowest
                              </span>
                            )}
                          </dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-gray-500">Experience</dt>
                          <dd className="font-medium text-gray-800">{doc.experience}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-gray-500">Rating</dt>
                          <dd className="font-medium text-amber-600">
                            {doc.reviewCount > 0 ? `★ ${doc.rating} (${doc.reviewCount})` : 'No reviews'}
                            {highestRating > 0 && Number(doc.rating) === highestRating && (
                              <span className="ml-1 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-700">
                                Top Rated
                              </span>
                            )}
                          </dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-gray-500">Status</dt>
                          <dd className={doc.available ? 'text-green-600 font-medium' : 'text-gray-500'}>
                            {doc.available ? 'Available' : 'Unavailable'}
                          </dd>
                        </div>
                      </dl>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setShowCompareModal(false);
                        openDoctor(doc._id);
                      }}
                      className="mt-4 w-full rounded-full bg-primary py-2 text-xs font-medium text-white hover:bg-blue-700"
                    >
                      Book {doc.name}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default Doctors;
