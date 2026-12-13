// First-visit tips: two small tooltips that point at the service chips, then the Movies / TV / Sports tabs
// in the header (desktop) or the menu button (phones, where the tabs live in the menu).
// Shown once, when the filter bar first scrolls into view. Seen or dismissed → never again.
(() => {
  const KEY = 'wsww-coach';
  try { if (localStorage.getItem(KEY)) return } catch (e) { return }
  const pwrap = document.getElementById('pwrap'), kind = document.getElementById('kind');
  if (!pwrap || !kind) return;
  const kindBox = kind.closest('.gsel') || kind, tabs = document.querySelector('.ntabs'), menuBtn = document.getElementById('openMenu');
  // Step 2 points at whichever control is showing at this screen width.
  const useTabs = () => !menuBtn || !menuBtn.getClientRects().length;

  const STEPS = [
    { el: pwrap, title: 'Pick your services', body: 'Choose the services you have to see only what you can watch.', btn: 'Next' },
    { get el() { return useTabs() ? tabs : menuBtn }, title: 'Movies, shows or sports', get body() { return useTabs() ? 'Use Movies, TV and Sports at the top to switch between movies, shows and live sports on TV.' : 'Open the menu to switch between movies, shows and live sports on TV.' }, btn: 'Got it' }
  ];

  const css = document.createElement('style');
  css.textContent = `
.coach{position:fixed;z-index:60;width:min(300px,calc(100vw - 24px));background:#2a2a2a;color:#f5f5f5;border:1px solid #3a3a3a;border-radius:14px;padding:16px 16px 14px;box-shadow:0 12px 32px rgba(0,0,0,.45);font:400 14px/1.45 "Hanken Grotesk",system-ui,sans-serif;opacity:0;transform:translateY(-10px) scale(.97);transform-origin:var(--ox,24px) 100%;transition:opacity .42s cubic-bezier(.22,1,.36,1),transform .52s cubic-bezier(.22,1,.36,1)}
.coach:not(.up){transform:translateY(10px) scale(.97);transform-origin:var(--ox,24px) 0}
.coach.on{opacity:1;transform:none}
.coach.out{opacity:0;transition:opacity .2s ease,transform .2s ease}
.coach h3{margin:0 28px 4px 0;font:500 16px/1.25 "Hanken Grotesk",system-ui,sans-serif}
.coach p{margin:0 0 14px;color:#cfcfcf}
.coach .cf{display:flex;align-items:center;justify-content:space-between;gap:12px}
.coach .cn{color:#a3a3a3;font-size:13px}
.coach .cb{min-height:40px;padding:0 18px;border:0;border-radius:999px;background:linear-gradient(135deg,#F4F5F7 0%,#AEB3BB 45%,#E6E8EB 70%,#9EA3AB 100%);color:#15171A;font:500 14px/1 "Hanken Grotesk",system-ui,sans-serif;cursor:pointer}
.coach .cb:hover{filter:brightness(1.06)}
.coach .cx{position:absolute;top:8px;right:8px;width:32px;height:32px;display:grid;place-items:center;border:0;border-radius:999px;background:transparent;color:#a3a3a3;cursor:pointer}
.coach .cx:hover{background:rgba(255,255,255,.06);color:#f5f5f5}
.coach .cx svg{width:16px;height:16px}
.coach i{position:absolute;width:12px;height:12px;background:#2a2a2a;border-left:1px solid #3a3a3a;border-top:1px solid #3a3a3a;transform:rotate(45deg);top:-7px}
.coach.up i{top:auto;bottom:-7px;transform:rotate(225deg)}
@media(prefers-reduced-motion:reduce){.coach{transition:none}}`;
  document.head.appendChild(css);

  let i = -1, box = null, raf = 0;
  const done = () => {
    try { localStorage.setItem(KEY, '1') } catch (e) {}
    if (box) { const b = box; b.classList.add('out'); setTimeout(() => b.remove(), 220) } box = null;
    removeEventListener('scroll', place, true); removeEventListener('resize', place);
    document.removeEventListener('keydown', onKey);
  };
  const onKey = e => { if (e.key === 'Escape') done() };

  function place() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      if (!box) return;
      const s = STEPS[i], r = s.el.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight, vw = innerWidth;
      // Above the target: centred on the chips or header tabs, right-aligned to the Type menu; below only if there's no room above.
      let x = i === 0 || s.el === tabs ? r.left + r.width / 2 - w / 2 : s.el === menuBtn ? r.left : r.right - w;
      x = Math.max(12, Math.min(x, vw - w - 12));
      const above = r.top - 14 - h > 8;
      box.classList.toggle('up', above);
      box.style.left = x + 'px';
      box.style.top = (above ? r.top - 14 - h : r.bottom + 14) + 'px';
      const ax = Math.max(16, Math.min(r.left + r.width / 2 - x - 6, w - 28));
      box.querySelector('i').style.left = ax + 'px';
      // Step 2's wording follows the control it points at, so it stays right if the window crosses the phone width.
      const p = box.querySelector('p'); if (p.textContent !== s.body) p.textContent = s.body;
      box.style.setProperty('--ox', ax + 6 + 'px');
    });
  }

  let busy = false;
  function show(n) {
    if (busy) return;
    if (box && box.classList.contains('on') && n < STEPS.length) {
      busy = true; box.classList.add('out');
      return setTimeout(() => { busy = false; if (box) { box.classList.remove('on', 'out'); render(n) } }, 200);
    }
    render(n);
  }
  function render(n) {
    i = n;
    if (i >= STEPS.length) return done();
    const s = STEPS[i];
    if (!box) {
      box = document.createElement('div');
      box.className = 'coach'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-live', 'polite');
      document.body.appendChild(box);
      addEventListener('scroll', place, true); addEventListener('resize', place);
      document.addEventListener('keydown', onKey);
    }
    box.setAttribute('aria-label', s.title);
    box.innerHTML = `<i></i><button class="cx" type="button" aria-label="Close tips"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><h3>${s.title}</h3><p>${s.body}</p><div class="cf"><span class="cn">${i + 1} of ${STEPS.length}</span><button class="cb" type="button">${s.btn}</button></div>`;
    box.querySelector('.cx').onclick = done;
    box.querySelector('.cb').onclick = () => show(i + 1);
    place();
    requestAnimationFrame(() => requestAnimationFrame(() => box && box.classList.add('on')));
  }

  // Using the control the tip points at counts as reading it.
  pwrap.addEventListener('click', e => { if (i === 0 && e.target.closest('.chip')) setTimeout(() => show(1), 350) });
  kind.addEventListener('change', () => { if (i === 1) done() });
  kindBox.addEventListener('click', () => { if (i === 1) done() });
  if (tabs) tabs.addEventListener('click', () => { if (i === 1) done() });
  if (menuBtn) menuBtn.addEventListener('click', () => { if (i === 1) done() });

  // Show after the visitor's first scroll, once the filter bar is fully on screen with room for the tip.
  let scrolled = false, inView = false;
  const go = () => { if (scrolled && inView && i < 0) { io.disconnect(); removeEventListener('scroll', onScroll); setTimeout(() => { if (i < 0) show(0) }, 350) } };
  const onScroll = () => { if (scrollY > 24) { scrolled = true; go() } };
  const io = new IntersectionObserver(es => { inView = es.some(e => e.isIntersecting); go() }, { threshold: 1 });
  io.observe(pwrap);
  addEventListener('scroll', onScroll, { passive: true });
})();
