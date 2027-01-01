// Watchlist and ratings, on every page with movie and show cards.
// - Title page: "Add to watchlist" and "Mark as watched" buttons on the details row (#lib); "Mark as watched"
//   opens a small menu (same style as the card menu) to pick "Loved it" or "Not for me".
// - Cards (home rows, More like this, New this week, the watchlist page): a ⋯ button on hover opens a small
//   menu, styled like the account menu, with the same three actions. Touch screens (phones, tablets) don't get
//   the ⋯ button: pressing and holding a card opens the same menu as a sheet from the bottom of the screen.
// Saved per account in Supabase: `library` holds each title's current status, and every change is also
// appended to `library_events` (never edited), so recommendations can learn from the full history,
// including things people later undo. Every change confirms with the site's toast (auth.js).
// Signed out, any action opens the "Sign in to save" prompt (auth.js); the tap is remembered and finished
// after Google sends them back. Nothing shows until sign-in is live.
(() => {
  const ico = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const I = {
    add: ico('<path d="M6 4h12v16l-6-4-6 4z"/><path d="M12 8v5M9.5 10.5h5"/>'),
    on: ico('<path d="M6 4h12v16l-6-4-6 4z"/><path d="M9.5 10.5l2 2 3.5-3.5"/>'),
    up: ico('<path d="M7 11v9H4v-9z"/><path d="M7 11l4-7a2 2 0 0 1 2.9 2.2L13 10h5.5a2 2 0 0 1 2 2.4l-1.3 6A2 2 0 0 1 17.2 20H7"/>'),
    down: ico('<path d="M17 13V4h3v9z"/><path d="M17 13l-4 7a2 2 0 0 1-2.9-2.2L11 14H5.5a2 2 0 0 1-2-2.4l1.3-6A2 2 0 0 1 6.8 4H17"/>'),
    dots: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="6" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="18" cy="12" r="1.5"/></svg>',
    check: ico('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    more: ico('<path d="M9 6l6 6-6 6"/>'),
    down2: ico('<path d="M6 9l6 6 6-6"/>'),
    plus: ico('<path d="M12 5v14M5 12h14"/>'),
    x: ico('<path d="M6 6l12 12M18 6 6 18"/>'),
    group: ico('<circle cx="9" cy="8" r="3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><path d="M16 5.5a3 3 0 0 1 0 5M17.5 14a5 5 0 0 1 3 5"/>'),
  };
  // [status, menu label, menu label when on, icon, icon when on]
  const ACTIONS = [['watchlist', 'Add to watchlist', 'Saved to watchlist', I.add, I.on], ['loved', 'Loved it', 'Loved it', I.up, I.up], ['disliked', 'Not for me', 'Not for me', I.down, I.down]];
  const SAVED = { watchlist: 'Saved to watchlist', loved: 'Marked as watched: you loved it', disliked: 'Marked as watched: not for you' };

  const st = document.createElement('style');
  st.textContent = `.lib{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.lib .ic{display:flex}
.lib .lb{position:relative;isolation:isolate;overflow:hidden;display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 14px 0 10px;border-radius:999px;border:1px solid rgba(255,255,255,.22);background:rgba(11,11,11,.35);color:#fff;font:500 14px/1 "Hanken Grotesk",system-ui,sans-serif;white-space:nowrap;cursor:pointer;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);transition:color .3s cubic-bezier(.2,.7,.2,1),border-color .3s cubic-bezier(.2,.7,.2,1),background-color .2s,transform .15s cubic-bezier(.2,.7,.2,1)}
.lib .lb::before{content:'';position:absolute;inset:-1px;z-index:-1;border-radius:inherit;background:linear-gradient(135deg,#F4F5F7 0%,#AEB3BB 45%,#E6E8EB 70%,#9EA3AB 100%);opacity:0;transform:scale(.92);transition:opacity .3s cubic-bezier(.2,.7,.2,1),transform .35s cubic-bezier(.2,.7,.2,1)}
.lib .lb:hover{background-color:rgba(255,255,255,.1);border-color:rgba(255,255,255,.4)}
.lib .lb:active{transform:scale(.96)}
.lib .lb svg{width:18px;height:18px;flex:none}
.lib .lb[aria-pressed=true]{border-color:transparent;color:#15171A}
.lib .lb[aria-pressed=true]::before{opacity:1;transform:none}
.lib .lb[aria-pressed=true]:hover{filter:brightness(1.06)}
@keyframes libPop{0%{transform:scale(.6);opacity:.4}60%{transform:scale(1.15)}100%{transform:scale(1);opacity:1}}
.lib .lb .ic.pop svg{animation:libPop .4s cubic-bezier(.2,.7,.2,1)}
.lib .lb .tx-s{display:none}
@media(max-width:600px){.acts{width:100%;flex-wrap:nowrap}.acts>.lib:not([hidden]){display:contents}.acts .lb{flex:1 1 0;min-width:0;justify-content:center;padding:0 10px}.acts .lb .tx{display:none}.acts .lb .tx-s{display:inline}}
@media(prefers-reduced-motion:reduce){.lib .lb,.lib .lb::before{transition:none}.lib .lb .ic.pop svg{animation:none}}
.wsk-host{position:relative}
.wsk{position:absolute;top:8px;right:8px;z-index:3;width:32px;height:32px;border-radius:50%;border:0;padding:0;display:grid;place-items:center;background:rgba(10,10,10,.6);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);color:#fff;cursor:pointer;opacity:0;transition:opacity .2s,background-color .2s}
.wsk svg{width:18px;height:18px}.wsk:hover{background:rgba(10,10,10,.8)}
.wsk-host:hover .wsk,.wsk:focus-visible,.wsk[aria-expanded=true]{opacity:1}
@media(hover:none){.wsk{display:none}}
.wsm{position:fixed;z-index:60;width:250px;max-width:calc(100vw - 24px);margin:0;padding:6px;background:#262626;border:1px solid rgba(255,255,255,.08);border-radius:16px;box-shadow:0 18px 50px rgba(0,0,0,.5);color:#f5f5f5;font:500 14px/1.2 "Hanken Grotesk",system-ui,sans-serif;opacity:0;transform:translateY(-8px) scale(.98);transform-origin:top right;pointer-events:none;transition:opacity .24s cubic-bezier(.2,.7,.2,1),transform .28s cubic-bezier(.2,.7,.2,1)}
.wsm.open{opacity:1;transform:none;pointer-events:auto}
.wsm .hd{padding:10px 12px 12px;border-bottom:1px solid rgba(255,255,255,.08);margin-bottom:6px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wsm button{display:flex;align-items:center;gap:10px;width:100%;border:0;background:none;color:inherit;font:inherit;text-align:left;padding:11px 12px;border-radius:10px;cursor:pointer}
.wsm button:hover,.wsm button:focus-visible{background:rgba(255,255,255,.07);outline:none}
.wsm .sub-ar{display:flex;margin-left:auto;opacity:.6}.wsm .sub-ar svg{width:16px;height:16px}.wsm button[data-sub] .ck{margin-left:8px}
.wss{z-index:61;width:230px}.wsm .sep{height:1px;background:rgba(255,255,255,.08);margin:6px 0}
.lib .lb .lb-ar{display:flex;margin:0 -4px 0 2px;padding:4px;border-radius:50%;opacity:.75}.lib .lb .lb-ar:hover{background:rgba(127,127,127,.2);opacity:1}.lib .lb .lb-ar svg{width:16px;height:16px}
.wsm button svg{width:18px;height:18px;flex:none}.wsm button .ck{margin-left:auto;display:flex;opacity:0}.wsm button[aria-checked=true] .ck{opacity:1}
/* Press and hold on touch screens: the same menu as a sheet. The cards turn off the browser's own long-press link menu. */
a.tile,a.mt,a.tile *,a.mt *{-webkit-touch-callout:none!important}
@media(hover:none){a.tile,a.mt{-webkit-user-select:none;user-select:none;-webkit-user-drag:none}}
.wsm-bg{position:fixed;inset:0;z-index:59;background:rgba(8,8,10,.6);opacity:0;pointer-events:none;touch-action:none;transition:opacity .28s ease}
.wsm-bg.open{opacity:1;pointer-events:auto}
.wsm.sheet{top:auto;bottom:0;left:0;right:0;width:100%;max-width:520px;max-height:80vh;margin:0 auto;box-sizing:border-box;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;padding:8px 8px calc(12px + env(safe-area-inset-bottom));border-width:1px 0 0;border-radius:20px 20px 0 0;font-size:16px;opacity:1;transform:translateY(105%);transition:transform .28s cubic-bezier(.4,0,.2,1)}
.wsm.sheet::-webkit-scrollbar{display:none}
.wsm.sheet.open{transform:none;transition:transform .42s cubic-bezier(.2,.7,.2,1)}
.wsm.sheet .hd{padding:14px 12px 16px}.wsm.sheet button{min-height:52px;gap:12px;padding:0 12px}.wsm.sheet button svg{width:20px;height:20px}
.wsm.sheet .sub-ar{align-self:stretch;align-items:center;justify-content:center;width:52px;margin-right:-12px}
@media(prefers-reduced-motion:reduce){.wsm,.wsk,.wsm-bg,.wsm.sheet,.wsm.sheet.open{transition:none}}`;
  document.head.appendChild(st);

  // ---- Data ----
  const rows = new Map(); // title id -> status, for the signed-in user
  let uid, loading = null; // uid is undefined until the first load, so a signed-out (null) first load still runs
  const A = () => window.WSAuth;
  const changed = () => dispatchEvent(new Event('wslib'));
  // Vercel Analytics custom events for shared lists (the funnel: list created -> invite copied -> invite opened -> joined -> titles added).
  const track = (name, data) => { try { window.va && window.va('event', { name, data }) } catch (e) {} };
  window.WSTrack = track;
  // Shared lists (/together) the user belongs to, and which titles each one has. Empty for almost everyone,
  // and then nothing about them shows.
  let groups = []; const gItems = new Map(); // list id -> Set of title ids
  // When each list last changed, so the "Add to a list" pop-up puts the one they're using first.
  // groups[i].at for shared lists; myAt for their own watchlist.
  let myAt = '';
  const stamp = () => new Date().toISOString();
  // Signed in? (the "Add to a list" pop-up, with "New shared list", is for signed-in people.)
  const signed = () => { const a = A(); return !!(a && a.session) };
  let groupsReady = false;
  async function loadGroups(a, u) {
    groups = []; gItems.clear(); groupsReady = false;
    const { data } = await a.sb.from('list_members').select('list_id, joined_at, lists(name, created_at)').eq('user_id', u);
    groups = (data || []).filter(r => r.lists).map(r => ({ id: r.list_id, name: r.lists.name, at: r.joined_at || r.lists.created_at || '' }));
    if (!groups.length) { groupsReady = true; afterGroups(); changed(); return }
    const { data: it } = await a.sb.from('list_items').select('list_id,title_id,created_at').in('list_id', groups.map(g => g.id));
    for (const g of groups) gItems.set(g.id, new Set());
    for (const r of it || []) { if (!gItems.get(r.list_id)) continue; gItems.get(r.list_id).add(r.title_id); const g = groups.find(x => x.id === r.list_id); if (r.created_at > g.at) g.at = r.created_at }
    groupsReady = true; afterGroups();
    changed();
  }
  async function toggleGroup(lid, id, info) {
    const a = A(), s = a && a.session, g = groups.find(x => x.id === lid); if (!s || !g || !id) return;
    const set = gItems.get(lid), had = set.has(id);
    had ? set.delete(id) : set.add(id); g.at = stamp(); changed();
    const { error } = had
      ? await a.sb.from('list_items').delete().eq('list_id', lid).eq('title_id', id)
      : await a.sb.from('list_items').insert({ list_id: lid, title_id: id, title: (info.title || '').slice(0, 160), poster: info.poster || null, added_by: s.user.id, added_by_name: (s.user.user_metadata && (s.user.user_metadata.full_name || s.user.user_metadata.name) || '').split(' ')[0] || null });
    if (error) { had ? set.add(id) : set.delete(id); changed(); a.toast('Couldn’t save that. Please try again.', 'error'); return }
    a.toast(had ? `Removed from ${g.name}` : `Added to ${g.name}`);
    if (!had) track('Added to shared list', { page: location.pathname.split('/')[1] || 'home' });
  }
  function load() {
    const a = A(); if (!a) return;
    const s = a.session, u = s ? s.user.id : null;
    if (u === uid) return loading;
    uid = u; rows.clear(); changed();
    if (!u) return;
    loading = (async () => {
      const { data } = await a.sb.from('library').select('title_id,status,updated_at').eq('user_id', u);
      for (const r of data || []) { rows.set(r.title_id, r.status); if (r.status === 'watchlist' && r.updated_at > myAt) myAt = r.updated_at }
      changed();
      loadGroups(a, u).catch(() => {});
      // Finish the tap that sent them to sign in.
      let p = null; try { p = JSON.parse(sessionStorage.getItem('wsww-pending') || 'null'); sessionStorage.removeItem('wsww-pending'); sessionStorage.removeItem('wsww-signin') } catch (e) {}
      if (p && p.id && SAVED[p.status] && rows.get(p.id) !== p.status) set(p.id, p.status, p.info || {}, p.src || 'card');
    })();
    return loading;
  }

  // to: 'watchlist' | 'loved' | 'disliked' | null (remove). info: { title, poster }. src: where the tap happened.
  async function set(id, to, info, src) {
    const a = A(), s = a && a.session; if (!s) return;
    const prev = rows.get(id) || null;
    if (to === 'watchlist' || prev === 'watchlist') myAt = stamp();
    to ? rows.set(id, to) : rows.delete(id); changed(); // show it right away; put it back if saving fails
    const now = new Date().toISOString();
    const { error } = to
      ? await a.sb.from('library').upsert({ user_id: s.user.id, title_id: id, status: to, title: (info.title || '').slice(0, 160), poster: info.poster || null, updated_at: now })
      : await a.sb.from('library').delete().eq('user_id', s.user.id).eq('title_id', id);
    if (error) { prev ? rows.set(id, prev) : rows.delete(id); changed(); console.warn('Saving to library failed:', error); a.toast('Couldn’t save that. Please try again.', 'error'); return }
    a.toast(to ? SAVED[to] : prev === 'watchlist' ? 'Removed from your watchlist' : 'Removed from watched');
    // History for recommendations. Best effort: a failed log never undoes the save.
    a.sb.from('library_events').insert({ user_id: s.user.id, title_id: id, action: to || 'removed', prev_status: prev, source: src, path: location.pathname }).then(() => {}, () => {});
  }
  // One tap from a button or menu item: signed out -> prompt; the active choice again -> undo.
  function act(id, to, info, src) {
    const a = A(); if (!a || !id) return;
    if (!a.session) { a.prompt(to === 'watchlist' ? 'watchlist' : 'rate', { id, status: to, info, src }); return }
    set(id, rows.get(id) === to ? null : to, info, src);
  }
  // "New shared list" modal (Your watchlists gallery, /together): a name, then Make list. Resolves with the new list's
  // id, or null if they close it. Same look as the "Sign in to save" prompt (auth.js).
  let ndlg = null;
  // The same modal renames a list: newList({ id, name }) -> resolves with the new name, or null.
  function newList(edit) {
    const a = A(); if (!a || !a.session) { a && a.prompt('watchlist'); return Promise.resolve(null) }
    if (!ndlg) {
      const st2 = document.createElement('style');
      st2.textContent = `dialog.wsn{border:0;padding:0;border-radius:20px;background:#252525;color:#f5f5f5;width:min(420px,calc(100vw - 32px));box-shadow:0 30px 80px rgba(0,0,0,.45);font-family:"Hanken Grotesk",system-ui,sans-serif}
dialog.wsn::backdrop{background:rgba(8,8,10,.6);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px)}
.wsn .x{position:absolute;top:14px;right:14px;width:36px;height:36px;border-radius:50%;border:0;background:rgba(255,255,255,.05);color:#f5f5f5;cursor:pointer;display:grid;place-items:center}.wsn .x svg{width:18px;height:18px}
.wsn form{padding:36px 32px 32px}.wsn h2{font:500 24px/1.2 "Hanken Grotesk",system-ui,sans-serif;margin:0 0 6px}.wsn p{margin:0;color:#a3a3a3;font-size:15px;line-height:1.5}
.wsn input{display:block;width:100%;box-sizing:border-box;height:48px;margin-top:24px;padding:0 18px;border-radius:12px;border:1px solid #333;background:#1c1c1c;color:#f5f5f5;font:400 16px/1 "Hanken Grotesk",system-ui,sans-serif}.wsn input:focus{outline:none;border-color:#a3a3a3}
.wsn .go{display:flex;align-items:center;justify-content:center;width:100%;height:48px;margin-top:12px;border:0;border-radius:999px;background:linear-gradient(135deg,#F4F5F7 0%,#AEB3BB 45%,#E6E8EB 70%,#9EA3AB 100%);color:#15171A;font:500 15px/1 "Hanken Grotesk",system-ui,sans-serif;cursor:pointer}.wsn .go:hover{filter:brightness(1.06)}.wsn .go:disabled{opacity:.6;cursor:default}
.wsn .n{margin-top:12px;font-size:13px;color:#a3a3a3}.wsn .n:empty{display:none}`;
      document.head.appendChild(st2);
      ndlg = document.createElement('dialog'); ndlg.className = 'wsn'; ndlg.setAttribute('aria-labelledby', 'wsnH');
      ndlg.innerHTML = '<button class="x" type="button" data-close aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button><form><h2 id="wsnH"></h2><p></p><input name="n" maxlength="60" placeholder="Like “Movie night”" required autocomplete="off" aria-label="List name"><button class="go" type="submit"></button><div class="n" role="status"></div></form>';
      document.body.appendChild(ndlg);
      ndlg.addEventListener('click', e => { if (e.target === ndlg || e.target.closest('[data-close]')) ndlg.close() });
      ndlg.addEventListener('close', () => { const r = ndlg._res; ndlg._res = null; r && r(ndlg._id || null) });
      ndlg.querySelector('form').addEventListener('submit', async e => {
        e.preventDefault();
        const f = e.target, v = f.n.value.trim(), b = f.querySelector('.go'), note = f.querySelector('.n'); if (!v) return;
        const ed = ndlg._edit, label = b.textContent; b.disabled = true; b.textContent = ed ? 'Saving…' : 'Making…'; note.textContent = '';
        if (ed) {
          const { error } = await A().sb.from('lists').update({ name: v.slice(0, 60) }).eq('id', ed.id);
          b.disabled = false; b.textContent = label;
          if (error) { note.textContent = 'Couldn’t save the name. Please try again.'; return }
          ndlg._id = v.slice(0, 60); const g = groups.find(x => x.id === ed.id); if (g) { g.name = ndlg._id; changed() }
          ndlg.close(); return;
        }
        const { data: id, error } = await A().sb.rpc('create_list', { list_name: v });
        b.disabled = false; b.textContent = label;
        if (error || !id) { note.textContent = 'Couldn’t make the list. Please try again.'; return }
        ndlg._id = id; groups.push({ id, name: v.slice(0, 60) }); gItems.set(id, new Set()); changed();
        track('List created', { page: location.pathname.split('/')[1] || 'home' });
        ndlg.close();
      });
    }
    ndlg._id = null; ndlg._edit = edit && edit.id ? edit : null; ndlg.querySelector('form').reset(); ndlg.querySelector('.n').textContent = '';
    ndlg.querySelector('h2').textContent = ndlg._edit ? 'Edit watchlist' : 'New shared list';
    ndlg.querySelector('p').textContent = ndlg._edit ? 'Change the list’s name. Everyone on it will see the new one.' : 'Name it, then send the invite link to your friends.';
    ndlg.querySelector('.go').textContent = ndlg._edit ? 'Save' : 'Make list';
    if (ndlg._edit) ndlg.querySelector('input').value = ndlg._edit.name || '';
    return new Promise(res => { ndlg._res = res; ndlg.showModal(); ndlg.querySelector('input').focus() });
  }
  // ---- Home page: one card inviting people to make a shared watchlist ----
  // Movies tab only (not TV or Sports). Shown after "Trending today" to people signed out, or signed in with no shared lists yet; hidden once they're
  // in a list or close it. Signed out, its button signs them in and opens "New shared list" on the way back.
  const PX = 'wsww-promo-x', PN = 'wsww-newlist';
  const ls = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v) } catch (e) { return null } };
  function afterGroups() {
    let want = false; try { want = sessionStorage.getItem(PN) === '1'; if (want) sessionStorage.removeItem(PN) } catch (e) {}
    if (want && signed()) newList().then(id => { if (id) location.href = '/together?list=' + encodeURIComponent(id) });
    promo();
  }
  function promo() {
    const out = document.getElementById('out'), q = new URLSearchParams(location.search);
    if (!out || location.pathname !== '/' || q.has('q') || q.has('list')) return;
    const a = A(), kd = document.getElementById('kind'),
      want = !!a && !!kd && kd.value === 'movie' && ls(PX) !== '1' && (!a.session || (groupsReady && !groups.length));
    let el = document.getElementById('tgPromo');
    if (!want) { if (el) el.remove(); return }
    const anchor = out.querySelector('section[aria-label="Trending today"]') || out.querySelectorAll('section.row')[1] || out.querySelector('section.row');
    if (!anchor) return;
    if (!el) {
      if (!document.getElementById('tgpCss')) { const st2 = document.createElement('style'); st2.id = 'tgpCss'; st2.textContent = `.tgp{max-width:calc(var(--max,1600px) + 2*var(--gut,64px));margin:clamp(40px,5vw,64px) auto 0;padding:0 calc(var(--gut,64px)/2) 0 var(--gut,64px);box-sizing:border-box}
.tgp-in{position:relative;display:flex;align-items:center;gap:28px;padding:28px 44px 28px 28px;border-radius:20px;background:linear-gradient(110deg,rgba(91,43,224,.16),rgba(255,255,255,.03) 45%,rgba(229,9,20,.08));border:1px solid rgba(255,255,255,.08)}
.tgp-fan{position:relative;flex:none;width:112px;height:96px}.tgp-fan i{position:absolute;bottom:14px;left:34px;width:44px;height:66px;border-radius:7px;background:#2b2b2b center/cover;box-shadow:0 8px 18px rgba(0,0,0,.45);border:1.5px solid rgba(255,255,255,.14);transform-origin:50% 90%}
.tgp-fan i:nth-child(1){transform:translateX(-30px) rotate(-10deg)}.tgp-fan i:nth-child(3){transform:translateX(30px) rotate(10deg)}.tgp-fan i:nth-child(2){z-index:2;transform:translateY(-6px)}
.tgp-tx{flex:1;min-width:0}.tgp-tx b{display:block;font:500 20px/1.25 "Hanken Grotesk",system-ui,sans-serif;color:#f5f5f5}.tgp-tx span{display:block;margin-top:4px;color:#a3a3a3;font-size:15px;line-height:1.45}
.tgp-go{flex:none;height:44px;padding:0 20px;border:0;border-radius:999px;background:linear-gradient(135deg,#F4F5F7 0%,#AEB3BB 45%,#E6E8EB 70%,#9EA3AB 100%);color:#15171A;font:500 15px/1 "Hanken Grotesk",system-ui,sans-serif;cursor:pointer}.tgp-go:hover{filter:brightness(1.06)}
.tgp-x{position:absolute;top:10px;right:10px;width:28px;height:28px;border-radius:50%;border:0;background:none;color:#a3a3a3;cursor:pointer;display:grid;place-items:center}.tgp-x:hover{background:rgba(255,255,255,.06);color:#f5f5f5}.tgp-x svg{width:16px;height:16px}
@media(max-width:720px){.tgp{padding:0 var(--gut,20px)}.tgp-in{flex-wrap:wrap;gap:16px;padding:20px;}.tgp-fan{display:none}.tgp-tx{flex-basis:100%;padding-right:24px}.tgp-go{width:100%}}`; document.head.appendChild(st2) }
      el = document.createElement('aside'); el.id = 'tgPromo'; el.className = 'tgp'; el.setAttribute('aria-label', 'Shared watchlists');
      el.innerHTML = '<div class="tgp-in"><div class="tgp-fan" aria-hidden="true"><i></i><i></i><i></i></div><div class="tgp-tx"><b>Movie night? Make a shared watchlist</b><span>Pick what to watch with friends. Everyone adds their picks, everyone sees the list.</span></div><button type="button" class="tgp-go">Make a shared list</button><button type="button" class="tgp-x" aria-label="Hide this">' + I.x + '</button></div>';
      el.querySelector('.tgp-x').onclick = () => { ls(PX, '1'); track('Shared list promo hidden', {}); el.remove() };
      el.querySelector('.tgp-go').onclick = async () => {
        const a2 = A(); track('Shared list promo clicked', { signedIn: a2 && a2.session ? 'yes' : 'no' });
        if (!a2 || !a2.session) { try { sessionStorage.setItem(PN, '1') } catch (e) {} a2 && a2.prompt('watchlist'); return }
        const id = await newList(); if (id) location.href = '/together?list=' + encodeURIComponent(id);
      };
    }
    if (anchor.nextElementSibling !== el) anchor.after(el);
    // The fan: three posters from the row above, once they've loaded.
    const imgs = [...anchor.querySelectorAll('img.art')].map(i => i.currentSrc || i.src).filter(x => /image\.tmdb\.org/.test(x)).slice(0, 3);
    el.querySelectorAll('.tgp-fan i').forEach((n, i) => { if (imgs[i] && !n.style.backgroundImage) n.style.backgroundImage = `url("${imgs[i]}")` });
  }
  { const out = document.getElementById('out'); if (out) { new MutationObserver(() => promo()).observe(out, { childList: true }); addEventListener('wsauth', () => setTimeout(promo, 0)); setTimeout(promo, 1500); setTimeout(promo, 4000) } }
  window.WSLib = { status: id => rows.get(id) || null, act, groups: () => groups, newList };

  // ---- Title page: buttons on the details row ----
  const box = document.getElementById('lib');
  const tid = (window.__T && window.__T.id) || '';
  const titleInfo = () => {
    const img = document.querySelector('#poster img'), m = img && img.src.match(/\/t\/p\/w\d+(\/[^?#]+)/);
    return { title: document.getElementById('t').textContent || '', poster: m ? m[1] : null };
  };
  function drawBox() {
    if (!box || !/^(movie|tv)\/\d+$/.test(tid) || !A()) return;
    box.hidden = false;
    if (!box.firstChild) box.innerHTML = `<button type="button" class="lb" data-a="watchlist" aria-pressed="false"><span class="ic"></span><span class="tx"></span><span class="tx-s" aria-hidden="true"></span></button><button type="button" class="lb" data-w aria-haspopup="menu" aria-expanded="false" aria-pressed="false"><span class="ic"></span><span class="tx"></span><span class="tx-s" aria-hidden="true"></span></button>`;
    const cur = rows.get(tid), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const watched = cur === 'loved' || cur === 'disliked';
    const set1 = (b, on, icon, txt, short) => {
      const first = !b.querySelector('.tx').textContent;
      if (!first && b.getAttribute('aria-pressed') === String(on) && b.querySelector('.tx').textContent === txt) return;
      const w0 = b.offsetWidth;
      b.setAttribute('aria-pressed', on);
      b.querySelector('.ic').innerHTML = icon;
      b.querySelector('.tx').textContent = txt;
      b.querySelector('.tx-s').textContent = short;
      if (first || still) return;
      // Labels change length ("Add to watchlist" -> "Saved to watchlist"): glide the width instead of jumping.
      const w1 = b.offsetWidth;
      if (w0 !== w1) b.animate([{ width: w0 + 'px' }, { width: w1 + 'px' }], { duration: 320, easing: 'cubic-bezier(.2,.7,.2,1)' });
      const ic = b.querySelector('.ic'); ic.classList.remove('pop'); void ic.offsetWidth; if (on) ic.classList.add('pop');
    };
    set1(box.querySelector('[data-a=watchlist]'), cur === 'watchlist', cur === 'watchlist' ? I.on : I.add, cur === 'watchlist' ? 'Saved to watchlist' : 'Add to watchlist', cur === 'watchlist' ? 'Saved' : 'Watchlist');
    // In a shared list: a small arrow on "Add to watchlist" opens the lists (hovering the button does too).
    const wb = box.querySelector('[data-a=watchlist]'); let ar = wb.querySelector('.lb-ar');
    if (signed() && !ar) { wb.insertAdjacentHTML('beforeend', `<span class="lb-ar" data-sub role="button" aria-label="Add to a list" aria-haspopup="menu">${I.down2}</span>`) }
    else if (!signed() && ar) ar.remove();
    set1(box.querySelector('[data-w]'), watched, cur === 'disliked' ? I.down : watched ? I.up : I.check, cur === 'loved' ? 'Watched: loved it' : cur === 'disliked' ? 'Watched: not for me' : 'Mark as watched', cur === 'loved' ? 'Loved it' : cur === 'disliked' ? 'Not for me' : 'Watched');
  }
  if (box) box.addEventListener('click', e => {
    const arw = e.target.closest('.lb-ar');
    if (arw) { e.stopPropagation(); const wb = arw.closest('.lb'); subFor && subFor.anchor === wb ? closeSub() : openSub(wb, { id: tid, info: titleInfo() }, 'below'); return }
    const w = e.target.closest('[data-w]');
    if (w) { e.stopPropagation(); const same = menuFor && menuFor.btn === w; closeMenu(); if (!same) openWatched(w); return }
    const b = e.target.closest('[data-a]'); if (b) act(tid, b.dataset.a, titleInfo(), 'title');
  });

  // ---- Cards: ⋯ button on hover, then a menu ----
  const CARDS = 'a.tile[data-t], a.mt[href^="/title?"]';
  let press = null; // the card being pressed: { a, x, y, t, t0, href, held }
  const cardId = a => { const m = (a.getAttribute('href') || (press && press.a === a && press.href) || '').match(/[?&]id=((?:movie|tv)\/\d+)/); return m ? m[1] : '' };
  const cardInfo = a => {
    const img = a.querySelector('img.pst, .art img, img[src*="/t/p/w"]'), m = img && img.src.match(/\/t\/p\/w\d+(\/[^?#]+)/);
    const name = a.dataset.t || (a.querySelector('b, .ti') || {}).textContent || '';
    return { title: name.trim(), poster: m ? m[1] : null };
  };
  const addKebab = a => {
    if (!a || a.querySelector('.wsk') || !A()) return;
    const host = a.querySelector(':scope > .ph') || a;
    host.classList.add('wsk-host');
    host.insertAdjacentHTML('beforeend', `<button type="button" class="wsk" aria-haspopup="menu" aria-expanded="false" aria-label="More options for ${(cardInfo(a).title || 'this title').replace(/"/g, '&quot;')}">${I.dots}</button>`);
  };
  document.addEventListener('pointerover', e => addKebab(e.target.closest && e.target.closest(CARDS)), { passive: true });
  document.addEventListener('focusin', e => addKebab(e.target.closest && e.target.closest(CARDS)));
  // Touch screens have no hover: give every card its button.
  if (matchMedia('(hover: none)').matches) {
    const all = () => document.querySelectorAll(CARDS).forEach(addKebab);
    new MutationObserver(all).observe(document.body, { childList: true, subtree: true });
    addEventListener('wsauth', all);
  }

  const menu = document.createElement('div');
  menu.className = 'wsm'; menu.setAttribute('role', 'menu'); menu.hidden = true;
  let menuFor = null; // { a, btn, id, info, sheet }
  const bg = document.createElement('div'); bg.className = 'wsm-bg'; // dims the page behind the sheet
  const closeMenu = f => {
    closeSub(); if (!menuFor) return; const b = menuFor.btn; menuFor = null;
    menu.classList.remove('open'); bg.classList.remove('open'); b.setAttribute('aria-expanded', 'false');
    setTimeout(() => { if (!menu.classList.contains('open')) menu.hidden = true }, 280);
    if (f) b.focus();
  };
  const drawMenu = () => {
    if (!menuFor) return; const cur = rows.get(menuFor.id);
    menu.innerHTML = `<div class="hd"></div>` + ACTIONS.filter(([k]) => !menuFor.only || menuFor.only.includes(k)).map(([k, off, on, i]) => `<button type="button" role="menuitemcheckbox" aria-checked="${cur === k}" data-a="${k}">${i}<span>${menuFor.only ? (k === 'loved' ? 'Loved it' : 'Not for me') : cur === k ? on : off}</span><span class="ck">${I.check}</span></button>`).join('');
    // In a shared list: "Add to watchlist" gets an arrow, and hovering it (or tapping the arrow) opens the lists.
    const wr = !menuFor.only && signed() && menu.querySelector('[data-a=watchlist]');
    if (wr) { wr.setAttribute('data-sub', ''); wr.setAttribute('aria-haspopup', 'menu'); wr.insertAdjacentHTML('beforeend', `<span class="sub-ar" data-subtap>${I.more}</span>`) }
    if (subFor) drawSub();
    menu.querySelector('.hd').textContent = menuFor.hd || menuFor.info.title;
  };
  async function openMenu(a, btn, sheet) {
    if (!document.body.contains(menu)) document.body.appendChild(menu);
    const info = cardInfo(a);
    menuFor = { a, btn, id: cardId(a), info, sheet }; menu.style.cssText = ''; menu.classList.toggle('sheet', !!sheet); drawMenu();
    menu.hidden = false;
    if (sheet) { if (!bg.isConnected) document.body.appendChild(bg); void bg.offsetWidth }
    else {
      const r = btn.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight;
      menu.style.top = (r.bottom + 8 + h > innerHeight - 12 ? Math.max(12, r.top - 8 - h) : r.bottom + 8) + 'px';
      menu.style.left = Math.max(12, Math.min(r.right - w, innerWidth - w - 12)) + 'px';
    }
    requestAnimationFrame(() => { if (!menuFor) return; menu.classList.add('open'); if (sheet) bg.classList.add('open') });
    btn.setAttribute('aria-expanded', 'true');
    const first = menu.querySelector('[role=menuitemcheckbox]'); first && first.focus({ preventScroll: true });
    // Home cards without a TMDB id yet: look it up (and the poster) before saving.
    if (!menuFor.id) {
      const ty = a.dataset.ty === 'tv' ? 'tv' : 'movie';
      try { const j = await fetch(`/api/tmdb?title=${encodeURIComponent(info.title)}&type=${ty}`).then(r => r.ok ? r.json() : null); if (j && j.id && menuFor && menuFor.a === a) { menuFor.id = j.id; if (!info.poster) info.poster = j.poster; drawMenu() } } catch (e) {}
    }
  }
  // Press and hold a card (touch only): the menu as a sheet. Moving the finger (scrolling) cancels it, and letting
  // go afterwards doesn't open the title.
  // iOS shows its own link preview for anything with an href, sometimes even with -webkit-touch-callout off. So once a
  // touch lasts longer than a quick tap, the card stops being a link until the finger lifts.
  const endPress = () => { const p = press; if (!p) return; clearTimeout(p.t); clearTimeout(p.t0); if (p.href) p.a.setAttribute('href', p.href); press = null };
  const onMove = e => {
    if (!press) return;
    if (press.held) { if (e.cancelable) e.preventDefault(); return }
    const p = e.touches[0]; if (Math.hypot(p.clientX - press.x, p.clientY - press.y) > 10) endPress();
  };
  const onEnd = e => {
    const p = press; endPress(); if (!p || !p.href || !e.cancelable) return;
    e.preventDefault(); if (!p.held) p.a.click(); // a slow tap still opens the title
  };
  document.addEventListener('touchstart', e => {
    endPress();
    const a = e.touches.length === 1 && e.target.closest && e.target.closest(CARDS); if (!a || !A()) return;
    const p = press = { a, x: e.touches[0].clientX, y: e.touches[0].clientY, held: false };
    const o = { passive: false };
    a.addEventListener('touchmove', onMove, o); a.addEventListener('touchend', onEnd, o); a.addEventListener('touchcancel', endPress);
    p.t0 = setTimeout(() => { if (press !== p) return; p.href = a.getAttribute('href'); a.removeAttribute('href') }, 120);
    p.t = setTimeout(() => { if (press !== p || !a.isConnected) return; p.held = true; addKebab(a); openMenu(a, a.querySelector('.wsk'), true) }, 450);
  }, { passive: true });
  // The browser's own long-press menu and link drag would otherwise open on top.
  ['contextmenu', 'dragstart'].forEach(t => document.addEventListener(t, e => { if (press && press.a.contains(e.target)) e.preventDefault() }));
  // The page behind the sheet stays put.
  bg.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

  // Title page: "Mark as watched" -> Loved it / Not for me.
  // ---- Shared lists pop-up: beside the menu's "Add to watchlist" row, or under the title page's button ----
  const sub = document.createElement('div');
  sub.className = 'wsm wss'; sub.setAttribute('role', 'menu'); sub.hidden = true;
  let subFor = null, subT = 0; // { anchor, id, info }
  const drawSub = () => {
    if (!subFor) return;
    // Their own watchlist and every shared list, the most recently changed first.
    const all = [{ id: '', name: 'Your watchlist', at: myAt, on: rows.get(subFor.id) === 'watchlist' }, ...groups.map(g => ({ ...g, on: !!(gItems.get(g.id) && gItems.get(g.id).has(subFor.id)) }))].sort((x, y) => (y.at || '').localeCompare(x.at || ''));
    sub.innerHTML = '<div class="hd">Add to a list</div>' + all.map(g => g.id ? `<button type="button" role="menuitemcheckbox" aria-checked="${g.on}" data-l="${g.id}">${I.group}<span></span><span class="ck">${I.check}</span></button>` : `<button type="button" role="menuitemcheckbox" aria-checked="${g.on}" data-mine>${I.add}<span>Your watchlist</span><span class="ck">${I.check}</span></button>`).join('');
    // Last: make a new shared list with this title in it.
    sub.insertAdjacentHTML('beforeend', `<div class="sep"></div><button type="button" role="menuitem" data-newl>${I.plus}<span>New shared list</span></button>`);
    groups.forEach(g => { const b = sub.querySelector(`[data-l="${g.id}"] span`); if (b) b.textContent = g.name });
  };
  function openSub(anchor, ctx, side) {
    clearTimeout(subT);
    if (!signed() || !ctx.id) return;
    if (subFor && subFor.anchor === anchor) return;
    if (!document.body.contains(sub)) document.body.appendChild(sub);
    subFor = { anchor, ...ctx }; drawSub(); sub.style.cssText = '';
    const sheet = !!(menuFor && menuFor.sheet); sub.classList.toggle('sheet', sheet); sub.hidden = false;
    if (sheet) { void sub.offsetWidth; requestAnimationFrame(() => sub.classList.add('open')); return }
    const r = anchor.getBoundingClientRect(), w = sub.offsetWidth, hh = sub.offsetHeight;
    if (side === 'below') { sub.style.top = Math.min(r.bottom + 8, innerHeight - hh - 12) + 'px'; sub.style.left = Math.max(12, Math.min(r.left, innerWidth - w - 12)) + 'px'; sub.style.transformOrigin = 'top left' }
    else { const right = r.right + 6 + w < innerWidth - 12; sub.style.left = (right ? r.right + 6 : Math.max(12, r.left - 6 - w)) + 'px'; sub.style.top = Math.max(12, Math.min(r.top - 6, innerHeight - hh - 12)) + 'px'; sub.style.transformOrigin = right ? 'top left' : 'top right' }
    requestAnimationFrame(() => sub.classList.add('open'));
  }
  function closeSub(later) {
    clearTimeout(subT);
    const go = () => { if (!subFor) return; subFor = null; sub.classList.remove('open'); setTimeout(() => { if (!sub.classList.contains('open')) sub.hidden = true }, 280) };
    later ? (subT = setTimeout(go, 250)) : go();
  }
  // Hover: the menu row or the title page button opens it; leaving both closes it after a moment.
  menu.addEventListener('pointerover', e => {
    if (e.pointerType === 'touch') return;
    const r = e.target.closest('[data-sub]'), it = e.target.closest('button');
    if (r && menuFor) openSub(r, { id: menuFor.id, info: menuFor.info }, 'right'); else if (it) closeSub();
  });
  sub.addEventListener('pointerover', () => clearTimeout(subT));
  sub.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch' && !(subFor && subFor.anchor.contains(e.relatedTarget))) closeSub(true) });
  menu.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch' && !sub.contains(e.relatedTarget)) closeSub(true) });
  if (box) {
    box.addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; const b = e.target.closest('[data-a=watchlist]'); if (b && signed()) openSub(b, { id: tid, info: titleInfo() }, 'below') });
    box.addEventListener('pointerout', e => { const b = e.target.closest('[data-a=watchlist]'); if (b && e.pointerType !== 'touch' && !b.contains(e.relatedTarget) && !sub.contains(e.relatedTarget)) closeSub(true) });
  }
  function openWatched(btn, o) {
    if (!document.body.contains(menu)) document.body.appendChild(menu);
    menuFor = { a: null, btn, id: tid, info: titleInfo(), only: ['loved', 'disliked'], hd: 'How was it?', src: 'title', ...o }; menu.style.cssText = ''; menu.classList.remove('sheet'); drawMenu();
    menu.hidden = false;
    const r = btn.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight;
    menu.style.top = (r.bottom + 8 + h > innerHeight - 12 ? Math.max(12, r.top - 8 - h) : r.bottom + 8) + 'px';
    menu.style.left = Math.max(12, Math.min(r.left, innerWidth - w - 12)) + 'px';
    menu.style.transformOrigin = 'top left';
    requestAnimationFrame(() => menu.classList.add('open'));
    btn.setAttribute('aria-expanded', 'true');
    const first = menu.querySelector('[role=menuitemcheckbox]'); first && first.focus({ preventScroll: true });
  }
  document.addEventListener('click', e => {
    const k = e.target.closest('.wsk');
    if (k) { e.preventDefault(); e.stopPropagation(); const a = k.closest(CARDS), same = menuFor && menuFor.btn === k; closeMenu(); if (!same) openMenu(a, k); return }
    const tap = e.target.closest('.wsm [data-subtap]');
    if (tap && menuFor) { e.preventDefault(); e.stopPropagation(); const r = tap.closest('[data-sub]'); subFor && subFor.anchor === r ? closeSub() : openSub(r, { id: menuFor.id, info: menuFor.info }, 'right'); return }
    const gl = e.target.closest('.wss [data-l]');
    if (gl && subFor) { const c = subFor; toggleGroup(gl.dataset.l, c.id, c.info); closeSub(); closeMenu(); return }
    const nl = e.target.closest('.wss [data-newl]');
    if (nl && subFor) { const c = subFor; closeSub(); closeMenu(); track('New list from pop-up', { page: location.pathname.split('/')[1] || 'home' }); newList().then(id => { if (id) toggleGroup(id, c.id, c.info) }); return }
    const gm = e.target.closest('.wss [data-mine]');
    if (gm && subFor) { const c = subFor; closeSub(); closeMenu(); act(c.id, 'watchlist', c.info, c.anchor && c.anchor.closest('#lib') ? 'title' : 'card'); return }
    if (subFor && !e.target.closest('.wss') && !e.target.closest('.lb-ar')) closeSub();
    const it = e.target.closest('.wsm [data-a]');
    if (it && menuFor) { if (!menuFor.id) return; const m = menuFor; closeMenu(); act(m.id, it.dataset.a, m.info, m.src || 'card'); return }
    if (menuFor && !e.target.closest('.wsm') && !menuFor.btn.contains(e.target)) closeMenu();
  }, true);
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && subFor && !menuFor) { closeSub(); return }
    if (!menuFor) return;
    const its = [...menu.querySelectorAll('[data-a]')], i = its.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); closeMenu(true) }
    else if (e.key === 'ArrowDown') { e.preventDefault(); its[Math.min(its.length - 1, i + 1)].focus() }
    else if (e.key === 'ArrowUp') { e.preventDefault(); its[Math.max(0, i - 1)].focus() }
    else if (e.key === 'Tab') closeMenu();
  });
  addEventListener('scroll', () => { if (menuFor && menuFor.sheet) return; closeMenu(); closeSub() }, { passive: true, capture: true });

  addEventListener('wslib', () => { drawBox(); drawMenu(); drawSub() });
  addEventListener('wsauth', () => { load(); drawBox() });
  if (A()) { load(); drawBox() }
})();
