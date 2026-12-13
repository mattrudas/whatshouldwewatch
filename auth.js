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
  const label = s => { if (btn) btn.textContent = s ? firstName(s) : 'Sign in' };

  const dlg = document.getElementById('signDlg');
  const home = window.WSHome; // set by index.html
  let session = (await sb.auth.getSession()).data.session;
  label(session);

  // ---- The dialog (home page only) ----
  if (dlg) {
    const pick = dlg.querySelector('.sgn:not(.sgn-acct):not(.sgn-svc)'), acct = dlg.querySelector('.sgn-acct'), note = document.getElementById('signNote');
    const paint = () => {
      pick.hidden = !!session; acct.hidden = !session;
      if (session) {
        const u = session.user, m = u.user_metadata || {};
        acct.querySelector('[data-name]').textContent = m.full_name || m.name || 'Signed in';
        acct.querySelector('[data-email]').textContent = u.email || '';
      }
    };
    paint();
    dlg.querySelector('[data-p="google"]').addEventListener('click', async () => {
      note.textContent = 'Opening Google…';
      try { sessionStorage.setItem('wsww-oauth', '1') } catch (e) {} // keep the current filters through the redirect
      const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + '/' } });
      if (error) note.textContent = 'Couldn’t reach Google. Please try again.';
    });
    dlg.querySelectorAll('[data-p="apple"],[data-p="email"]').forEach(b => b.addEventListener('click', () => { note.textContent = 'Coming soon. Google works today.' }));
    acct.querySelector('[data-signout]').addEventListener('click', async () => { await sb.auth.signOut(); dlg.close() });
    acct.querySelector('[data-svc-edit]').addEventListener('click', () => askServices(savedList));
    dlg.addEventListener('close', paint);
    sb.auth.onAuthStateChange((ev, s) => { session = s; label(s); paint(); if (ev === 'SIGNED_IN') syncIn() });
  } else {
    sb.auth.onAuthStateChange((ev, s) => { session = s; label(s) });
  }

  // ---- Services (home page only) ----
  if (!home) { if (dlg) dlg.querySelector('[data-svc-edit]').hidden = true; return }
  let saved = null, savedList = [], timer = 0;
  // Nothing is saved until syncIn has read the account and the user has picked or skipped. Otherwise the home page's
  // first render would save "all services" and the account would look set up before it was asked.
  let ready = false, syncing = null, asking = false;
  // "Which services do you have?" (step 2 of the sign-in dialog). Done saves and filters to them; Skip leaves things as they are.
  function askServices(pre) {
    if (!window.WSServices) { ready = true; return }
    asking = true;
    WSServices.open(pre, list => { asking = false; ready = true; if (list && list.length) { home.set(list); save(list) } });
  }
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
    if (!asked) { askServices(showingAll ? [] : cur); return }
    ready = true;
    if (!showingAll) save(cur); // they've filtered this visit: store what's on screen
  }
  function save(list) {
    if (!session || !ready) return;
    const v = list.join(',');
    if (v === saved) return;
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const { error } = await sb.from('profiles').upsert({ id: session.user.id, services: list, updated_at: new Date().toISOString() });
      if (!error) { saved = v; savedList = list }
    }, 800);
  }
  home.onChange = save;
  if (session) syncIn();
})();
