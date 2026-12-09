import { useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import {
  buildClinicSupportWhatsAppUrl,
  formatDisplayPhone,
  getClinicWhatsAppNumber,
  normalizeWhatsAppPhone,
} from '../utils/whatsapp';

const quickTopics = [
  'Hi, I need help booking an appointment with a specialist.',
  'Hi, I would like to reschedule or confirm my upcoming visit.',
  'Hi, can you share clinic timings and consultation fees?',
];

const WhatsAppWidget = () => {
  const clinicNumber = getClinicWhatsAppNumber();
  const [open, setOpen] = useState(false);
  const [recipientPhone, setRecipientPhone] = useState(clinicNumber ? formatDisplayPhone(clinicNumber) : '');
  const [customMessage, setCustomMessage] = useState('');
  const [showScrollTop, setShowScrollTop] = useState(false);
  const containerRef = useRef(null);

  const normalizedRecipient = normalizeWhatsAppPhone(recipientPhone);

  useEffect(() => {
    const onScroll = () => setShowScrollTop(window.scrollY > 420);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Close calmly on Escape or clicking outside
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, [open]);

  const openWhatsApp = (text) => {
    if (recipientPhone.trim() && !normalizedRecipient) {
      toast.error('Please enter a valid WhatsApp number (e.g. 0300-1234567) or leave it blank to pick a contact.');
      return;
    }
    const url = buildClinicSupportWhatsAppUrl(text, normalizedRecipient);
    window.open(url, '_blank', 'noopener,noreferrer');
    setOpen(false);
    setCustomMessage('');
  };

  return (
    <div ref={containerRef} className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2.5">
      {open && (
        <div
          role="dialog"
          aria-label="WhatsApp Messaging"
          className="w-80 max-w-[calc(100vw-2.5rem)] overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl"
        >
          <div className="flex items-center justify-between bg-[#075E54] px-4 py-3 text-white">
            <div>
              <p className="text-sm font-semibold">Prescripto WhatsApp</p>
              <p className="text-[11px] text-emerald-100">
                {normalizedRecipient
                  ? `Sending to +${normalizedRecipient}`
                  : 'Leave number blank to pick any contact'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close WhatsApp dialog"
              className="rounded-full px-2 py-0.5 text-sm text-emerald-100 hover:bg-white/10"
            >
              ✕
            </button>
          </div>

          <div className="p-3.5 space-y-2.5">
            <div>
              <label htmlFor="wa-recipient" className="block text-[11px] font-medium text-gray-600">
                Recipient WhatsApp Number (optional)
              </label>
              <input
                id="wa-recipient"
                type="tel"
                value={recipientPhone}
                onChange={(e) => setRecipientPhone(e.target.value)}
                placeholder="e.g. 0300-1234567 (or leave blank)"
                className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <p className="text-xs text-gray-500">Pick a quick message or write your own:</p>
            <div className="flex flex-col gap-1.5">
              {quickTopics.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  onClick={() => openWhatsApp(topic)}
                  className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-left text-xs text-gray-700 transition hover:border-emerald-400 hover:bg-emerald-50"
                >
                  {topic}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                openWhatsApp(customMessage.trim());
              }}
              className="flex gap-1.5 pt-1"
            >
              <input
                type="text"
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                placeholder="Type your message…"
                className="flex-1 rounded-lg border border-gray-200 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#25D366] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1ebe5d] transition"
              >
                Send
              </button>
            </form>
          </div>
        </div>
      )}

      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Scroll to top"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-600 shadow-md transition hover:border-primary hover:text-primary"
        >
          ↑
        </button>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Open WhatsApp messaging"
        className="flex items-center gap-2 rounded-full bg-[#25D366] px-4 py-2.5 text-sm font-medium text-white shadow-lg transition hover:bg-[#1ebe5d]"
      >
        <svg className="h-5 w-5 fill-current" viewBox="0 0 32 32" aria-hidden="true">
          <path d="M16.04 3C8.86 3 3.04 8.82 3.04 16c0 2.29.6 4.53 1.74 6.5L3 29l6.67-1.75A12.93 12.93 0 0016.04 29C23.22 29 29.04 23.18 29.04 16S23.22 3 16.04 3zm0 23.62c-2.01 0-3.98-.54-5.7-1.56l-.41-.24-3.96 1.04 1.06-3.86-.27-.4A10.58 10.58 0 015.42 16c0-5.86 4.77-10.62 10.62-10.62 5.86 0 10.62 4.76 10.62 10.62 0 5.86-4.76 10.62-10.62 10.62zm5.82-7.95c-.32-.16-1.88-.93-2.17-1.03-.29-.11-.5-.16-.71.16-.21.32-.82 1.03-1 1.24-.18.21-.37.24-.69.08-.32-.16-1.35-.5-2.57-1.59-.95-.85-1.59-1.9-1.78-2.22-.18-.32-.02-.49.14-.65.14-.14.32-.37.48-.56.16-.18.21-.32.32-.53.11-.21.05-.4-.03-.56-.08-.16-.71-1.72-.98-2.36-.26-.62-.52-.54-.71-.55h-.61c-.21 0-.56.08-.85.4-.29.32-1.11 1.09-1.11 2.65 0 1.56 1.14 3.07 1.3 3.28.16.21 2.24 3.42 5.43 4.8.76.33 1.35.52 1.81.67.76.24 1.45.21 2 .13.61-.09 1.88-.77 2.14-1.51.26-.74.26-1.38.18-1.51-.08-.13-.29-.21-.61-.37z" />
        </svg>
        <span className="hidden sm:inline">WhatsApp</span>
      </button>
    </div>
  );
};

export default WhatsAppWidget;
