import { useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppContext } from '../Context/AppContext';
import getAssetUrl from '../utils/imageUrl';
import { assets } from '../assets/assets_frontend/assets';

const TopDoctors = () => {
  const navigate = useNavigate();
  const { doctors, currencySymbol, backendUrl = 'http://localhost:4000' } = useContext(AppContext);

  return (
    <div className="flex flex-col items-center gap-4 my-16 text-gray-900 md:mx-10">
      <h1 className="text-3xl font-medium">Top Doctors to Book</h1>
      <p className="sm:w-1/3 text-center text-sm text-gray-600">
        Simply browse through our extensive list of trusted doctors.
      </p>
      <div className="w-full grid grid-cols-auto gap-4 pt-5 gap-y-6 px-3 sm:px-0">
        {doctors.slice(0, 10).map((item) => (
          <div
            onClick={() => {
              navigate(`/appointment/${item._id}`);
              window.scrollTo(0, 0);
            }}
            className="border border-indigo-200 rounded-xl overflow-hidden cursor-pointer group hover:-translate-y-1 transition-all duration-300 bg-white"
            key={item._id}
          >
            <div className="relative w-full h-48">
              <div className="absolute inset-0 bg-indigo-50 group-hover:bg-primary transition-all duration-500" />
              <img
                className="relative w-full h-48 object-cover"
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
      <button
        type="button"
        onClick={() => {
          navigate('/doctors');
          window.scrollTo(0, 0);
        }}
        className="bg-blue-50 text-gray-700 px-12 py-3 rounded-full mt-10 hover:bg-blue-100 transition"
      >
        more
      </button>
    </div>
  );
};

export default TopDoctors;
