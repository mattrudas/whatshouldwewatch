// Seasonal snowfall over every page on desktop, December 1 through January 1 (Pacific time), gone on January 2.
// A mix of soft, blurred flakes and slowly turning six-armed crystals so it reads as snow, not dots.
// It never blocks clicks (pointer-events: none), stays off for people who ask for reduced motion and on
// phones and tablets, and pauses while the tab is hidden.
(() => {
  const pt = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }));
  const m = pt.getMonth(), d = pt.getDate();
  if (!(m === 11 || (m === 0 && d <= 1))) return;
  if (!window.matchMedia || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)').matches) return;

  // Pre-drawn sprites: a soft round flake, and a crystal with six branched arms.
  const sprite = (size, draw) => { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); return c; };
  const SOFT = sprite(32, (g, s) => { const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.75)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, s, s); });
  const CRYSTAL = sprite(64, (g, s) => {
    const c = s / 2, L = s * 0.42;
    g.translate(c, c); g.strokeStyle = '#fff'; g.lineCap = 'round'; g.shadowColor = 'rgba(255,255,255,.9)'; g.shadowBlur = 4;
    for (let i = 0; i < 6; i++) {
      g.save(); g.rotate((i * Math.PI) / 3);
      g.lineWidth = 2.4; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -L); g.stroke();
      g.lineWidth = 1.8;
      for (const [at, len] of [[0.45, 0.28], [0.72, 0.2]]) { g.beginPath(); g.moveTo(0, -L * at); g.lineTo(-L * len, -L * (at + len * 0.75)); g.moveTo(0, -L * at); g.lineTo(L * len, -L * (at + len * 0.75)); g.stroke(); }
      g.restore();
    }
  });

  const cv = document.createElement('canvas');
  cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:60';
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, flakes = [], raf = 0, last = 0;

  const make = (y) => {
    const crystal = Math.random() < 0.35;
    const size = crystal ? 9 + Math.random() * 9 : 3 + Math.random() * 6; // px on screen
    return { crystal, size, x: Math.random() * W, y: y ?? Math.random() * H, s: 14 + size * 2.2 + Math.random() * 10, drift: Math.random() * Math.PI * 2, sway: 8 + Math.random() * 14, rot: Math.random() * Math.PI, spin: (Math.random() - 0.5) * 0.6, a: crystal ? 0.45 + Math.random() * 0.3 : 0.35 + Math.random() * 0.4 };
  };
  function size() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(70, (W * H) / 24000)); // ~60 on a laptop
    while (flakes.length < n) flakes.push(make());
    flakes.length = n;
  }
  function tick(t) {
    const dt = Math.min(0.05, (t - last) / 1000 || 0); last = t;
    ctx.clearRect(0, 0, W, H);
    for (const f of flakes) {
      f.y += f.s * dt; f.drift += dt * 0.7; f.x += Math.sin(f.drift) * f.sway * dt; f.rot += f.spin * dt;
      if (f.y > H + 20) Object.assign(f, make(-20));
      if (f.x < -20) f.x = W + 20; else if (f.x > W + 20) f.x = -20;
      ctx.globalAlpha = f.a;
      if (f.crystal) { ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot); ctx.drawImage(CRYSTAL, -f.size, -f.size, f.size * 2, f.size * 2); ctx.restore(); }
      else ctx.drawImage(SOFT, f.x - f.size, f.y - f.size, f.size * 2, f.size * 2);
    }
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(tick);
  }
  const start = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  const go = () => { document.body.appendChild(cv); size(); start(); };
  addEventListener('resize', size);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  if (document.body) go(); else addEventListener('DOMContentLoaded', go);
})();
