// The booking page deliberately does not load the public-page GTM container.
// These allowlisted events are a local dataLayer interface; a reviewed analytics
// transport must be connected separately before they can appear in GA4.
function queueResult(event, result) {
  globalThis.dataLayer ||= [];
  globalThis.dataLayer.push({
    event,
    reservation_result: result,
    booking_channel: 'line_liff',
    page_path: '/ownpace/reservation/',
  });
}

// One outcome per submitted action. Never pass a response, error message,
// nickname, member ID, event ID, URL query or LINE token to the transport.
export function createBookingMeasurement(action, send = queueResult) {
  let reported = false;
  function report(event, result) {
    if (action !== 'book' || reported) return;
    reported = true;
    // Tracking failures must never change a booking or its displayed result.
    try { send(event, result); } catch { /* Analytics is optional. */ }
  }
  return {
    success(status) {
      if (status === 'confirmed') report('reservation_confirmed', 'confirmed');
      else if (status === 'waitlisted') report('reservation_waitlisted', 'waitlisted');
      else report('reservation_result_unknown', 'unknown');
    },
    failure(error) {
      if (error?.kind === 'auth') report('reservation_error', 'authentication');
      else if (error?.kind === 'server' && error.status >= 400 && error.status < 500)
        report('reservation_error', 'rejected');
      else report('reservation_result_unknown', 'unknown');
    },
  };
}
