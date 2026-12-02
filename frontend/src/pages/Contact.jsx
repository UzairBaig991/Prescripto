import { useContext, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { assets } from '../assets/assets_frontend/assets';
import { AppContext } from '../Context/AppContext';

const Contact = () => {
  const { backendUrl, userProfile } = useContext(AppContext);
  const [name, setName] = useState(userProfile?.name || '');
  const [email, setEmail] = useState(userProfile?.email || '');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSending(true);
    try {
      const { data } = await axios.post(`${backendUrl}/api/user/contact`, {
        name,
        email,
        subject,
        message,
      });
      if (data.success) {
        toast.success(data.message);
        setSubject('');
        setMessage('');
      } else {
        toast.error(data.message || 'Unable to send message.');
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="py-10">
      <div className="text-center text-2xl text-gray-500">
        <p>
          CONTACT <span className="text-gray-800 font-semibold">US</span>
        </p>
        <p className="mt-2 text-sm text-gray-500">
          Have a question about bookings, doctors, or your account? Send us a note.
        </p>
      </div>

      <div className="my-12 grid gap-10 md:grid-cols-2 items-start">
        <div className="flex flex-col gap-6 text-sm">
          <img className="w-full max-w-md rounded-xl object-cover" src={assets.contact_image} alt="Prescripto clinic" />
          <div className="space-y-3 text-gray-600">
            <p className="font-semibold text-base text-gray-800">OUR CLINIC OFFICE</p>
            <p>
              54709 Wilms Station, Suite 350 <br />
              Healthcare District
            </p>
            <p>
              Tel:{' '}
              <a href="tel:+923456745678" className="text-primary hover:underline">
                +92-345-6745678
              </a>
              <br />
              Email:{' '}
              <a href="mailto:support@prescripto.health" className="text-primary hover:underline">
                support@prescripto.health
              </a>
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="rounded-2xl border bg-white p-6 shadow-sm space-y-4 text-sm">
          <h2 className="text-lg font-semibold text-gray-800">Send us a message</h2>
          <div>
            <label className="block font-medium text-gray-700" htmlFor="contact-name">
              Your Name
            </label>
            <input
              id="contact-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Full name"
              className="mt-1 w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none"
            />
          </div>

          <div>
            <label className="block font-medium text-gray-700" htmlFor="contact-email">
              Email Address
            </label>
            <input
              id="contact-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1 w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none"
            />
          </div>

          <div>
            <label className="block font-medium text-gray-700" htmlFor="contact-subject">
              Subject
            </label>
            <input
              id="contact-subject"
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Appointment inquiry, feedback, support…"
              className="mt-1 w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none"
            />
          </div>

          <div>
            <label className="block font-medium text-gray-700" htmlFor="contact-message">
              Message
            </label>
            <textarea
              id="contact-message"
              rows={5}
              required
              maxLength={2000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="How can we help you?"
              className="mt-1 w-full rounded-lg border px-3 py-2 focus:border-primary focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={sending}
            className="w-full rounded-full bg-primary py-3 font-medium text-white hover:bg-blue-700 transition disabled:opacity-60"
          >
            {sending ? 'Sending…' : 'Send Message'}
          </button>
        </form>
      </div>
    </section>
  );
};

export default Contact;
