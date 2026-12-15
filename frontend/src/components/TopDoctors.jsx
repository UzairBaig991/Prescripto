import { useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppContext } from '../Context/AppContext';
import getAssetUrl from '../utils/imageUrl';
import { assets } from '../assets/assets_frontend/assets';

const TopDoctors = () => {
  const navigate = useNavigate();
  const { doctors, doctorsLoading, getDoctorsData, currencySymbol, backendUrl = 'http://localhost:4000' } = useContext(AppContext);

  return (
    <div className="flex flex-col items-center gap-4 my-16 text-gray-900 md:mx-10">
      <h2 className="text-3xl font-semibold">Top <span className="fx-text">Doctors</span> to Book</h2>
      <p className="sm:w-1/3 text-center text-sm text-gray-600">
        Simply browse through our extensive list of trusted doctors.
      </p>
      {doctorsLoading ? (
        <div className="w-full grid grid-cols-auto gap-4 pt-5 px-3 sm:px-0">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-64 rounded-xl border bg-gray-100 animate-pulse" />
          ))}
        </div>
      ) : doctors.length === 0 ? (
        <div className="my-6 rounded-xl border border-dashed border-gray-300 px-8 py-10 text-center">
          <p className="text-sm text-gray-600">No doctors available yet.</p>
          <button
            type="button"
            onClick={getDoctorsData}
            className="mt-3 text-sm font-medium text-primary hover:underline"
          >
            Refresh doctors
          </button>
        </div>
      ) : (
        <div className="fx-stagger w-full grid grid-cols-auto gap-4 pt-5 gap-y-6 px-3 sm:px-0">
          {doctors.slice(0, 10).map((item) => (
          <div
            onClick={() => {
              navigate(`/appointment/${item._id}`);
              window.scrollTo(0, 0);
            }}
            role="link"
            tabIndex={0}
            onKeyDown={(event) => {
              if (event.key === 'Enter') navigate(`/appointment/${item._id}`);
            }}
            className="fx-card border border-indigo-200 rounded-2xl overflow-hidden cursor-pointer group bg-white"
            key={item._id}
          >
            <div className="relative w-full h-48 overflow-hidden">
              <div className="absolute inset-0 bg-indigo-50 group-hover:bg-primary transition-all duration-500" />
              <img
                className="fx-zoom relative w-full h-48 object-cover"
                src={getAssetUrl(item.image, backendUrl) || assets.profile_pic}
                alt={item.name}
                onError={(event) => {
                  event.currentTarget.src = assets.profile_pic;
                }}
              />
            </div>
            <div className="p-4">
              <div className="flex items-center justify-between text-xs mb-1">
                <span className={`flex items-center gap-1.5 ${item.available ? 'text-green-600' : 'text-gray-500'}`}>
                  <span className={`w-2 h-2 rounded-full ${item.available ? 'bg-green-500' : 'bg-gray-400'}`} />
                  {item.available ? 'Available' : 'Unavailable'}
                </span>
                {item.reviewCount > 0 && (
                  <span className="font-medium text-amber-600">
                    ★ {item.rating} ({item.reviewCount})
                  </span>
                )}
              </div>
              <p className="text-neutral-800 text-base font-semibold">{item.name}</p>
              <p className="text-zinc-600 text-xs">{item.speciality}</p>
              {item.fees !== undefined && (
                <p className="mt-2 text-xs font-medium text-gray-700">
                  {currencySymbol} {item.fees}
                </p>
              )}
            </div>
          </div>
          ))}
        </div>
      )}
      <button
        type="button"
        onClick={() => {
          navigate('/doctors');
          window.scrollTo(0, 0);
        }}
        className="bg-primary text-white px-10 py-3 rounded-full mt-10 font-medium"
      >
        View all doctors
      </button>
    </div>
  );
};

export default TopDoctors;
