// Sign in with Google (Supabase Auth), and keep a signed-in user's streaming services.
// Switched off until /api/config returns the Supabase URL and anon key (set in Vercel's environment variables).
// Home page: the sign-in dialog, the account view, and syncing the service chips.
// Other pages: the nav button shows the user's first name.
(async () => {
  const btn = document.getElementById('openSign') || document.querySelector('.nsign');
  let cfg = null;
  try { cfg = await fetch('/api/config?v=2', { cache: 'no-store' }).then(r => r.ok ? r.json() : null) } catch (e) {}
  if (!cfg || !cfg.supabaseUrl || !cfg.supabaseAnonKey) return; // not set up yet: the dialog keeps saying "not live yet"
  let createClient;
  try { ({ createClient } = await import('https://esm.sh/@supabase/supabase-js@2')) } catch (e) { return }
  const sb = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: true, detectSessionInUrl: true, flowType: 'pkce' } });
  window.__authLive = true;

  const firstName = s => {
    const m = (s && s.user && s.user.user_metadata) || {};
    const n = (m.full_name || m.name || (s && s.user && s.user.email) || '').split(/[\s@]/)[0];
    return n.length > 12 ? n.slice(0, 11) + '…' : n || 'Account';
  };
  // Signed in: a quiet text button, "Signed in as Matthew" ("Matthew" on phones), that opens the account view.
  const label = s => {
    if (!btn) return;
    btn.classList.toggle('in', !!s);
    btn.textContent = s ? firstName(s) : 'Sign in';
    if (s) {
      const pre = document.createElement('span'); pre.className = 'nsi'; pre.textContent = 'Signed in as '; btn.prepend(pre);
      btn.insertAdjacentHTML('beforeend', '<svg class="nchev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>');
    }
  };

  const dlg = document.getElementById('signDlg');
  const home = window.WSHome; // set by index.html
  let session = (await sb.auth.getSession()).data.session;
  let askServices = null, savedList = [];
  label(session);
  // New account (made in the last 10 minutes, first time we see it in this browser): add ?welcome=1 to the URL
  // so ad platforms can count the sign-up as a conversion, and send a "Signed up" event.
  function welcome(s) {
    const u = s && s.user; if (!u || !u.created_at) return;
    const k = 'wsww-welcomed-' + u.id;
    try { if (localStorage.getItem(k)) return; localStorage.setItem(k, '1') } catch (e) { return }
    if (Date.now() - new Date(u.created_at).getTime() > 10 * 60 * 1000) return;
    const q = new URLSearchParams(location.search); q.set('welcome', '1');
    history.replaceState(history.state, '', location.pathname + '?' + q + location.hash);
    try { window.va && window.va('event', { name: 'Signed up', data: { page: location.pathname.split('/')[1] || 'home' } }) } catch (e) {}
  }
  welcome(session);
  sb.auth.onAuthStateChange((ev, s) => { if (ev === 'SIGNED_IN') welcome(s) });


  // Toast (every page): a small pill, bottom middle, for sign in, sign out and saved services.
  const toast = document.createElement('div');
  toast.className = 'wtoast'; toast.setAttribute('role', 'status'); toast.setAttribute('aria-live', 'polite');
  toast.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg><span></span>';
  const tst = document.createElement('style');
  tst.textContent = `.wtoast{position:fixed;left:50%;bottom:28px;z-index:70;display:flex;align-items:center;gap:10px;padding:12px 18px 12px 14px;border-radius:999px;background:#262626;border:1px solid rgba(255,255,255,.08);box-shadow:0 18px 50px rgba(0,0,0,.45);color:#f5f5f5;font:500 14px/1 "Hanken Grotesk",system-ui,sans-serif;white-space:nowrap;opacity:0;transform:translate(-50%,10px);pointer-events:none;transition:opacity .3s ease,transform .4s cubic-bezier(.16,1,.3,1)}
.wtoast.on{opacity:1;transform:translate(-50%,0)}
.wtoast.err svg{color:#fff;background:#E5484D}
.wtoast[popover]{inset:auto;left:50%;bottom:28px;margin:0;overflow:visible}
.wtoast svg{width:18px;height:18px;flex:none;padding:3px;border-radius:50%;color:#15171A;background:linear-gradient(135deg,#F4F5F7 0%,#AEB3BB 45%,#E6E8EB 70%,#9EA3AB 100%)}
@media(prefers-reduced-motion:reduce){.wtoast{transition:opacity .2s;transform:translate(-50%,0)}}`;
  document.head.appendChild(tst); document.body.appendChild(toast);
  let toastT = 0;
  const top = !!toast.showPopover; if (top) toast.setAttribute('popover', 'manual');
  const ICON_OK = toast.querySelector('svg').outerHTML;
  const ICON_ERR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 7.5v5.5"/><path d="M12 16.5h.01"/></svg>';
  const showToast = (text, kind) => {
    clearTimeout(toastT); toast.querySelector('span').textContent = text;
    toast.classList.toggle('err', kind === 'error'); toast.querySelector('svg').outerHTML = kind === 'error' ? ICON_ERR : ICON_OK;
    if (top) { try { toast.hidePopover() } catch (e) {} toast.showPopover() } // re-show so it sits above anything opened since
    requestAnimationFrame(() => toast.classList.add('on'));
    toastT = setTimeout(() => { toast.classList.remove('on'); if (top) setTimeout(() => { if (!toast.classList.contains('on')) try { toast.hidePopover() } catch (e) {} }, 400) }, 2600);
  };

  // ---- "Continue with Google" loading state: the button shows a soft spinner and "Opening Google…" until the
  // redirect, and can't be pressed twice. Restored if Google can't be reached or the visitor comes back with Back.
  const gst = document.createElement('style');
  gst.textContent = `.gbusy{cursor:default!important;pointer-events:none}.gbusy>svg{display:none}
.gbusy::before{content:'';width:18px;height:18px;flex:none;box-sizing:border-box;border-radius:50%;border:2px solid color-mix(in srgb,currentColor 18%,transparent);border-top-color:currentColor;animation:gspin .9s linear infinite}
.gbusy .gbl{position:relative;top:-1px;line-height:1;animation:gfade .3s ease both} /* optical centre with the spinner: lowercase and descenders make the text read low */
@keyframes gspin{to{transform:rotate(360deg)}}@keyframes gfade{from{opacity:0}}@keyframes gpulse{50%{opacity:.35}}
@media(prefers-reduced-motion:reduce){.gbusy::before{animation:gpulse 1.6s ease-in-out infinite}.gbusy .gbl{animation:none}}`;
  document.head.appendChild(gst);
  const gBusy = (b, on) => {
    if (!b) return;
    const t = [...b.childNodes].find(n => n.nodeType === 3 && n.textContent.trim()) || b.querySelector('.gbl');
    if (!b._gl && t) { b._gl = t.textContent; const sp = document.createElement('span'); sp.className = 'gbl'; sp.textContent = b._gl; t.replaceWith(sp) }
    const sp = b.querySelector('.gbl');
    b.classList.toggle('gbusy', on); b.disabled = on; on ? b.setAttribute('aria-busy', 'true') : b.removeAttribute('aria-busy');
    if (sp) { sp.textContent = on ? 'Opening Google…' : b._gl; if (on) { sp.style.animation = 'none'; sp.offsetWidth; sp.style.animation = '' } }
  };
  // Coming back from Google with the Back button can restore the page as it was left; reset any busy button.
  addEventListener('pageshow', () => document.querySelectorAll('.gbusy').forEach(b => gBusy(b, false)));

  // ---- "Sign in to save" prompt (every page): a variant of the sign-in dialog for actions that need an account,
  // like the watchlist and ratings. The action is kept through the Google redirect and finished on return.
  const PROMPTS = {
    watchlist: ['Sign in to save your watchlist', 'You’ll need to be signed in to save titles to your watchlist.'],
    rate: ['Sign in to rate what you’ve watched', 'You’ll need to be signed in to rate titles. Your ratings help us recommend what to watch next.'],
  };
  let pdlg = null;
  const prompt = (kind, pending) => {
    if (!pdlg) {
      const ps = document.createElement('style');
      ps.textContent = `dialog.wsp{border:0;padding:0;border-radius:20px;background:#252525;color:#f5f5f5;width:min(420px,calc(100vw - 32px));box-shadow:0 30px 80px rgba(0,0,0,.45);font-family:"Hanken Grotesk",system-ui,sans-serif}
dialog.wsp::backdrop{background:rgba(8,8,10,.6);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px)}
dialog.wsp[open]{animation:wspIn .44s cubic-bezier(.16,1,.3,1)}dialog.wsp[open]::backdrop{animation:wspF .44s ease}
@keyframes wspIn{from{opacity:0;transform:translateY(12px) scale(.98)}}@keyframes wspF{from{opacity:0}}
.wsp .x{position:absolute;top:14px;right:14px;width:36px;height:36px;border-radius:50%;border:0;background:rgba(255,255,255,.05);color:#f5f5f5;cursor:pointer;display:grid;place-items:center}.wsp .x svg{width:18px;height:18px}
.wsp .in{padding:36px 32px 32px;text-align:center}.wsp h2{font:500 24px/1.2 "Hanken Grotesk",system-ui,sans-serif;margin:0 0 6px}.wsp p{margin:0;color:#a3a3a3;font-size:15px;line-height:1.5}
.wsp .g{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;height:48px;margin-top:24px;border-radius:999px;border:1px solid #333;background:transparent;color:#f5f5f5;font:500 15px/1 "Hanken Grotesk",system-ui,sans-serif;cursor:pointer}
.wsp .g:hover{background:rgba(255,255,255,.05);border-color:#a3a3a3}.wsp .g svg{width:20px;height:20px;flex:none}.wsp .n:empty{display:none}.wsp .n{margin-top:14px;font-size:13px}
@media(prefers-reduced-motion:reduce){dialog.wsp[open],dialog.wsp[open]::backdrop{animation:none}}`;
      document.head.appendChild(ps);
      pdlg = document.createElement('dialog');
      pdlg.className = 'wsp'; pdlg.setAttribute('aria-labelledby', 'wspH');
      pdlg.innerHTML = '<button class="x" type="button" data-close aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button><div class="in"><h2 id="wspH"></h2><p data-t></p><button type="button" class="g"><svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.5z"/></svg>Continue with Google</button><p class="n" role="status"></p></div>';
      document.body.appendChild(pdlg);
      pdlg.addEventListener('click', e => { if (e.target === pdlg || e.target.closest('[data-close]')) pdlg.close() });
      pdlg.querySelector('.g').addEventListener('click', async () => {
        const gb = pdlg.querySelector('.g'), note = pdlg.querySelector('.n'); note.textContent = ''; gBusy(gb, true);
        try { if (pdlg._pending) sessionStorage.setItem('wsww-pending', JSON.stringify(pdlg._pending)); sessionStorage.setItem('wsww-signin', '1') } catch (e) {}
        const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname + location.search } });
        if (error) { gBusy(gb, false); note.textContent = 'Couldn’t reach Google. Please try again.' }
      });
    }
    const [h, t] = PROMPTS[kind] || PROMPTS.watchlist;
    pdlg.querySelector('h2').textContent = h; pdlg.querySelector('[data-t]').textContent = t; pdlg.querySelector('.n').textContent = ''; gBusy(pdlg.querySelector('.g'), false);
    pdlg._pending = pending || null;
    pdlg.showModal();
  };
  // For library.js and other page scripts.
  window.WSAuth = { sb, get session() { return session }, prompt, toast: showToast };
  dispatchEvent(new Event('wsauth'));

  // ---- Account menu (every page): signed in, the nav button opens a small dropdown like the filter menus. ----
  const st = document.createElement('style');
  st.textContent = `.acm{position:fixed;z-index:60;min-width:240px;max-width:calc(100vw - 24px);margin:0;padding:6px;list-style:none;background:#262626;border:1px solid rgba(255,255,255,.08);border-radius:16px;box-shadow:0 18px 50px rgba(0,0,0,.5);color:#f5f5f5;font:500 14px/1.2 "Hanken Grotesk",system-ui,sans-serif;opacity:0;transform:translateY(-8px) scale(.98);transform-origin:top right;pointer-events:none;transition:opacity .24s cubic-bezier(.2,.7,.2,1),transform .28s cubic-bezier(.2,.7,.2,1)}
.acm.open{opacity:1;transform:none;pointer-events:auto}
.acm .who{padding:10px 12px 12px;border-bottom:1px solid rgba(255,255,255,.08);margin-bottom:6px}
.acm .who b{display:block;font-weight:500}.acm .who small{display:block;margin-top:4px;color:#a3a3a3;font-size:13px;font-weight:400;overflow:hidden;text-overflow:ellipsis}
.acm button,.acm a{display:block;width:100%;border:0;background:none;color:inherit;font:inherit;text-align:left;text-decoration:none;padding:11px 12px;border-radius:10px;cursor:pointer;box-sizing:border-box}
.acm [data-edit],.acm a[href="/#edit-services"]{display:flex;align-items:center;justify-content:space-between;gap:12px}
.acl{display:flex;align-items:center;flex:none}.acl:empty{display:none}
.acl img,.acl i{width:22px;height:22px;border-radius:50%;object-fit:cover;box-shadow:0 0 0 2px #262626;margin-left:-6px;flex:none}.acl img:first-child{margin-left:0}
.acl i{display:grid;place-items:center;background:#3a3a3a;color:#a3a3a3;font:500 10px/1 "Hanken Grotesk",system-ui,sans-serif;font-style:normal}
.acm button:hover,.acm a:hover,.acm button:focus-visible,.acm a:focus-visible{background:rgba(255,255,255,.07);outline:none}
@media(prefers-reduced-motion:reduce){.acm{transition:none}}`;
  document.head.appendChild(st);
  const acm = document.createElement('div');
  acm.className = 'acm'; acm.setAttribute('role', 'menu'); acm.hidden = true;
  document.body.appendChild(acm);
  const closeMenu = f => { acm.classList.remove('open'); btn && btn.setAttribute('aria-expanded', 'false'); setTimeout(() => { if (!acm.classList.contains('open')) acm.hidden = true }, 280); if (f && btn) btn.focus() };
  const openMenu = () => {
    const u = session.user, m = u.user_metadata || {};
    acm.innerHTML = '<div class="who"><b></b><small></small></div>' + (home ? '<button type="button" role="menuitem" data-edit><span>Update services</span><span class="acl"></span></button>' : '<a role="menuitem" href="/#edit-services"><span>Update services</span><span class="acl"></span></a>') + '<a role="menuitem" href="/watchlist">' + (window.WSLib && window.WSLib.groups().length ? 'Your watchlists' : 'Your watchlist') + '</a><button type="button" role="menuitem" data-out>Sign out</button>';
    acm.querySelector('b').textContent = m.full_name || m.name || 'Signed in';
    acm.querySelector('small').textContent = u.email || '';
    drawLogos();
    const r = btn.getBoundingClientRect();
    acm.style.top = (r.bottom + 8) + 'px'; acm.style.right = Math.max(12, innerWidth - r.right) + 'px';
    acm.hidden = false; requestAnimationFrame(() => acm.classList.add('open'));
    btn.setAttribute('aria-expanded', 'true');
    const first = acm.querySelector('[role=menuitem]'); first && first.focus({ preventScroll: true });
  };
  // The user's services as a small stack of logos next to "Update services" (up to 3, then +N).
  let myServices = null, svcLogos = null;
  const loadServices = async () => {
    if (!session) return;
    const [p, l] = await Promise.all([
      myServices ? null : sb.from('profiles').select('services').eq('id', session.user.id).maybeSingle().then(r => r.data, () => null),
      svcLogos ? null : fetch('/api/tmdb?providers=2').then(r => r.ok ? r.json() : null, () => null),
    ]);
    if (p) myServices = Array.isArray(p.services) ? p.services : [];
    if (l) svcLogos = l;
  };
  function drawLogos() {
    const el = acm.querySelector('.acl'); if (!el) return;
    const list = (home && savedList.length ? savedList : myServices || []).filter(k => svcLogos && svcLogos[k]);
    el.innerHTML = list.slice(0, 3).map(k => `<img src="https://image.tmdb.org/t/p/w92${svcLogos[k]}" alt="">`).join('') + (list.length > 3 ? `<i>+${list.length - 3}</i>` : '');
    if (!myServices || !svcLogos) loadServices().then(() => { if (acm.classList.contains('open')) { const e2 = acm.querySelector('.acl'); if (e2 && !e2.innerHTML) drawLogos() } });
  }
  if (btn) {
    btn.setAttribute('aria-haspopup', 'menu');
    // Capture phase, so the home page's "open the sign-in dialog" handler doesn't run while signed in.
    document.addEventListener('click', e => {
      if (e.target.closest('.acm')) return;
      if (session && e.target.closest('.nsign') === btn) { e.preventDefault(); e.stopImmediatePropagation(); acm.classList.contains('open') ? closeMenu() : openMenu(); return }
      if (acm.classList.contains('open')) closeMenu();
    }, true);
    addEventListener('keydown', e => { if (e.key === 'Escape' && acm.classList.contains('open')) closeMenu(true) });
    addEventListener('scroll', () => { if (acm.classList.contains('open')) closeMenu() }, { passive: true });
    acm.addEventListener('click', async e => {
      if (e.target.closest('[data-out]')) { closeMenu(); const { error } = await sb.auth.signOut(); if (!error) showToast('You’re signed out') }
      else if (e.target.closest('[data-edit]')) { closeMenu(); askServices && askServices(savedList) }
    });
  }

  // ---- The dialog (home page only) ----
  if (dlg) {
    const note = document.getElementById('signNote');
    const gb = dlg.querySelector('[data-p="google"]');
    gb.addEventListener('click', async () => {
      note.textContent = ''; gBusy(gb, true);
      try { sessionStorage.setItem('wsww-oauth', '1') } catch (e) {} // keep the current filters through the redirect
      try { sessionStorage.setItem('wsww-signin', '1') } catch (e) {} // say "Signed in" when they're back
      const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + '/' } });
      if (error) { gBusy(gb, false); note.textContent = 'Couldn’t reach Google. Please try again.' }
    });
    sb.auth.onAuthStateChange((ev, s) => { session = s; label(s); if (s && dlg.open && !dlg.querySelector('.sgn-svc:not([hidden]),.sgn-done:not([hidden])')) dlg.close(); if (ev === 'SIGNED_IN') syncIn() });
  } else {
    sb.auth.onAuthStateChange((ev, s) => { session = s; label(s) });
  }
  sb.auth.onAuthStateChange(() => dispatchEvent(new Event('wsauth')));

  // ---- Services (home page only) ----
  if (!home) return;
  let saved = null, timer = 0;
  // Nothing is saved until syncIn has read the account and the user has picked or skipped. Otherwise the home page's
  // first render would save "all services" and the account would look set up before it was asked.
  let ready = false, syncing = null, asking = false;
  // "Which services do you have?" (step 2 of the sign-in dialog). Done saves and filters to them; Skip leaves things as they are.
  askServices = function (pre, confirm) {
    if (!window.WSServices) { ready = true; return }
    asking = true;
    WSServices.open(pre, list => { asking = false; ready = true; if (list && list.length) { home.set(list); save(list, !confirm, !confirm) } }, { confirm: !!confirm }); // the first-time step has its own confirmation
  };
  function syncIn() { return syncing || (syncing = doSync().finally(() => { syncing = null })) }
  async function doSync() {
    if (!session || asking) return; // the step is already open from an earlier check
    ready = false;
    const uid = session.user.id;
    const { data } = await sb.from('profiles').select('services').eq('id', uid).maybeSingle();
    const have = data && Array.isArray(data.services) ? data.services : [];
    const cur = home.get(), showingAll = cur.length === home.all;
    saved = have.join(',');
    // Open with their saved services on a fresh visit, or when nothing is filtered yet (e.g. just back from Google).
    savedList = have;
    if (have.length) { ready = true; if (!home.keep || showingAll) home.set(have); return }
    // No services saved yet: ask once per account (Skip means we don't ask again on this device).
    const k = 'wsww-asked-' + uid;
    let asked = false; try { asked = !!localStorage.getItem(k); localStorage.setItem(k, '1') } catch (e) {}
    if (!asked) { askServices(showingAll ? [] : cur, true); return } // first time: end on the "You're all set" screen
    ready = true;
  }


  function save(list, notify, always) {
    if (!session || !ready) return;
    const v = list.join(',');
    if (v === saved) { if (always) showToast('Your services are saved'); return }
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const { error } = await sb.from('profiles').upsert({ id: session.user.id, services: list, updated_at: new Date().toISOString() });
      if (!error) { saved = v; savedList = list; myServices = list; if (notify) showToast('Your services are saved') }
      else { console.warn('Saving services failed:', error); if (notify) showToast('Couldn’t save your services. Please try again.', 'error') }
    }, 800);
  }
  // Toggling the filter pills is just browsing: saved services change only from the profile menu's services step.
  home.onChange = null;
  let justIn = false; try { justIn = !!sessionStorage.getItem('wsww-signin'); sessionStorage.removeItem('wsww-signin') } catch (e) {}
  if (session) syncIn().then(() => {
    if (justIn && !asking) showToast('Signed in as ' + firstName(session)); // first-timers get the services step instead
    if (location.hash === '#edit-services') { history.replaceState(history.state, '', location.pathname + location.search); askServices(savedList) }
  });
})();
