export function nextArchiveDelay(events, now = Date.now()) {
  const ends = events.filter(e => e.status !== 'cancelled').map(e => Date.parse(e.ends_at)).filter(Number.isFinite);
  return ends.length ? Math.min(60000, Math.max(1000, Math.min(...ends) - now + 500)) : 60000;
}

// The API already separates upcoming/past by ends_at. Refresh at the deadline
// (and at most once a minute otherwise), without interrupting forms or dialogs.
export function createArchiveRefresh({getEvents, enabled, canRefresh, refresh, now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout}) {
  let timer = null, stopped = false;
  function sync() {
    if (timer !== null) clearTimer(timer);
    timer = null;
    if (!stopped && enabled()) timer = setTimer(tick, nextArchiveDelay(getEvents(), now()));
  }
  async function tick() {
    timer = null;
    if (stopped || !enabled()) return;
    if (!canRefresh()) { timer = setTimer(tick, 1000); return; }
    try { await refresh(); } finally { sync(); }
  }
  return {sync, stop() { stopped = true; if (timer !== null) clearTimer(timer); timer = null; }};
}
