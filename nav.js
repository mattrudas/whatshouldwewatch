/* Page-to-page loading.
   1. A thin silver bar runs across the top while the next page loads. It waits 150ms before showing,
      so quick loads never flash it.
   2. Chrome and Edge fetch a page ahead of time when a link is hovered or pressed, so most clicks land
      almost instantly. Other browsers ignore this and still get the bar. */
(function () {
  if (window.__nav) return; window.__nav = 1;

  var css = document.createElement('style');
  css.textContent =
    '#navbar{position:fixed;top:0;left:0;right:0;height:3px;z-index:2147483000;pointer-events:none;opacity:0;transition:opacity .2s}' +
    '#navbar.on{opacity:1}' +
    '#navbar i{display:block;height:100%;transform-origin:0 50%;transform:scaleX(0);' +
    'background:linear-gradient(90deg,#9EA3AB 0%,#F4F5F7 50%,#AEB3BB 80%,#E6E8EB 100%);box-shadow:0 0 10px rgba(230,232,235,.45)}' +
    '#navbar.on i{transition:transform 8s cubic-bezier(.08,.8,.2,1);transform:scaleX(.9)}' +
    '@media (prefers-reduced-motion:reduce){#navbar.on i{transition:none;transform:scaleX(.6)}}';
  document.head.appendChild(css);

  var bar, wait;
  function el() {
    if (!bar) { bar = document.createElement('div'); bar.id = 'navbar'; bar.setAttribute('aria-hidden', 'true'); bar.appendChild(document.createElement('i')); document.body.appendChild(bar) }
    return bar;
  }
  function start() {
    clearTimeout(wait);
    wait = setTimeout(function () {
      var b = el(); b.className = '';
      b.offsetWidth; // fast at first, then creeps toward 90% until the next page takes over
      b.className = 'on';
    }, 150);
  }
  function reset() { clearTimeout(wait); if (bar) bar.className = '' }
  window.navStart = start;

  // Coming back with the browser's back button can restore this page as it was left; clear the bar then.
  addEventListener('pageshow', reset);

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
    var u; try { u = new URL(a.href, location.href) } catch (_) { return }
    if (u.origin !== location.origin || u.pathname.indexOf('/api/') === 0) return;
    if (u.pathname === location.pathname && u.search === location.search) return; // same page, or just a #
    start();
  });

  // Fetch pages ahead of time on hover or press (Chrome and Edge).
  if (HTMLScriptElement.supports && HTMLScriptElement.supports('speculationrules')) {
    var s = document.createElement('script');
    s.type = 'speculationrules';
    s.textContent = JSON.stringify({
      prefetch: [{
        where: { and: [
          { href_matches: '/*' },
          { not: { href_matches: '/api/*' } },
          { not: { selector_matches: '[target=_blank],[download],[rel~=nofollow]' } }
        ] },
        eagerness: 'moderate'
      }]
    });
    document.head.appendChild(s);
  }

  // Subpages: "/" (or Cmd/Ctrl+K) jumps to search on the home page, like it does there.
  if (!document.getElementById('openSearch')) {
    document.addEventListener('keydown', function (e) {
      var t = e.target, typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
      if ((e.key === '/' && !typing) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) { e.preventDefault(); start(); location.href = '/#search'; }
    });
  }
})();
