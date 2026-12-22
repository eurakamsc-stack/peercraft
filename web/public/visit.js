// Counts a visit for the owner page (web/src/visits.js): only when someone arrives from outside
// the site, without cookies or anything about the person. The owner's own browser is not counted.
(function () {
  try {
    if (navigator.webdriver || localStorage.getItem('pc-owner')) return;
    var q = new URLSearchParams(location.search), from = '';
    try { from = document.referrer ? new URL(document.referrer).hostname : ''; } catch (e) {}
    if (from === location.hostname || from.replace(/^www\./, '') === location.hostname.replace(/^www\./, '')) return;
    var nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    if (nav && nav.type !== 'navigate') return;
    fetch('/api/visit', {method: 'POST', keepalive: true, body: JSON.stringify({from: q.get('utm_source') || from, page: location.pathname})}).catch(function () {});
  } catch (e) {}
})();
