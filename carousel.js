// Carousel scroll arrows: on hover (always shown, dimmed, in the gutter on screens wider than the column), every horizontal strip (.strip, .mstrip, the team rows .tmlist and .tms ul) shows Previous/Next buttons
// (a smaller pair on the streaming-service chip row, .pwrap .chips)
// styled like the hero's arrows. Mouse and trackpad only; touch keeps plain swiping.
(() => {
  const css = `
.sx{position:relative}
.sx+.rl{margin-top:18px}
.sxb{display:none}
@media (hover:hover) and (pointer:fine){
  .sxb{position:absolute;top:calc(50% - 4px);z-index:2;transform:translateY(-50%);width:44px;height:44px;border-radius:50%;border:1px solid rgba(255,255,255,.16);background:rgba(28,28,28,.8);color:#fff;cursor:pointer;display:grid;place-items:center;padding:0;opacity:0;pointer-events:none;transition:opacity .2s,background-color .2s}
  .sxb svg{width:18px;height:18px}
  .sxb:hover{background:#2a2a2a}
  /* Arrows sit 16px inside the content edge, not on it, so they clear the screen edge. */
  .sxb.p{left:calc(max(var(--gut),(100% - var(--max))/2) + 16px)}
  .sxb.n{right:calc(max(var(--gut),(100% - var(--max))/2) + 16px)}
  .more .sxb.p{left:16px}.more .sxb.n{right:16px}
  .tms .sxb.p{left:16px}.tms .sxb.n{right:16px}
  .sx.sm .sxb{top:50%;z-index:3;width:28px;height:28px}
  .sx.sm .sxb svg{width:14px;height:14px}
  .sx.sm .sxb.p{left:4px}.sx.sm .sxb.n{right:4px}
  .sx:hover .sxb.on,.sxb.on:focus-visible{opacity:1;pointer-events:auto}
}
@media (hover:hover) and (pointer:fine) and (min-width:1728px){
  .sx:not(.sm) .sxb.on{opacity:.4;pointer-events:auto}
  .sx:not(.sm):hover .sxb.on,.sx:not(.sm) .sxb.on:focus-visible{opacity:1}
  .sx:not(.sm) .sxb.p{left:calc((100% - var(--max))/2 - var(--gut)/2 - 22px)}
  .sx:not(.sm) .sxb.n{right:calc((100% - var(--max))/2 - var(--gut)/2 - 22px)}
}
@media (prefers-reduced-motion:reduce){.sxb{transition:none}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  const icon = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const SM = '.pwrap .chips', SEL = '.strip,.mstrip,.tmlist,.tms ul,' + SM;
  const smooth = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ro = window.ResizeObserver ? new ResizeObserver(es => es.forEach(e => e.target.__sx && e.target.__sx())) : null;

  function enhance(strip) {
    if (strip.__sx) return;
    const wrap = document.createElement('div'); wrap.className = strip.matches(SM) ? 'sx sm' : 'sx';
    strip.parentNode.insertBefore(wrap, strip); wrap.appendChild(strip);
    const mk = (cls, label, d, dir) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'sxb ' + cls; b.setAttribute('aria-label', label); b.innerHTML = icon(d);
      b.addEventListener('click', () => strip.scrollBy({ left: dir * strip.clientWidth * 0.85, behavior: smooth() ? 'smooth' : 'auto' }));
      wrap.appendChild(b); return b;
    };
    const prev = mk('p', 'Scroll back', 'M15 6l-6 6 6 6', -1);
    const next = mk('n', 'Scroll forward', 'M9 6l6 6-6 6', 1);
    // Only show an arrow when there's more to scroll that way.
    const update = strip.__sx = () => {
      const max = strip.scrollWidth - strip.clientWidth - 2;
      prev.classList.toggle('on', strip.scrollLeft > 2);
      next.classList.toggle('on', strip.scrollLeft < max);
    };
    strip.addEventListener('scroll', update, { passive: true });
    if (ro) ro.observe(strip);
    update();
  }

  const scan = root => (root.querySelectorAll ? root.querySelectorAll(SEL) : []).forEach(enhance);
  scan(document);
  // Strips are re-rendered as filters change, so pick up new ones as they appear.
  new MutationObserver(ms => {
    for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) {
      if (n.matches(SEL)) enhance(n); else scan(n);
      if (n.parentNode && n.parentNode.matches && n.parentNode.matches(SEL) && n.parentNode.__sx) n.parentNode.__sx();
    }
  }).observe(document.body, { childList: true, subtree: true });
})();
