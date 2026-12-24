const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export function guestSlots(event, now = Date.now()) {
  if (!event || !['open', 'closed'].includes(event.status) || !Number.isFinite(Date.parse(event.ends_at)) || Date.parse(event.ends_at) <= now) return 0;
  if (!Number.isSafeInteger(event.capacity) || event.capacity < 1 || !Array.isArray(event.reservations)) return 0;
  if (event.reservations.some(r => r.status === 'waitlisted')) return 0;
  return Math.max(0, event.capacity - event.reservations.filter(r => r.status === 'confirmed').length);
}

export function guestCount(value) {
  if (!['number', 'string'].includes(typeof value) || (typeof value === 'string' && !/^[1-9]\d{0,2}$/.test(value))) throw Error('追加人数を1〜100人で選択してください。');
  const count = Number(value);
  if (!Number.isSafeInteger(count) || count < 1 || count > 100) throw Error('追加人数を1〜100人で選択してください。');
  return count;
}

// Reusing the same request ID lets an explicit retry recover an uncertain result
// without making another batch. Nothing is retried automatically.
export function createGuestBooking(api, eventId, requestId = crypto.randomUUID()) {
  if (!uuid(eventId) || !uuid(requestId)) throw Error('開催情報を確認できません。最新情報に更新してください。');
  let chosenCount = null, inFlight = null, completed = null;
  return async value => {
    const count = guestCount(value);
    if (chosenCount !== null && count !== chosenCount) throw Error('結果の確認中は人数を変更できません。一度閉じて参加予定を確認してください。');
    if (completed) return completed;
    if (inFlight) return inFlight;
    chosenCount = count;
    inFlight = (async () => {
      const data = await api('admin_add_guests', {eventId, count, requestId});
      if (!Array.isArray(data.guests) || data.guests.length !== count || data.guests.some(g => !uuid(g.member_id) || typeof g.nickname !== 'string' || !g.nickname.trim())) {
        throw Error('追加結果を確認できません。同じ人数でもう一度確認してください。');
      }
      completed = data;
      return data;
    })();
    try { return await inFlight; } finally { inFlight = null; }
  };
}
