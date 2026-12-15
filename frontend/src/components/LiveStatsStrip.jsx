import { useContext, useEffect, useState } from 'react';
import axios from 'axios';
import { AppContext } from '../Context/AppContext';
import CountUp from './CountUp';

const LiveStatsStrip = () => {
  const { backendUrl, doctors } = useContext(AppContext);
  const [stats, setStats] = useState(null);

  useEffect(() => {
    let active = true;
    const loadStats = async () => {
      try {
        const { data } = await axios.get(`${backendUrl}/api/doctor/clinic-stats`);
        if (active && data.success && data.stats) {
          setStats(data.stats);
        }
      } catch {
        // Fallback smoothly to loaded doctors context
      }
    };
    loadStats();
    return () => {
      active = false;
    };
  }, [backendUrl]);

  const totalDoctors = stats?.totalDoctors ?? doctors.length;
  const availableDoctors = stats?.availableDoctors ?? doctors.filter((d) => d.available).length;
  const specialityCount =
    stats?.specialityCount ?? new Set(doctors.map((d) => d.speciality).filter(Boolean)).size;
  const averageRating = stats?.averageRating ?? null;

  if (!totalDoctors) return null;

  const items = [
    { label: 'Verified Specialists', value: <CountUp value={totalDoctors} />, accent: 'text-primary' },
    { label: 'Available for Booking', value: <CountUp value={availableDoctors} />, accent: 'text-emerald-600' },
    { label: 'Medical Specialities', value: <CountUp value={specialityCount} />, accent: 'text-indigo-600' },
    { label: 'Patient Satisfaction', value: averageRating ? <><CountUp value={averageRating} decimals={1} /> / 5 ★</> : 'No reviews yet', accent: 'text-amber-500' },
  ];

  return (
    <section
      aria-label="Live clinic statistics"
      className="fx-stagger mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4"
    >
      {items.map((item) => (
        <div
          key={item.label}
          className="fx-card rounded-2xl border border-gray-200 bg-white px-4 py-4 text-center shadow-sm"
        >
          <p className={`text-xl sm:text-2xl font-bold tracking-tight ${item.accent}`}>
            {item.value}
          </p>
          <p className="mt-0.5 text-xs font-medium text-gray-500">{item.label}</p>
        </div>
      ))}
    </section>
  );
};

export default LiveStatsStrip;
