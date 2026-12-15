import { Link } from 'react-router-dom';
import { specialityData } from '../assets/assets_frontend/assets';

const SpecialityMenu = () => (
  <section className="flex flex-col items-center gap-4 py-16 text-gray-800" id="speciality">
    <h2 className="text-3xl font-semibold text-gray-900">
      Find by <span className="fx-text">Speciality</span>
    </h2>
    <p className="max-w-md text-center text-sm text-gray-600">
      Choose a department to see its doctors and their open times for the next 7 days.
    </p>
    <div className="fx-stagger flex w-full gap-4 overflow-x-auto px-1 pb-4 pt-6 sm:flex-wrap sm:justify-center sm:gap-6">
      {specialityData.map((item) => (
        <Link
          key={item.speciality}
          to={`/doctors/${encodeURIComponent(item.speciality)}`}
          className="group flex w-28 shrink-0 flex-col items-center gap-3 text-center text-xs font-medium sm:w-32"
        >
          <span className="fx-tile flex h-24 w-24 items-center justify-center rounded-3xl sm:h-28 sm:w-28">
            <img className="w-16 sm:w-20" src={item.image} alt="" />
          </span>
          <span className="transition group-hover:text-primary">{item.speciality}</span>
        </Link>
      ))}
    </div>
  </section>
);

export default SpecialityMenu;
