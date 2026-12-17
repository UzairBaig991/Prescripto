import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStaffApi } from '../utils/useFinanceApi';
import { waitingBoard } from '../utils/queue';

const REFRESH_MS = 5000;

const announce = ({ tokenNo, doctorName }) => {
  if (!window.speechSynthesis) return;
  const message = new SpeechSynthesisUtterance(`Token ${tokenNo}, please go to ${doctorName.replace(/^Dr\.?\s/i, 'Doctor ')}`);
  message.rate = 0.9;
  window.speechSynthesis.speak(message);
};

/** For a TV in the waiting room. Shows token numbers only, never a patient's name. */
const WaitingRoom = () => {
  const api = useStaffApi('frontdesk');
  const [visits, setVisits] = useState(null);
  const [offline, setOffline] = useState(false);
  const [sound, setSound] = useState(false);
  const [now, setNow] = useState(() => new Date());
  // Who has already been called out. Null until the first load, so old calls stay quiet.
  const called = useRef(null);
  const soundOn = useRef(false);
  useEffect(() => {
    soundOn.current = sound;
  }, [sound]);

  useEffect(() => {
    let active = true;
    const load = () => {
      setNow(new Date());
      return api
        .get('/queue')
        .then((data) => {
          if (!active) return;
          setOffline(false);
          setVisits(data.visits);
          const calls = data.visits.filter((visit) => visit.calledAt && visit.tokenNo);
          const keys = new Set(calls.map((visit) => `${visit._id}${visit.calledAt}`));
          if (called.current && soundOn.current) {
            calls.filter((visit) => visit.queueStatus === 'with_doctor' && !visit.isCompleted && !called.current.has(`${visit._id}${visit.calledAt}`)).forEach(announce);
          }
          called.current = keys;
        })
        .catch(() => active && setOffline(true));
    };
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      active = false;
      clearInterval(timer);
      window.speechSynthesis?.cancel();
    };
  }, [api]);

  const board = useMemo(() => waitingBoard(visits || []), [visits]);

  return (
    <main data-waiting-room className="fixed inset-0 z-40 flex flex-col overflow-y-auto p-6 sm:p-10" style={{ background: '#0b1026', color: '#f5f7ff' }}>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold sm:text-4xl">Now serving</h1>
        <p className="text-3xl font-semibold tabular-nums sm:text-4xl">{now.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</p>
      </header>
      {offline && <p role="alert" className="mt-4 text-xl" style={{ color: '#ffd27a' }}>Connection lost. Please ask at the front desk.</p>}
      {visits && board.length === 0 ? (
        <p className="m-auto text-2xl" style={{ color: '#b9c2ea' }}>Nobody is waiting right now.</p>
      ) : (
        <ul className="mt-8 grid gap-6 lg:grid-cols-2">
          {board.map((row) => (
            <li key={row.docId} className="rounded-3xl p-6 sm:p-8" style={{ background: '#161d42' }}>
              <p className="break-words text-2xl font-medium">{row.doctorName}</p>
              <p className="my-2 text-8xl font-bold leading-none tabular-nums sm:text-9xl" style={{ color: row.serving.length ? '#7ef0c5' : '#7f8ac0' }}>{row.serving.join(', ') || '–'}</p>
              <p className="text-2xl" style={{ color: '#cdd5f7' }}>{row.next.length ? `Next: ${row.next.join(', ')}` : 'No one else is waiting'}</p>
            </li>
          ))}
        </ul>
      )}
      <footer className="mt-auto flex flex-wrap gap-3 pt-8 text-sm" style={{ color: '#b9c2ea' }}>
        <button type="button" aria-pressed={sound} onClick={() => { if (!sound) window.speechSynthesis?.speak(new SpeechSynthesisUtterance('Voice calls are on')); setSound(!sound); }} className="rounded-full border px-4 py-2" style={{ borderColor: '#4a5596' }}>
          {sound ? 'Turn voice off' : 'Turn voice on'}
        </button>
        <button type="button" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())} className="rounded-full border px-4 py-2" style={{ borderColor: '#4a5596' }}>Full screen</button>
        <Link to="/front-desk" className="rounded-full border px-4 py-2" style={{ borderColor: '#4a5596' }}>Back to Front Desk</Link>
      </footer>
    </main>
  );
};

export default WaitingRoom;
