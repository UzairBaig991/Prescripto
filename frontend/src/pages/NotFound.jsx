import { Link } from 'react-router-dom';

const NotFound = () => {
  return (
    <section className="py-24 text-center">
      <p className="text-sm font-semibold uppercase tracking-widest text-primary">404</p>
      <h1 className="mt-2 text-3xl font-semibold text-gray-900">Page not found</h1>
      <p className="mt-2 text-sm text-gray-500">
        The page you are looking for does not exist or may have been moved.
      </p>
      <div className="mt-6 flex justify-center gap-3">
        <Link
          to="/"
          className="rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
        >
          Go Home
        </Link>
        <Link
          to="/doctors"
          className="rounded-full border border-gray-300 px-6 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          Browse Doctors
        </Link>
      </div>
    </section>
  );
};

export default NotFound;
