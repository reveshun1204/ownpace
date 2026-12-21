import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { createBookingMeasurement } from '../assets/js/common/booking-analytics.js';

const originalLayer = globalThis.dataLayer;
try {
  globalThis.dataLayer = [];
  const attempt = createBookingMeasurement('book');
  attempt.success('confirmed');
  attempt.success('waitlisted');
  attempt.failure(new Error('must not be sent'));
  assert.deepEqual(globalThis.dataLayer, [{
    event: 'reservation_confirmed', reservation_result: 'confirmed',
    booking_channel: 'line_liff', page_path: '/ownpace/reservation/',
  }], 'only fixed, anonymous fields; one result per operation');
  const waitlist = createBookingMeasurement('book');
  waitlist.success('waitlisted');
  assert.equal(globalThis.dataLayer[1].event, 'reservation_waitlisted');
  const unknown = createBookingMeasurement('book');
  unknown.success('unexpected response with private details');
  assert.equal(globalThis.dataLayer[2].event, 'reservation_result_unknown');
  createBookingMeasurement('cancel').success('confirmed');
  assert.equal(globalThis.dataLayer.length, 3, 'cancel is never a new booking');
} finally {
  if (originalLayer === undefined) delete globalThis.dataLayer;
  else globalThis.dataLayer = originalLayer;
}

// Execute the actual click handler against a fake API/DOM, without calling LINE,
// creating reservations or transmitting test conversions to production GA4.
const source = await readFile(new URL('../assets/js/demo/reservation-member.js', import.meta.url), 'utf8');
const handlerStart = source.indexOf("list.addEventListener('click',async ev=>{");
assert(handlerStart >= 0);
const handlerSource = source.slice(handlerStart, source.lastIndexOf('\n\ninit();'));

function harness({ action = 'book', result = 'confirmed', error, refreshFailures = 0,
  confirmed = true, trackThrows = false, pending } = {}) {
  const observed = { requests: [], results: [], refreshes: 0, renders: 0 };
  const button = { dataset: { action, event: 'synthetic-test-event' }, textContent: '', disabled: false };
  const status = { textContent: '' };
  let click;
  const context = vm.createContext({
    activeName: 'Synthetic member', busy: false, events: [{}], status,
    confirm: () => confirmed,
    list: {
      addEventListener: (_type, callback) => { click = callback; },
      querySelectorAll: () => [button], textContent: '',
    },
    createBookingMeasurement: action => createBookingMeasurement(action, (event, result) => {
      if (trackThrows) throw new Error('Blocked tracking transport');
      observed.results.push({ event, result });
    }),
    api: async (action, fields) => {
      observed.requests.push({ action, fields });
      if (pending) await pending;
      if (error) throw error;
      return { status: result, nickname: 'private', idToken: 'private', reservation_id: 'private' };
    },
    refresh: async () => {
      observed.refreshes++;
      if (observed.refreshes <= refreshFailures) throw new Error('List refresh unavailable');
    },
    render: () => { observed.renders++; },
  });
  vm.runInContext(handlerSource, context);
  return { observed, status, context, click: () => click({ target: { closest: () => button } }) };
}

let h = harness({ refreshFailures: 1 });
await h.click();
assert.deepEqual(h.observed.results, [{ event: 'reservation_confirmed', result: 'confirmed' }]);
assert.equal(h.observed.requests.length, 1, 'a refresh failure must not resubmit a booking');
assert.equal(h.observed.refreshes, 2);
assert.match(h.status.textContent, /処理は完了/);
assert.equal(h.context.busy, false);

h = harness({ result: 'waitlisted' });
await h.click();
assert.deepEqual(h.observed.results, [{ event: 'reservation_waitlisted', result: 'waitlisted' }]);
assert.match(h.status.textContent, /キャンセル待ちに登録/);

for (const [error, event, result] of [
  [{ kind: 'network', message: 'private auth details' }, 'reservation_result_unknown', 'unknown'],
  [{ kind: 'server', status: 503 }, 'reservation_result_unknown', 'unknown'],
  [{ kind: 'server', status: 403 }, 'reservation_error', 'rejected'],
  [{ kind: 'auth', status: 401 }, 'reservation_error', 'authentication'],
]) {
  h = harness({ error, refreshFailures: 2 });
  await h.click();
  assert.deepEqual(h.observed.results, [{ event, result }]);
  assert.equal(h.observed.requests.length, 1, 'failed/unknown writes are never automatically retried');
  assert.equal(h.context.busy, false);
}

h = harness({ trackThrows: true });
await h.click();
assert.equal(h.status.textContent, '参加予約が確定しました', 'tracking must never break a successful booking');
assert.equal(h.observed.refreshes, 1);
assert.equal(h.observed.requests.length, 1);

h = harness({ action: 'cancel', result: 'cancelled' });
await h.click();
assert.equal(h.status.textContent, '予約をキャンセルしました');
assert.deepEqual(h.observed.results, []);

h = harness({ confirmed: false });
await h.click();
assert.equal(h.observed.requests.length, 0);
assert.deepEqual(h.observed.results, []);

let release;
const pending = new Promise(resolve => { release = resolve; });
h = harness({ pending });
const firstClick = h.click();
await h.click();
assert.equal(h.observed.requests.length, 1, 'double click is ignored during the request');
release();
await firstClick;
assert.equal(h.observed.results.length, 1);

const rules = await readFile(new URL('../rules.html', import.meta.url), 'utf8');
assert.match(rules, /href="https:\/\/liff\.line\.me\/2012769580-NXiNF8IB" data-cta="reservation" data-cta-location="rules-first"/,
  'keep the URL matching the existing GTM reservation_click trigger');
const bookingHtml = await readFile(new URL('../reservation/index.html', import.meta.url), 'utf8');
assert.doesNotMatch(bookingHtml, /googletagmanager\.com|gtag\/js/, 'do not silently load public auto-collection on the private booking page');
console.log('OK booking result privacy, once-only outcomes, waitlist/cancel separation, unknown writes, refresh and tracking failure isolation.');
