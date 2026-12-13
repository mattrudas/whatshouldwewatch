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


  // Toast (every page): a small pill, bottom middle, for sign in, sign out and saved services.
  const toast = document.createElement('div');
  toast.className = 'wtoast'; toast.setAttribute('role', 'status'); toast.setAttribute('aria-live', 'polite');
  toast.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg><span></span>';
  const tst = document.createElement('style');
  tst.textContent = `.wtoast{position:fixed;left:50%;bottom:28px;z-index:70;display:flex;align-items:center;gap:10px;padding:12px 18px 12px 14px;border-radius:999px;background:#262626;border:1px solid rgba(255,255,255,.08);box-shadow:0 18px 50px rgba(0,0,0,.45);color:#f5f5f5;font:500 14px/1 "Hanken Grotesk",system-ui,sans-serif;white-space:nowrap;opacity:0;transform:translate(-50%,10px);pointer-events:none;transition:opacity .3s ease,transform .4s cubic-bezier(.16,1,.3,1)}
.wtoast.on{opacity:1;transform:translate(-50%,0)}
.wtoast svg{width:18px;height:18px;flex:none;padding:3px;border-radius:50%;color:#15171A;background:linear-gradient(135deg,#F4F5F7 0%,#AEB3BB 45%,#E6E8EB 70%,#9EA3AB 100%)}
@media(prefers-reduced-motion:reduce){.wtoast{transition:opacity .2s;transform:translate(-50%,0)}}`;
  document.head.appendChild(tst); document.body.appendChild(toast);
  let toastT = 0;
  const showToast = text => { clearTimeout(toastT); toast.querySelector('span').textContent = text; toast.classList.add('on'); toastT = setTimeout(() => toast.classList.remove('on'), 2600) };

  // ---- Account menu (every page): signed in, the nav button opens a small dropdown like the filter menus. ----
  const st = document.createElement('style');
  st.textContent = `.acm{position:fixed;z-index:60;min-width:240px;max-width:calc(100vw - 24px);margin:0;padding:6px;list-style:none;background:#262626;border:1px solid rgba(255,255,255,.08);border-radius:16px;box-shadow:0 18px 50px rgba(0,0,0,.5);color:#f5f5f5;font:500 14px/1.2 "Hanken Grotesk",system-ui,sans-serif;opacity:0;transform:translateY(-8px) scale(.98);transform-origin:top right;pointer-events:none;transition:opacity .24s cubic-bezier(.2,.7,.2,1),transform .28s cubic-bezier(.2,.7,.2,1)}
.acm.open{opacity:1;transform:none;pointer-events:auto}
.acm .who{padding:10px 12px 12px;border-bottom:1px solid rgba(255,255,255,.08);margin-bottom:6px}
.acm .who b{display:block;font-weight:500}.acm .who small{display:block;margin-top:4px;color:#a3a3a3;font-size:13px;font-weight:400;overflow:hidden;text-overflow:ellipsis}
.acm button,.acm a{display:block;width:100%;border:0;background:none;color:inherit;font:inherit;text-align:left;text-decoration:none;padding:11px 12px;border-radius:10px;cursor:pointer;box-sizing:border-box}
.acm button:hover,.acm a:hover,.acm button:focus-visible,.acm a:focus-visible{background:rgba(255,255,255,.07);outline:none}
@media(prefers-reduced-motion:reduce){.acm{transition:none}}`;
  document.head.appendChild(st);
  const acm = document.createElement('div');
  acm.className = 'acm'; acm.setAttribute('role', 'menu'); acm.hidden = true;
  document.body.appendChild(acm);
  const closeMenu = f => { acm.classList.remove('open'); btn && btn.setAttribute('aria-expanded', 'false'); setTimeout(() => { if (!acm.classList.contains('open')) acm.hidden = true }, 280); if (f && btn) btn.focus() };
  const openMenu = () => {
    const u = session.user, m = u.user_metadata || {};
    acm.innerHTML = '<div class="who"><b></b><small></small></div>' + (home ? '<button type="button" role="menuitem" data-edit>Edit services</button>' : '<a role="menuitem" href="/#edit-services">Edit services</a>') + '<button type="button" role="menuitem" data-out>Sign out</button>';
    acm.querySelector('b').textContent = m.full_name || m.name || 'Signed in';
    acm.querySelector('small').textContent = u.email || '';
    const r = btn.getBoundingClientRect();
    acm.style.top = (r.bottom + 8) + 'px'; acm.style.right = Math.max(12, innerWidth - r.right) + 'px';
    acm.hidden = false; requestAnimationFrame(() => acm.classList.add('open'));
    btn.setAttribute('aria-expanded', 'true');
    const first = acm.querySelector('[role=menuitem]'); first && first.focus({ preventScroll: true });
  };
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
    dlg.querySelector('[data-p="google"]').addEventListener('click', async () => {
      note.textContent = 'Opening Google…';
      try { sessionStorage.setItem('wsww-oauth', '1') } catch (e) {} // keep the current filters through the redirect
      try { sessionStorage.setItem('wsww-signin', '1') } catch (e) {} // say "Signed in" when they're back
      const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + '/' } });
      if (error) note.textContent = 'Couldn’t reach Google. Please try again.';
    });
    sb.auth.onAuthStateChange((ev, s) => { session = s; label(s); if (s && dlg.open && !dlg.querySelector('.sgn-svc:not([hidden]),.sgn-done:not([hidden])')) dlg.close(); if (ev === 'SIGNED_IN') syncIn() });
  } else {
    sb.auth.onAuthStateChange((ev, s) => { session = s; label(s) });
  }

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
    WSServices.open(pre, list => { asking = false; ready = true; if (list && list.length) { home.set(list); save(list, !confirm) } }, { confirm: !!confirm }); // the first-time step has its own confirmation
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
    if (have.length) { ready = true; if (!home.keep || showingAll) home.set(have); else save(cur); return }
    // No services saved yet: ask once per account (Skip means we don't ask again on this device).
    const k = 'wsww-asked-' + uid;
    let asked = false; try { asked = !!localStorage.getItem(k); localStorage.setItem(k, '1') } catch (e) {}
    if (!asked) { askServices(showingAll ? [] : cur, true); return } // first time: end on the "You're all set" screen
    ready = true;
    if (!showingAll) save(cur); // they've filtered this visit: store what's on screen
  }


  function save(list, notify) {
    if (!session || !ready) return;
    const v = list.join(',');
    if (v === saved) return;
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const { error } = await sb.from('profiles').upsert({ id: session.user.id, services: list, updated_at: new Date().toISOString() });
      if (!error) { saved = v; savedList = list; if (notify) showToast('Your services are saved') }
    }, 800);
  }
  home.onChange = list => save(list, true); // the user changed the service pills
  let justIn = false; try { justIn = !!sessionStorage.getItem('wsww-signin'); sessionStorage.removeItem('wsww-signin') } catch (e) {}
  if (session) syncIn().then(() => {
    if (justIn && !asking) showToast('Signed in as ' + firstName(session)); // first-timers get the services step instead
    if (location.hash === '#edit-services') { history.replaceState(history.state, '', location.pathname + location.search); askServices(savedList) }
  });
})();
