import { useContext, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { assets } from '../assets/assets_frontend/assets';
import { AppContext } from '../Context/AppContext';
import { buildClinicSupportWhatsAppUrl } from '../utils/whatsapp';

const faqs = [
  {
    q: 'How do I reschedule or cancel an appointment?',
    a: 'Open My Appointments from your profile menu, choose the upcoming visit, and click Reschedule to pick another live time slot or Cancel to release your booking.',
  },
  {
    q: 'When and how do I pay the consultation fee?',
    a: 'Consultation fees are paid directly at the clinic reception during your visit. Your appointment card clearly shows the exact fee in advance.',
  },
  {
    q: 'Where can I view my digital prescription?',
    a: 'Once your doctor marks the visit as completed and saves your prescription, a View Prescription button appears in My Appointments where you can read, print, or share it via WhatsApp.',
  },
  {
    q: 'Can I chat with clinic support on WhatsApp?',
    a: 'Yes! Click the WhatsApp button on this page or the compact WhatsApp pill in the bottom-right corner to message our support desk directly.',
  },
];

const Contact = () => {
  const { backendUrl, userProfile } = useContext(AppContext);
  const [name, setName] = useState(userProfile?.name || '');
  const [email, setEmail] = useState(userProfile?.email || '');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [openFaq, setOpenFaq] = useState(0);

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
        <h1 className="text-3xl font-semibold text-gray-900">
          Contact <span className="fx-text">Us</span>
        </h1>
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
            <a
              href={buildClinicSupportWhatsAppUrl('Hello Prescripto Support, I have a question regarding an appointment.')}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-2 rounded-full bg-[#25D366] px-5 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-[#1ebe5d]"
            >
              Chat on WhatsApp
            </a>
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

      {/* Frequently Asked Questions */}
      <div className="mt-14 max-w-3xl mx-auto">
        <h2 className="text-xl font-semibold text-gray-900 text-center">Frequently Asked Questions</h2>
        <div className="mt-6 space-y-3">
          {faqs.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="rounded-xl border border-gray-200 bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-medium text-gray-900 hover:bg-gray-50"
                >
                  <span>{item.q}</span>
                  <span className="ml-4 text-gray-400">{isOpen ? '−' : '+'}</span>
                </button>
                {isOpen && (
                  <p className="border-t border-gray-100 px-5 py-3.5 text-sm leading-6 text-gray-600">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default Contact;
