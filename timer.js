// Browse timer, shared by every page. Set a time limit; when it runs out you get a random movie.
// State lives in localStorage so the countdown carries across the home page and title pages.
// The home page provides the pick list (window.WSWW_POOL); other pages reuse the last saved list.
(() => {
  const KEY = 'wsww-timer', POOL = 'wsww-pool', IMG = 'https://image.tmdb.org/t/p/';
  const SUB = !/claude/i.test(location.hostname) && location.protocol.startsWith('http');
  const ls = {
    get: k => { try { return localStorage.getItem(k) } catch (e) { return null } },
    set: (k, v) => { try { localStorage.setItem(k, v) } catch (e) {} },
    del: k => { try { localStorage.removeItem(k) } catch (e) {} },
  };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') };
  const ICO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/></svg>';
  const X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

  const css = document.createElement('style');
  css.textContent = `
.wt-float{position:fixed;right:max(16px,var(--gut,16px));bottom:24px;z-index:20;display:inline-flex;align-items:center;gap:8px;min-height:52px;padding:0 22px 0 18px;border-radius:999px;border:0;background:#fff;color:#111;font:500 16px/1 "Hanken Grotesk",system-ui,sans-serif;cursor:pointer;white-space:nowrap;box-shadow:0 10px 30px rgba(0,0,0,.3),0 0 0 1px rgba(0,0,0,.06);transition:opacity .2s,transform .2s}
.wt-float:hover{filter:brightness(.95)}
.wt-float svg{width:20px;height:20px;flex:none}
.wt-float.off{opacity:0;transform:translateY(12px);pointer-events:none}
:root.lt .wt-float:not(.running){background:#111318;color:#fff}
.wt-float.running,.ncta.running{background:#F2B705;color:#141006;font-variant-numeric:tabular-nums}
dialog.wt{border:0;padding:0;border-radius:20px;background:var(--panel);color:var(--ink);width:min(560px,calc(100vw - 32px));max-height:min(720px,calc(100vh - 48px));box-shadow:0 30px 80px rgba(0,0,0,.45);overflow:auto}
dialog.wt::backdrop{background:rgba(8,8,10,.6);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px)}
.wt-x{position:absolute;top:14px;right:14px;width:36px;height:36px;border-radius:50%;border:0;background:var(--hov);color:var(--ink);cursor:pointer;display:grid;place-items:center}
.wt-x svg{width:18px;height:18px}
.wt-b{padding:28px 28px 24px;font:16px/1.5 "Hanken Grotesk",system-ui,sans-serif}
.wt-b h2{font-size:24px;font-weight:500;margin:0 40px 10px 0;line-height:1.15}
.wt-b p{margin:0 0 16px;color:var(--dim);line-height:1.55}
.wt-b p b{color:var(--ink);font-weight:500}
.wt-mins{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 22px}
.wt-mins button{min-height:44px;min-width:64px;border-radius:999px;border:2px solid var(--line);background:transparent;color:var(--ink);font:500 15px/1 "Hanken Grotesk",system-ui,sans-serif;cursor:pointer;padding:0 16px}
.wt-mins button[aria-pressed=true]{background:rgba(174,179,187,.14);color:var(--ink);border-color:#AEB3BB}
.wt-act{display:flex;gap:10px;flex-wrap:wrap}
.wt-btn{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:0 20px;border-radius:999px;border:2px solid var(--line);background:transparent;color:var(--ink);font:500 15px/1 "Hanken Grotesk",system-ui,sans-serif;cursor:pointer;text-decoration:none}
.wt-btn.pri{background:linear-gradient(135deg,#F4F5F7 0%,#AEB3BB 45%,#E6E8EB 70%,#9EA3AB 100%);color:#15171A;border-color:transparent}
.wt-btn.pri.go{background:#F2B705;color:#141006}
.wt-btn:hover{filter:brightness(1.08)}
.wt-pick{display:grid;grid-template-columns:150px minmax(0,1fr);gap:20px;align-items:start;margin:8px 0 22px}
.wt-pp{aspect-ratio:2/3;border-radius:12px;overflow:hidden;background:var(--c)}
.wt-pp img{width:100%;height:100%;object-fit:cover;display:block}
.wt-pp.wt-logos{display:grid;align-content:center;justify-items:center;gap:14px;padding:14px;background:rgba(255,255,255,.06)}.wt-pp.wt-logos img{width:56px;height:56px;object-fit:contain}
.wt-pick strong{display:block;font:500 26px/1.1 "Hanken Grotesk",system-ui,sans-serif;margin:12px 0 6px}
.wt-svc{display:inline-flex;align-items:center;gap:8px;background:rgba(10,10,10,.82);color:#fff;border-radius:999px;padding:5px 14px 5px 5px;font:500 15px/1 "Hanken Grotesk",system-ui,sans-serif}
.wt-svc img,.wt-svc i{width:26px;height:26px;border-radius:50%;display:block;object-fit:cover;background:rgba(255,255,255,.9)}
@media(max-width:480px){.wt-pick{grid-template-columns:110px minmax(0,1fr)}}`;
  document.head.appendChild(css);

  const fBtn = document.createElement('button');
  fBtn.type = 'button'; fBtn.className = 'wt-float'; fBtn.setAttribute('aria-haspopup', 'dialog');
  fBtn.innerHTML = ICO + '<span>Set a time limit</span>';
  const dlg = document.createElement('dialog');
  dlg.className = 'wt'; dlg.setAttribute('aria-labelledby', 'wtH');
  dlg.innerHTML = `<button class="wt-x" type="button" data-close aria-label="Close">${X}</button><div class="wt-b" id="wtBody"></div>`;
  document.body.append(fBtn, dlg);
  const body = dlg.querySelector('#wtBody'), fLbl = fBtn.querySelector('span');

  // The home page's "Can't decide? Set a timer" button (beside the filters), if there is one. It starts a timer; once one is running, the
  // countdown lives only in the floating pill (bottom right) and the nav button steps aside.
  const navBtn = document.getElementById('openTimer'), navLbl = document.getElementById('timerLabel');

  let end = +ls.get(KEY) || 0, mins = 10, iv = null, logos = null;

  function pool() {
    if (typeof window.WSWW_POOL === 'function') {
      const p = window.WSWW_POOL();
      if (p && p.length) { ls.set(POOL, JSON.stringify(p)); return p }
    }
    try { return JSON.parse(ls.get(POOL) || '[]') } catch (e) { return [] }
  }
  const href = o => o.href ? o.href : SUB
    ? '/title?' + new URLSearchParams(Object.fromEntries(Object.entries({ t: o.t, ty: o.ty || 'movie', s: o.k, y: o.y || '' }).filter(([, v]) => v)))
    : 'https://www.justwatch.com/us/search?q=' + encodeURIComponent(o.t);

  function paintBtns() {
    const left = end - Date.now(), on = end && left > 0, txt = on ? fmt(left) + ' left' : 'Set a time limit';
    [fBtn, navBtn].forEach(b => b && b.classList.toggle('running', !!on));
    fLbl.textContent = txt; if (navLbl) navLbl.textContent = on ? txt : (navLbl.dataset.idle || txt);
    // Subpages (title pages and Top 25 lists) only show the timer while one is running.
    const sub = !navBtn || document.body.classList.contains('listmode');
    // The floating pill only appears while a timer is running.
    fBtn.style.display = on ? '' : 'none';
    if (navBtn) navBtn.style.display = sub || on ? 'none' : '';
    const el = body.querySelector('#wtLeft'); if (el && on) el.textContent = fmt(left);
  }
  function tick() {
    paintBtns();
    if (end && end - Date.now() <= 0) { end = 0; ls.del(KEY); stopTick(); paintBtns(); pick(false) }
  }
  const startTick = () => { stopTick(); iv = setInterval(tick, 1000); tick() };
  const stopTick = () => { clearInterval(iv); iv = null };

  function intro() {
    body.innerHTML = `<h2 id="wtH">Set a time limit</h2><p>Just watch something lol</p>
<div class="wt-mins" role="group" aria-label="Timer length">${[2, 5, 10, 15, 20].map(m => `<button type="button" data-m="${m}" aria-pressed="${m === mins}">${m} min</button>`).join('')}</div>
<div class="wt-act"><button class="wt-btn pri go" type="button" data-go>Start ${mins}-minute timer</button><button class="wt-btn" type="button" data-now>Just pick one now</button></div>`;
  }
  function running() {
    body.innerHTML = `<h2 id="wtH">Timer running</h2><p>You have <b id="wtLeft">${fmt(end - Date.now())}</b> left to choose. When it's up, we'll pick something for you.</p>
<div class="wt-act"><button class="wt-btn pri" type="button" data-close>Keep browsing</button><button class="wt-btn" type="button" data-now>Pick one now</button><button class="wt-btn" type="button" data-stop>Cancel timer</button></div>`;
  }
  function pick(early) {
    const p = pool();
    if (!dlg.open) dlg.showModal();
    if (!p.length) { body.innerHTML = `<h2 id="wtH">Time's up</h2><p>Head back to the charts and we'll pick something for you there.</p><div class="wt-act"><a class="wt-btn pri" href="/">Back to the charts</a></div>`; return }
    const o = p[Math.floor(Math.random() * p.length)];
    body.innerHTML = `<h2 id="wtH">${early ? 'Your pick' : "Time's up. You're watching:"}</h2>
<div class="wt-pick"><div class="wt-pp" style="--c:${esc(o.c)}"></div><div><span class="wt-svc" style="--c:${esc(o.c)};--t:${esc(o.tc)}"><i></i>${esc(o.n)}</span><strong>${esc(o.t)}</strong><p style="margin:0">${o.game ? esc(o.g) : (o.ty === 'tv' ? 'Show' : 'Movie') + (o.g ? ' · ' + esc(o.g) : '')}</p></div></div>
<div class="wt-act"><a class="wt-btn pri" href="${href(o)}"${SUB ? '' : ' target="_blank" rel="noopener"'}>Watch on ${esc(o.n)}</a><button class="wt-btn" type="button" data-again>Pick again</button></div>`;
    if (o.game) { // a game: show both team logos where the poster would go
      const box = body.querySelector('.wt-pp');
      if (box && o.logos) { box.classList.add('wt-logos'); o.logos.forEach(src => { const i = new Image(); i.alt = ''; i.src = src; box.appendChild(i) }) }
    } else {
    const q = new URLSearchParams({ title: o.t, type: o.ty || 'movie' }); if (o.y) q.set('year', o.y);
    fetch('/api/tmdb?' + q).then(r => r.ok ? r.json() : null).then(d => {
      const box = body.querySelector('.wt-pp');
      if (d && d.poster && box) { const i = new Image(); i.alt = ''; i.src = IMG + 'w342' + d.poster; box.appendChild(i) }
    }).catch(() => {});
    }
    (logos || (logos = fetch('/api/tmdb?providers=2').then(r => r.ok ? r.json() : {}).catch(() => ({})))).then(j => {
      const i = body.querySelector('.wt-svc i');
      if (j && j[o.k] && i) { const im = new Image(); im.alt = ''; im.src = IMG + 'w92' + j[o.k]; i.replaceWith(im) }
    });
  }
  function clear() { end = 0; ls.del(KEY); stopTick(); paintBtns() }

  function open() { end > Date.now() ? running() : intro(); dlg.showModal() }
  fBtn.onclick = open; if (navBtn) navBtn.onclick = open;
  dlg.addEventListener('click', e => {
    if (e.target === dlg || e.target.closest('[data-close]')) { dlg.close(); return }
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.m) { mins = +b.dataset.m; intro() }
    else if ('go' in b.dataset) { end = Date.now() + mins * 60000; ls.set(KEY, end); pool(); startTick(); dlg.close() }
    else if ('now' in b.dataset || 'again' in b.dataset) { if (end) clear(); pick(true) }
    else if ('stop' in b.dataset) { clear(); dlg.close() }
  });
  // Another tab or page started, cancelled or finished the timer.
  addEventListener('storage', e => { if (e.key === KEY) { end = +e.newValue || 0; end ? startTick() : (stopTick(), paintBtns()) } });

  new MutationObserver(paintBtns).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  if (end) startTick(); else paintBtns();
})();
