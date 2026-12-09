// First-visit tips: two small tooltips that point at the service chips, then the Type menu.
// Shown once, when the filter bar first scrolls into view. Seen or dismissed → never again.
(() => {
  const KEY = 'wsww-coach';
  try { if (localStorage.getItem(KEY)) return } catch (e) { return }
  const pwrap = document.getElementById('pwrap'), kind = document.getElementById('kind');
  if (!pwrap || !kind) return;
  const kindBox = kind.closest('.gsel') || kind;

  const STEPS = [
    { el: pwrap, title: 'Pick your services', body: 'Tap the streaming services you have. Everything below updates to show only what you can watch.', btn: 'Next' },
    { el: kindBox, title: 'Movies, shows or sports', body: 'Use Type to switch between movies, shows and live sports on TV.', btn: 'Got it' }
  ];

  const css = document.createElement('style');
  css.textContent = `
.coach{position:fixed;z-index:60;width:min(300px,calc(100vw - 24px));background:#2a2a2a;color:#f5f5f5;border:1px solid #3a3a3a;border-radius:14px;padding:16px 16px 14px;box-shadow:0 12px 32px rgba(0,0,0,.45);font:400 14px/1.45 "Hanken Grotesk",system-ui,sans-serif;opacity:0;transform:translateY(6px);transition:opacity .24s cubic-bezier(.2,.7,.2,1),transform .28s cubic-bezier(.2,.7,.2,1)}
.coach.on{opacity:1;transform:none}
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
.coach-ring{outline:2px solid rgba(245,245,245,.7);outline-offset:4px;border-radius:12px}
@media(prefers-reduced-motion:reduce){.coach{transition:none}}`;
  document.head.appendChild(css);

  let i = -1, box = null, raf = 0;
  const done = () => {
    try { localStorage.setItem(KEY, '1') } catch (e) {}
    STEPS.forEach(s => s.el.classList.remove('coach-ring'));
    if (box) box.remove(); box = null;
    removeEventListener('scroll', place, true); removeEventListener('resize', place);
    document.removeEventListener('keydown', onKey);
  };
  const onKey = e => { if (e.key === 'Escape') done() };

  function place() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      if (!box) return;
      const s = STEPS[i], r = s.el.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight, vw = innerWidth;
      // Under the target, aligned to its left edge (the chips) or right edge (the Type menu); flip above if there's no room.
      let x = i === 0 ? r.left : r.right - w;
      x = Math.max(12, Math.min(x, vw - w - 12));
      const below = r.bottom + 12 + h < innerHeight;
      box.classList.toggle('up', !below);
      box.style.left = x + 'px';
      box.style.top = (below ? r.bottom + 12 : r.top - 12 - h) + 'px';
      const ax = Math.max(16, Math.min((i === 0 ? r.left + 28 : r.left + r.width / 2) - x - 6, w - 28));
      box.querySelector('i').style.left = ax + 'px';
    });
  }

  function show(n) {
    STEPS.forEach(s => s.el.classList.remove('coach-ring'));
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
    box.classList.remove('on');
    box.setAttribute('aria-label', s.title);
    box.innerHTML = `<i></i><button class="cx" type="button" aria-label="Close tips"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><h3>${s.title}</h3><p>${s.body}</p><div class="cf"><span class="cn">${i + 1} of ${STEPS.length}</span><button class="cb" type="button">${s.btn}</button></div>`;
    box.querySelector('.cx').onclick = done;
    box.querySelector('.cb').onclick = () => show(i + 1);
    s.el.classList.add('coach-ring');
    place();
    requestAnimationFrame(() => requestAnimationFrame(() => box && box.classList.add('on')));
  }

  // Using the control the tip points at counts as reading it.
  pwrap.addEventListener('click', e => { if (i === 0 && e.target.closest('.chip')) setTimeout(() => show(1), 350) });
  kind.addEventListener('change', () => { if (i === 1) done() });
  kindBox.addEventListener('click', () => { if (i === 1) done() });

  // Wait until the filter bar is actually on screen, then give the page a beat.
  const io = new IntersectionObserver(es => {
    if (es.some(e => e.isIntersecting)) { io.disconnect(); setTimeout(() => { if (i < 0) show(0) }, 700) }
  }, { threshold: 1 });
  io.observe(pwrap);
})();
