const toCalendarDateStrings = (slotDate, slotTime) => {
  if (!slotDate || !slotTime) return null;
  const [year, month, day] = slotDate.split('-').map(Number);
  const [hour, minute] = slotTime.split(':').map(Number);
  if (!year || !month || !day || Number.isNaN(hour) || Number.isNaN(minute)) return null;

  const start = new Date(year, month - 1, day, hour, minute, 0);
  const end = new Date(start.getTime() + 30 * 60 * 1000);

  const fmt = (d) =>
    `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}T${String(
      d.getHours()
    ).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}00`;

  return { startStr: fmt(start), endStr: fmt(end) };
};

export const buildGoogleCalendarUrl = (appointment) => {
  const times = toCalendarDateStrings(appointment?.slotDate, appointment?.slotTime);
  if (!times) return '#';

  const doctorName = appointment?.docData?.name || 'Doctor';
  const speciality = appointment?.docData?.speciality || 'Consultation';
  const title = `Appointment with ${doctorName} (${speciality})`;
  const details = [
    'Booked via Prescripto Healthcare',
    appointment?.reason ? `Reason: ${appointment.reason}` : '',
  ]
    .filter(Boolean)
    .join('\n');
  const location = [appointment?.docData?.address?.line1, appointment?.docData?.address?.line2]
    .filter(Boolean)
    .join(', ');

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${times.startStr}/${times.endStr}`,
    details,
    location,
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
};

export const downloadAppointmentIcs = (appointment) => {
  const times = toCalendarDateStrings(appointment?.slotDate, appointment?.slotTime);
  if (!times) return;

  const doctorName = appointment?.docData?.name || 'Doctor';
  const speciality = appointment?.docData?.speciality || 'Consultation';
  const location = [appointment?.docData?.address?.line1, appointment?.docData?.address?.line2]
    .filter(Boolean)
    .join(', ');

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Prescripto//Appointment//EN',
    'BEGIN:VEVENT',
    `UID:${appointment._id || Date.now()}@prescripto`,
    `DTSTART:${times.startStr}`,
    `DTEND:${times.endStr}`,
    `SUMMARY:Appointment with ${doctorName} (${speciality})`,
    `DESCRIPTION:${(appointment?.reason || 'Medical consultation booked via Prescripto').replace(/\n/g, '\\n')}`,
    location ? `LOCATION:${location}` : '',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `prescripto-${appointment.slotDate}-${doctorName.replace(/\s+/g, '-').toLowerCase()}.ics`;
  link.click();
  URL.revokeObjectURL(url);
};
