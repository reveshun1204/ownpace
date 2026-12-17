import { initSection } from '../../../common/reveal.js';
import { bookingUrl, fetchPublicEvents, hasSpace, eventCard } from '../../../public/events.js';
export default function init() {
  initSection('booking');
  const list = document.getElementById('public-games');
  if (!list) return;
  const tools = document.querySelector('.game-tools');
  const filter = document.getElementById('available-only');
  const count = document.getElementById('game-count');
  let events = [];
  function render() {
    const visible = filter.checked ? events.filter(hasSpace) : events;
    count.textContent = visible.length + ' / ' + events.length + ' 件';
    tools.hidden = !events.length;
    if (visible.length) {
      list.innerHTML = visible.map(e =>
        `<article class="game-card">${eventCard(e,{scheduleLink:false})}</article>`
      ).join('');
    } else {
      list.innerHTML = events.length
        ? '<p class="game-empty">空きのある回はありません。<button class="show-games" type="button" data-show-all>全日程を見る</button></p>'
        : '<p class="game-empty" role="status">次回開催日程は調整中です。</p>';
    }
  }
  filter.addEventListener('change', render);
  list.addEventListener('click', event => {
    if (event.target.closest('[data-show-all]')) {
      filter.checked = false;
      render();
      filter.focus();
    }
  });
  let loading = false;
  async function refresh() {
    if (loading) return;
    loading = true; list.setAttribute('aria-busy','true');
    filter.disabled = true;
    if (!events.length) list.innerHTML = '<p class="game-empty" role="status">開催日程を取得しています。</p>';
    try {
      events = await fetchPublicEvents();
      render();
    } catch {
      events = [];
      tools.hidden = true;
      list.innerHTML = `<p class="game-empty" role="status">日程を読み込めませんでした。再取得するか、<a href="${bookingUrl}">LINEで最新の開催日程を確認してください。</a></p><button type="button" class="button" data-events-retry>再取得する</button>`;
    } finally {
      filter.disabled = false;
      loading = false;
      list.setAttribute('aria-busy','false');
    }
  }
  list.addEventListener('click',e=>{if(e.target.closest('[data-events-retry]'))refresh();});
  addEventListener('pageshow',e=>{if(e.persisted)refresh();});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState === 'visible')refresh();});
  refresh();
}
