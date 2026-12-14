import { Link } from 'react-router-dom';
import { assets } from '../assets/assets_frontend/assets';

const Footer = () => {
  const scrollTop = () => window.scrollTo(0, 0);

  return (
    <footer className="md:mx-10">
      <div className="flex flex-col sm:grid grid-cols-[3fr_1fr_1fr] gap-14 my-10 mt-28 text-sm">
        <div>
          <img className="mb-5 w-40" src={assets.logo} alt="Prescripto" />
          <p className="w-full md:w-2/3 text-gray-600 leading-6">
            Prescripto connects patients with verified specialists for effortless appointment
            scheduling, digital prescriptions, and personal health profile management — all in one
            secure healthcare platform.
          </p>
        </div>

        <div>
          <p className="text-base font-semibold text-gray-800 mb-4">COMPANY</p>
          <ul className="flex flex-col gap-2 text-gray-600">
            <li>
              <Link to="/" onClick={scrollTop} className="hover:text-primary">
                Home
              </Link>
            </li>
            <li>
              <Link to="/doctors" onClick={scrollTop} className="hover:text-primary">
                Find Doctors
              </Link>
            </li>
            <li>
              <Link to="/health-tools" onClick={scrollTop} className="hover:text-primary">
                Health Tools
              </Link>
            </li>
            <li>
              <Link to="/about" onClick={scrollTop} className="hover:text-primary">
                About Us
              </Link>
            </li>
            <li>
              <Link to="/contact" onClick={scrollTop} className="hover:text-primary">
                Contact & Support
              </Link>
            </li>
            <li>
              <Link to="/verify" onClick={scrollTop} className="hover:text-primary">
                Verify a Receipt / Rx
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <p className="text-base font-semibold text-gray-800 mb-4">GET IN TOUCH</p>
          <ul className="flex flex-col gap-2 text-gray-600">
            <li>
              <a href="tel:+923456745678" className="hover:text-primary">
                +92-345-6745678
              </a>
            </li>
            <li>
              <a href="mailto:support@prescripto.health" className="hover:text-primary">
                support@prescripto.health
              </a>
            </li>
            <li className="text-xs text-gray-500 mt-1">Mon – Sat: 9:00 AM – 7:00 PM</li>
          </ul>
        </div>
      </div>

      <div>
        <hr />
        <p className="py-5 text-xs text-gray-500 text-center">
          © {new Date().getFullYear()} Prescripto Healthcare. All Rights Reserved.
        </p>
      </div>
    </footer>
  );
};

export default Footer;
