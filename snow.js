// Seasonal snowfall: a faint, slow drift of small flakes over every page, December 1 to January 1 only.
// It never blocks clicks (pointer-events: none), stays off for people who ask for reduced motion, pauses
// while the tab is hidden, and keeps the flake count low so it stays subtle and cheap on phones.
(() => {
  const now = new Date(), m = now.getMonth(), d = now.getDate();
  const season = m === 11 || (m === 0 && d <= 1);
  if (!season || !window.matchMedia || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const cv = document.createElement('canvas');
  cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:60';
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1, flakes = [], raf = 0, last = 0;

  const make = (y) => ({ x: Math.random() * W, y: y ?? Math.random() * H, r: 0.8 + Math.random() * 1.6, s: 12 + Math.random() * 22, drift: Math.random() * Math.PI * 2, a: 0.25 + Math.random() * 0.35 });
  function size() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // About one flake per 26,000 px²: ~40 on a laptop, ~12 on a phone.
    const n = Math.round(Math.min(60, (W * H) / 26000));
    while (flakes.length < n) flakes.push(make());
    flakes.length = n;
  }
  function tick(t) {
    const dt = Math.min(0.05, (t - last) / 1000 || 0); last = t;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#fff';
    for (const f of flakes) {
      f.y += f.s * dt; f.drift += dt * 0.6; f.x += Math.sin(f.drift) * 6 * dt;
      if (f.y > H + 4) Object.assign(f, make(-4));
      if (f.x < -4) f.x = W + 4; else if (f.x > W + 4) f.x = -4;
      ctx.globalAlpha = f.a; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
    }
    raf = requestAnimationFrame(tick);
  }
  function start() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }
  function stop() { cancelAnimationFrame(raf); raf = 0; }

  const go = () => { document.body.appendChild(cv); size(); start(); };
  addEventListener('resize', size);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  if (document.body) go(); else addEventListener('DOMContentLoaded', go);
})();
