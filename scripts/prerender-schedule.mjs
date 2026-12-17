import { bookingUrl, escapeHtml, featuredGame, fetchPublicEvents, normalizeEvents } from '../assets/js/public/events.js';

// Use the same anonymous, public-only API as the interactive schedule.
export async function loadPublicSchedule(fetchEvents = fetchPublicEvents) {
  try { return { events: await fetchEvents(), checkedAt: new Date().toISOString() }; }
  catch { return null; }
}

const dates = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' });
const times = new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const checked = new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

function card(event) {
  const start = new Date(event.starts_at), end = new Date(event.ends_at);
  const d = Object.fromEntries(dates.formatToParts(start).map(part => [part.type, part.value]));
  return `<div class="game-line" data-schedule-snapshot><p class="game-date"><time datetime="${start.toISOString()}">${d.year}.${d.month}.${d.day}</time><small>${d.weekday.toUpperCase()}</small></p><span class="game-badge">公開日程</span></div><p class="game-time">${times.format(start)} — ${times.format(end)}</p><p class="game-venue">${escapeHtml(event.venue)}</p><dl class="game-meta"><div><dt>参加費 / 1回</dt><dd>${event.fee.toLocaleString('ja-JP')}円</dd></div><div><dt>定員</dt><dd>${event.capacity}名</dd></div></dl>`;
}

export function prerenderSchedule(html, page, snapshot, now = Date.now()) {
  if (!['home', 'schedule'].includes(page) || !snapshot) return html;
  if (!Number.isFinite(Date.parse(snapshot.checkedAt))) throw new Error('Invalid schedule check time');
  const events = normalizeEvents(snapshot.events, now);
  const chosen = page === 'home' ? [featuredGame(events)].filter(Boolean) : events;
  const cards = chosen.length
    ? chosen.map(event => page === 'home' ? card(event) : `<article class="game-card">${card(event)}</article>`).join('')
    : '<p class="game-empty" data-schedule-snapshot>掲載確認時点で、次回開催日程は調整中です。</p>';
  // Do not publish a snapshot of remaining seats or promise that booking is open.
  const note = `<p class="game-status">掲載内容の確認：<time datetime="${new Date(snapshot.checkedAt).toISOString()}">${checked.format(new Date(snapshot.checkedAt))} JST</time>。最新の開催・受付状況はLINEでご確認ください。</p><div class="button-row"><a class="button button--solid" href="${bookingUrl}" data-cta="reservation">LINEで最新情報を確認する</a>${page === 'home' ? '<a class="text-link" href="schedule.html#upcoming">開催日程を見る</a>' : ''}</div>`;
  const marker = /<!-- public-schedule:start -->[\s\S]*?<!-- public-schedule:end -->/;
  if (!marker.test(html)) throw new Error(`${page}: public schedule marker missing`);
  return html.replace(marker, () => `<!-- public-schedule:start -->${cards}${note}<!-- public-schedule:end -->`)
    .replace(/(id="(?:next-game-card|public-games)"[^>]*aria-busy=")true(")/, '$1false$2');
}
