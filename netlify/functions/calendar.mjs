// The event as a calendar file at a real address. iPhone browsers offer to add it to the calendar from
// there, while a file made inside the page is only downloaded. The details arrive in the address, so
// this repository still holds none of them.
const clean = v => String(v || '').slice(0, 200).replace(/\s+/g, ' ').replace(/([\\;,])/g, '\\$1');

export default async request => {
  const q = new URL(request.url).searchParams, start = q.get('start') || '';
  if (!/^\d{8}T\d{6}$/.test(start)) return new Response('Bad date', { status: 400 });
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//rsvp//HE', 'METHOD:PUBLISH', 'BEGIN:VEVENT', `UID:${start}@batmitzva`,
    'DTSTAMP:' + new Date().toISOString().replace(/[-:]|\.\d+/g, ''), 'DTSTART:' + start,
    'SUMMARY:' + clean(q.get('title')), 'LOCATION:' + clean(q.get('where')), 'END:VEVENT', 'END:VCALENDAR', ''];
  return new Response(lines.join('\r\n'), { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'inline; filename="event.ics"', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' } });
};
export const config = { path: '/calendar.ics' };
