import test from 'node:test';
import assert from 'node:assert/strict';
import calendar from '../netlify/functions/calendar.mjs';

const get = q => calendar(new Request('https://example.com/calendar.ics?' + new URLSearchParams(q)));
test('the calendar file carries the event and cannot be given extra lines', async () => {
  const r = await get({ start: '20270128T183000', title: 'בת מצווה', where: 'אולם, קיבוץ\r\nATTENDEE:x' }), body = await r.text();
  assert.match(r.headers.get('content-type'), /^text\/calendar/);
  assert.ok(body.includes('DTSTART:20270128T183000\r\n') && body.includes('SUMMARY:בת מצווה\r\n'));
  assert.ok(body.includes('LOCATION:אולם\\, קיבוץ ATTENDEE:x\r\n'));
  assert.equal((await get({ start: 'x' })).status, 400);
});
