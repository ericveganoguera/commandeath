/* Commandeath · cuentas, amigos y grupos (Supabase)
   Es opcional: sin config.js rellenado, o sin iniciar sesión, la app funciona igual en modo invitado.
   Los jugadores con cuenta se guardan en la lista local de perfiles con id «u:<uuid>», así el
   selector de asientos, el ranking, el cara a cara y la némesis funcionan sin cambios. */
'use strict';
window.Cloud = (() => {
  const CFG = window.COMMANDEATH_CONFIG || {};
  const enabled = !!(CFG.supabaseUrl && CFG.supabaseAnonKey);
  const LIB = 'vendor/supabase-2.119.2.js';
  const CK = 'vc.cloud';
  const blank = () => ({ uid: null, me: null, people: {}, friends: [], incoming: [], outgoing: [], groups: [], lastSync: 0 });
  let st = blank();
  try { st = Object.assign(blank(), JSON.parse(localStorage.getItem(CK) || '{}')); } catch (e) { /* caché dañada */ }
  const saveCache = () => { try { localStorage.setItem(CK, JSON.stringify(st)); } catch (e) { /* lleno */ } };

  let sb = null, user = null, busy = false, lastRefresh = 0, connecting = null;
  const signedIn = () => !!(user || st.uid);
  const myId = () => (user ? user.id : st.uid);
  const person = id => st.people[id] || { name: '¿?', color: '#888888' };

  /* ---------- Conexión ---------- */
  function loadLib() {
    if (window.supabase) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = LIB; s.onload = res; s.onerror = () => rej(new Error('No se pudo cargar el módulo de cuentas'));
      document.head.appendChild(s);
    });
  }
  function connect() {
    if (!enabled) return Promise.reject(new Error('Las cuentas no están configuradas'));
    if (sb) return Promise.resolve(sb);
    if (connecting) return connecting;
    connecting = loadLib().then(async () => {
      sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {
        auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'commandeath-auth' },
      });
      sb.auth.onAuthStateChange((ev, session) => {
        const was = user && user.id;
        user = session ? session.user : null;
        if (user && user.id !== was) setTimeout(() => refresh(true), 0);
        if (ev === 'SIGNED_OUT') setTimeout(cleanup, 0);
      });
      const { data } = await sb.auth.getSession();
      user = data.session ? data.session.user : null;
      if (!user && st.uid) cleanup(); // la sesión caducó o se cerró en otro sitio
      return sb;
    }).catch(e => { connecting = null; throw e; });
    return connecting;
  }
  const redirectUrl = () => location.origin + location.pathname;
  async function signIn(provider) {
    try {
      await connect();
      const { error } = await sb.auth.signInWithOAuth({
        provider, options: { redirectTo: redirectUrl(), queryParams: provider === 'google' ? { prompt: 'select_account' } : undefined },
      });
      if (error) throw error;
    } catch (e) { toast(errMsg(e)); }
  }
  function errMsg(e) {
    const m = (e && (e.message || e.error_description)) || String(e);
    if (/fetch|network|load failed|offline/i.test(m)) return 'Sin conexión. Inténtalo más tarde.';
    return m;
  }

  /* ---------- Arranque ---------- */
  function init() {
    SCREENS.account = scrAccount;
    PARENT.account = 'home';
    if (!enabled) return;
    const q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.slice(1));
    const authErr = q.get('error_description') || h.get('error_description');
    const back = q.has('code') || h.has('access_token');
    const hasSession = !!localStorage.getItem('commandeath-auth');
    if (authErr) toast('No se pudo iniciar sesión: ' + authErr, 4000);
    if (!(hasSession || back)) { if (authErr) cleanUrl(); return; }
    connect().then(() => {
      if (back || authErr) cleanUrl();
      if (user && back) toast('Sesión iniciada');
      if (user) refresh();
    }).catch(() => { /* sin conexión: seguimos con la caché */ });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && user) refresh(); });
    addEventListener('online', () => { if (user) refresh(true); });
  }
  function cleanUrl() { history.replaceState(history.state, '', location.pathname); }

  /* ---------- Sincronización ---------- */
  async function refresh(force) {
    if (!sb || !user || busy) return;
    if (!force && Date.now() - lastRefresh < 30000) return;
    busy = true;
    try {
      const me = user.id;
      const [P, F, G, M] = await Promise.all([
        sb.from('profiles').select('id,display_name,color,friend_code'),
        sb.from('friendships').select('requester,addressee,status'),
        sb.from('play_groups').select('id,name,invite_code'),
        sb.from('group_members').select('group_id,user_id,role,joined_at'),
      ]);
      [P, F, G, M].forEach(r => { if (r.error) throw r.error; });
      st.uid = me;
      st.people = Object.fromEntries(P.data.map(p => [p.id, { name: p.display_name, color: p.color, code: p.friend_code }]));
      const mine = st.people[me];
      st.me = mine ? { name: mine.name, color: mine.color, code: mine.code } : st.me;
      const other = f => (f.requester === me ? f.addressee : f.requester);
      st.friends = F.data.filter(f => f.status === 'accepted').map(other);
      st.incoming = F.data.filter(f => f.status === 'pending' && f.addressee === me).map(f => f.requester);
      st.outgoing = F.data.filter(f => f.status === 'pending' && f.requester === me).map(f => f.addressee);
      st.groups = G.data.map(g => {
        const ms = M.data.filter(m => m.group_id === g.id).sort((a, b) => String(a.joined_at).localeCompare(String(b.joined_at)));
        return { id: g.id, name: g.name, code: g.invite_code, members: ms.map(m => m.user_id), owner: (ms.find(m => m.role === 'owner') || {}).user_id };
      }).sort((a, b) => a.name.localeCompare(b.name, 'es'));
      await pullGames();
      syncProfiles();
      await flush();
      st.lastSync = Date.now(); saveCache();
      lastRefresh = Date.now();
      rerender();
    } catch (e) {
      console.warn('Commandeath sync', e);
      if (force) toast(errMsg(e));
    } finally { busy = false; }
  }
  function pickableIds() {
    return new Set([myId(), ...st.friends, ...st.groups.flatMap(g => g.members)]);
  }
  // Copia en «profiles» a quien puedes sentar en la mesa y a quien sale en tus partidas
  function syncProfiles() {
    const me = myId();
    const pick = pickableIds();
    const inGames = new Set();
    games.forEach(g => g.players.forEach(p => { if (p.profileId && p.profileId.startsWith('u:')) inGames.add(p.profileId.slice(2)); }));
    const want = Object.keys(st.people).filter(id => pick.has(id) || inGames.has(id));
    profiles = profiles.filter(p => !p.cloud || want.includes(p.uid));
    want.forEach(id => {
      let p = profiles.find(x => x.id === 'u:' + id);
      if (!p) { p = { id: 'u:' + id, uid: id, cloud: true, created: Date.now() }; profiles.push(p); }
      const v = st.people[id];
      p.name = v.name; p.color = v.color; p.me = id === me; p.pick = pick.has(id);
    });
    saveProfiles();
  }
  const COLS = 'id,created_by,started_at,ended_at,duration_ms,start_life,n_players,timer,rounds,turns,winner_seat,group_id,game_players(*)';
  async function pullGames() {
    const LIMIT = 1000;
    const { data, error } = await sb.from('games').select(COLS).order('started_at', { ascending: false }).limit(LIMIT);
    if (error) throw error;
    const seen = new Set();
    data.forEach(r => {
      seen.add(r.id);
      const loc = games.find(g => g.id === r.id);
      if (!loc) games.push(fromRow(r));
      else if (loc.cloud) Object.assign(loc, fromRow(r, loc));
      else { loc.sync = 'ok'; loc.by = r.created_by; delete loc.syncErr; }
    });
    if (data.length < LIMIT) games = games.filter(g => !g.cloud || seen.has(g.id));
    saveGames();
  }
  function fromRow(r, prev) {
    const ps = (r.game_players || []).slice().sort((a, b) => a.seat - b.seat);
    return {
      id: r.id, date: Date.parse(r.started_at), end: Date.parse(r.ended_at), duration: r.duration_ms, startLife: r.start_life,
      n: r.n_players, timer: r.timer, rounds: r.rounds, turns: r.turns, winner: r.winner_seat, groupId: r.group_id,
      by: r.created_by, cloud: true, sync: 'ok', full: prev ? prev.full : false,
      series: prev ? prev.series : null, log: prev ? prev.log : null,
      players: ps.map(p => ({
        profileId: p.user_id ? 'u:' + p.user_id : null, name: p.name, color: p.color, partner: p.partner, place: p.place,
        killedBy: p.killed_by_seat, deathAt: p.death_at_s, deathRound: p.death_round, life: p.final_life, poison: p.poison,
        kills: p.kills, lost: p.life_lost, gained: p.life_gained, cmdDealt: p.cmd_dealt, cmdTaken: p.cmd_taken,
        low: p.low_life, high: p.high_life, turns: p.turn_times || [], cmd: p.cmd || {}, tax: p.tax || [0, 0],
      })),
    };
  }
  function toPayload(g) {
    return {
      id: g.id, date: g.date, end: g.end, duration: Math.round(g.duration), startLife: g.startLife, timer: !!g.timer,
      rounds: g.rounds, turns: g.turns, winner: g.winner, groupId: g.groupId || null, series: g.series, log: g.log,
      players: g.players.map(p => Object.assign({}, p, { userId: p.profileId && p.profileId.startsWith('u:') ? p.profileId.slice(2) : null, name: String(p.name).slice(0, 40) })),
    };
  }
  async function flush() {
    if (!sb || !user) return;
    const pend = games.filter(g => g.sync === 'pending');
    for (const g of pend) {
      const { error } = await sb.rpc('save_game', { g: toPayload(g) });
      if (!error) { g.sync = 'ok'; g.by = g.by || user.id; delete g.syncErr; continue; }
      if (/^[0-9A-Z]{5}$/.test(error.code || '')) { g.sync = 'error'; g.syncErr = error.message; } // la base de datos la rechazó
      else break; // sin conexión: se reintenta más tarde
    }
    if (pend.length) saveGames();
  }
  const hasAccounts = g => g.players.some(p => p.profileId && p.profileId.startsWith('u:'));
  function onGameSaved(rec) {
    if (!signedIn() || !hasAccounts(rec)) return;
    rec.sync = 'pending'; rec.by = myId(); saveGames();
    connect().then(flush).then(() => {
      const el = $('.sync');
      if (el && current.name === 'gamedetail' && current.arg && current.arg.id === rec.id) el.outerHTML = syncBadge(rec);
    }).catch(() => { });
  }
  async function loadDetail(rec) {
    if (rec.full || !rec.cloud) return;
    try {
      await connect();
      const { data, error } = await sb.from('games').select('series,log').eq('id', rec.id).single();
      if (error) throw error;
      rec.series = data.series; rec.log = data.log || []; rec.full = true; saveGames();
      if (current.name === 'gamedetail' && current.arg && current.arg.id === rec.id && !$('.modal-wrap')) scrGameDetail(current.arg);
    } catch (e) { /* sin conexión: se muestra sin gráfica */ }
  }
  function syncBadge(rec) {
    if (!enabled) return '';
    const m = { ok: ['ok', 'Guardada en la nube'], pending: ['wait', 'Pendiente de subir a la nube'], error: ['err', 'No se pudo subir: ' + (rec.syncErr || '')] }[rec.sync];
    return m ? `<p class="sync ${m[0]}">${esc(m[1])}</p>` : '';
  }
  function deleteGame(rec, done) {
    if (!(rec.cloud || rec.sync === 'ok')) return false;
    if (rec.by && rec.by !== myId()) { toast('Solo quien registró la partida puede borrarla'); return true; }
    confirmBox('Eliminar partida', 'Se borrará de tu cuenta y de las estadísticas de todos los que jugaron. No se puede deshacer.', 'Eliminar', async () => {
      try {
        await connect();
        const { error } = await sb.from('games').delete().eq('id', rec.id);
        if (error) throw error;
        games = games.filter(g => g.id !== rec.id); saveGames(); done();
      } catch (e) { toast(errMsg(e)); }
    });
    return true;
  }
  function cleanup() {
    profiles = profiles.filter(p => !p.cloud); saveProfiles();
    games = games.filter(g => !g.cloud); games.forEach(g => { if (g.sync === 'pending') delete g.sync; }); saveGames();
    st = blank(); saveCache();
    user = null;
    rerender();
  }
  function rerender() {
    if ($('.modal-wrap') || !$('#game').hidden) return;
    if (['home', 'account', 'players', 'stats', 'player'].includes(current.name)) {
      const y = scrollY; SCREENS[current.name](current.arg); window.scrollTo(0, y);
    }
  }

  /* ---------- Acciones ---------- */
  async function call(fn, args) {
    await connect();
    const { data, error } = await sb.rpc(fn, args);
    if (error) throw error;
    return data;
  }
  async function act(fn, okMsg) {
    try { const r = await fn(); if (okMsg) toast(typeof okMsg === 'function' ? okMsg(r) : okMsg); await refresh(true); return r; }
    catch (e) { toast(errMsg(e)); return null; }
  }
  const addFriend = code => act(() => call('send_friend_request', { code }), r => ({ sent: 'Solicitud enviada', accepted: '¡Ahora sois amigos!', pending: 'Ya le habías enviado una solicitud', self: 'Ese es tu propio código' }[r] || 'Hecho'));
  const respond = (other, accept) => act(() => call('respond_friend_request', { other, accept }), accept ? '¡Ahora sois amigos!' : 'Solicitud rechazada');
  const unfriend = other => act(async () => {
    await connect();
    const me = myId();
    const { error } = await sb.from('friendships').delete().in('requester', [me, other]).in('addressee', [me, other]);
    if (error) throw error;
  }, 'Hecho');
  const createGroup = name => act(() => call('create_group', { group_name: name }), 'Grupo creado');
  const joinGroup = code => act(() => call('join_group', { code }), 'Te has unido al grupo');
  const leaveGroup = gid => act(() => call('leave_group', { gid }), 'Has salido del grupo');
  async function updateMe(name, color) {
    try {
      await connect();
      const { error } = await sb.from('profiles').update({ display_name: name, color }).eq('id', myId());
      if (error) throw error;
      await refresh(true);
      toast('Perfil guardado');
    } catch (e) { toast(errMsg(e)); }
  }
  async function signOut() {
    try { await connect(); await sb.auth.signOut(); } catch (e) { /* sin conexión: cerramos igualmente */ }
    cleanup(); toast('Sesión cerrada');
  }
  async function deleteAccount() {
    try { await call('delete_my_account', {}); } catch (e) { toast(errMsg(e)); return; }
    try { await sb.auth.signOut({ scope: 'local' }); } catch (e) { /* la cuenta ya no existe */ }
    cleanup(); toast('Cuenta eliminada');
  }
  // Une un jugador local con una cuenta (tú o un amigo) y sube sus partidas
  function linkLocal(localId, uidT) {
    const lp = profiles.find(p => p.id === localId);
    if (!lp) return;
    let n = 0;
    games.forEach(g => {
      if (g.players.some(p => p.profileId === 'u:' + uidT)) return; // ya estaba en esa partida: no duplicar
      g.players.forEach(p => { if (p.profileId === localId) { p.profileId = 'u:' + uidT; n++; if (!g.cloud && g.sync !== 'ok') { g.sync = 'pending'; g.by = myId(); } } });
    });
    games.forEach(g => g.players.forEach(p => { if (p.profileId === localId) p.profileId = null; }));
    profiles = profiles.filter(p => p.id !== localId);
    saveProfiles(); saveGames();
    toast(n ? `${pl(n, 'partida pasa', 'partidas pasan')} a la cuenta` : 'Jugador vinculado');
    act(() => flush());
  }
  async function share(text, title = 'Commandeath') {
    try { if (navigator.share) { await navigator.share({ title, text }); return; } } catch (e) { if (e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(text); toast('Copiado'); } catch (e) { toast(text, 4000); }
  }

  /* ---------- Interfaz ---------- */
  const GOOGLE_G = `<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;
  const APPLE = `<svg viewBox="0 0 384 512" aria-hidden="true"><path fill="currentColor" d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z"/></svg>`;
  const av = (name, color, size = 40) => `<div class="avatar" style="background:${fill(color)};width:${size}px;height:${size}px;font-size:${size * 0.42}px">${esc(initials(name))}</div>`;

  function homeButton() {
    if (!enabled) return '';
    if (!signedIn()) return `<button class="btn big" data-a="account"><b>Cuenta y amigos</b><small>Opcional · tus estadísticas en todos tus móviles</small></button>`;
    const n = st.incoming.length;
    return `<button class="btn big" data-a="account"><b>${esc(st.me ? st.me.name : 'Tu cuenta')}${n ? ` <span class="badge">${n}</span>` : ''}</b><small>${pl(st.friends.length, 'amigo', 'amigos')} · ${pl(st.groups.length, 'grupo', 'grupos')}${n ? ' · ' + pl(n, 'solicitud', 'solicitudes') : ''}</small></button>`;
  }

  function scrAccount() {
    if (!enabled) {
      app.innerHTML = `<div class="page">${topbar('Cuenta')}<div class="empty card">Las cuentas no están activadas en esta instalación. Puedes seguir jugando en modo invitado con perfiles locales.</div></div>`;
      return;
    }
    if (!signedIn()) return scrSignedOut();
    if (user) refresh();
    const me = myId();
    const meP = st.me || { name: '…', color: '#2a62c9', code: '······' };
    const row = (id, right) => { const p = person(id); return `<div class="frow">${av(p.name, p.color, 36)}<b class="grow">${esc(p.name)}</b>${right}</div>`; };
    const pend = games.filter(g => g.sync === 'pending').length, errs = games.filter(g => g.sync === 'error').length;
    const locals = profiles.filter(p => !p.cloud);
    app.innerHTML = `<div class="page">
      ${topbar('Tu cuenta')}
      <div class="winner me-card" style="${cv(meP.color)}">${av(meP.name, meP.color, 64)}<h2>${esc(meP.name)}</h2>
        <p>Tu código de amigo</p><div class="fcode">${esc(meP.code)}</div>
        <div class="row" style="justify-content:center;margin-top:10px"><button class="btn sm" id="shareCode">Compartir código</button><button class="btn sm ghost" id="editMe">Editar perfil</button></div></div>

      <div class="sec-title">Amigos</div>
      <div class="card stack">
        <div class="row"><input class="inp grow code-inp" id="fcode" maxlength="6" placeholder="Código de amigo" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="btn primary sm" id="addF">Añadir</button></div>
        ${st.incoming.length ? `<div class="sub">Quieren ser tus amigos</div>${st.incoming.map(id => row(id, `<button class="btn ok sm" data-acc="${id}">Aceptar</button><button class="btn ghost sm" data-rej="${id}">No</button>`)).join('')}` : ''}
        ${st.friends.length ? st.friends.map(id => row(id, `<button class="btn ghost sm" data-person="${id}">···</button>`)).join('') : '<p class="mut" style="margin:0;font-size:.85rem">Pásale tu código a tus amigos o escribe el suyo. Cuando acepten, podrás sentarles en tus partidas desde tu móvil y sus estadísticas se guardarán en su cuenta.</p>'}
        ${st.outgoing.length ? `<div class="sub">Esperando respuesta</div>${st.outgoing.map(id => row(id, `<button class="btn ghost sm" data-unf="${id}">Cancelar</button>`)).join('')}` : ''}
      </div>

      <div class="sec-title">Grupos de juego</div>
      <div class="card stack">
        ${st.groups.map(g => `<div class="grp"><div class="grp-top"><b>${esc(g.name)}</b><span class="fcode sm">${esc(g.code)}</span></div>
          <small class="mut">${pl(g.members.length, 'miembro', 'miembros')} · comparte el código para invitar</small>
          <div class="mini">${g.members.map(id => `<span title="${esc(person(id).name)}" style="background:${fill(person(id).color)}">${esc(initials(person(id).name))}</span>`).join('')}</div>
          <div class="row"><button class="btn sm grow" data-gshare="${g.id}">Invitar</button><button class="btn ghost sm grow" data-gleave="${g.id}">Salir</button></div></div>`).join('')
          || '<p class="mut" style="margin:0;font-size:.85rem">Un grupo es vuestra mesa habitual: todos sus miembros pueden sentarse en las partidas de los demás sin ser amigos uno a uno, y tenéis un ranking propio.</p>'}
        <div class="row"><button class="btn sm grow" id="newG">Crear grupo</button><button class="btn sm ghost grow" id="joinG">Unirme con código</button></div>
      </div>

      ${locals.length ? `<div class="sec-title">Jugadores de este móvil</div>
      <div class="card stack"><p class="mut" style="margin:0;font-size:.85rem">¿Ya jugabas antes de tener cuenta? Vincula tu jugador local y sus partidas pasarán a tu cuenta.</p>
        <div class="row"><select class="inp grow" id="linkSel">${locals.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select><button class="btn sm" id="linkMe">Soy yo</button></div></div>` : ''}

      <div class="sec-title">Sincronización</div>
      <div class="card stack">
        <p class="mut" style="margin:0;font-size:.85rem">${st.lastSync ? 'Última sincronización: ' + fmtDateTime(st.lastSync) : 'Aún sin sincronizar'}${pend ? ` · ${pl(pend, 'partida pendiente', 'partidas pendientes')} de subir` : ''}${errs ? ` · ${pl(errs, 'partida rechazada', 'partidas rechazadas')}` : ''}</p>
        <button class="btn block" id="syncNow">Sincronizar ahora</button>
        <button class="btn ghost block" id="logout">Cerrar sesión</button>
        <button class="btn danger block" id="delAcc">Eliminar mi cuenta</button>
      </div>
      <p class="mut" style="font-size:.8rem;margin-top:12px">Sin cuenta también se puede jugar: los invitados y los jugadores locales siguen funcionando igual.</p>
    </div>`;
    $('#shareCode').onclick = () => share(`Agrégame en Commandeath con mi código ${meP.code} · ${redirectUrl()}`);
    $('#editMe').onclick = () => editMe();
    $('#addF').onclick = () => { const c = $('#fcode').value.trim().toUpperCase(); if (c.length !== 6) { toast('El código tiene 6 caracteres'); return; } addFriend(c); };
    $('#fcode').onkeydown = e => { if (e.key === 'Enter') $('#addF').click(); };
    app.querySelector('.page').addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t) return;
      const d = t.dataset;
      if (d.acc) respond(d.acc, true);
      else if (d.rej) respond(d.rej, false);
      else if (d.unf) unfriend(d.unf);
      else if (d.person) personModal('u:' + d.person, () => scrAccount());
      else if (d.gshare) { const g = st.groups.find(x => x.id === d.gshare); share(`Únete a mi grupo «${g.name}» en Commandeath con el código ${g.code} · ${redirectUrl()}`); }
      else if (d.gleave) { const g = st.groups.find(x => x.id === d.gleave); confirmBox('Salir del grupo', `¿Salir de <b>${esc(g.name)}</b>? Las partidas jugadas se conservan.`, 'Salir', () => leaveGroup(g.id)); }
    });
    $('#newG').onclick = () => askText('Nuevo grupo', 'Nombre del grupo', 'Ej.: Los del jueves', 40, v => createGroup(v));
    $('#joinG').onclick = () => askText('Unirme a un grupo', 'Código de invitación', 'ABC123', 6, v => joinGroup(v.toUpperCase()), true);
    const lk = $('#linkMe');
    if (lk) lk.onclick = () => { const id = $('#linkSel').value; const p = profiles.find(x => x.id === id); confirmBox('Vincular', `<b>${esc(p.name)}</b> pasará a ser tu cuenta y sus partidas se subirán a la nube.`, 'Vincular', () => linkLocal(id, me), false); };
    $('#syncNow').onclick = async () => { const b = $('#syncNow'); b.disabled = true; b.textContent = 'Sincronizando…'; await connect().catch(() => { }); await refresh(true); if (current.name === 'account') scrAccount(); };
    $('#logout').onclick = () => confirmBox('Cerrar sesión', 'Los datos de tu cuenta dejarán de verse en este móvil hasta que vuelvas a entrar. Las partidas locales se conservan.', 'Cerrar sesión', signOut, false);
    $('#delAcc').onclick = () => confirmBox('Eliminar cuenta', 'Se borrará tu cuenta, tus amistades y tus grupos. En las partidas de los demás aparecerás como invitado. No se puede deshacer.', 'Eliminar para siempre', deleteAccount);
  }
  function scrSignedOut() {
    app.innerHTML = `<div class="page">
      ${topbar('Cuenta')}
      <div class="card acc-intro">
        <h2>Lleva tus muertes a todas partes</h2>
        <p>Con una cuenta tus estadísticas te siguen a cualquier móvil, y quien apunte la partida puede sentarte en su mesa: todo cuenta para tu ranking aunque no saques tu teléfono.</p>
        <ul><li><b>Amigos</b>: añádelos con su código de 6 letras.</li><li><b>Grupos de juego</b>: vuestra mesa habitual, con ranking propio.</li><li>Solo hace falta que <b>un móvil</b> lleve la partida.</li></ul>
      </div>
      <div class="stack" style="margin-top:14px">
        <button class="btn block gbtn" id="gIn">${GOOGLE_G}<span>Continuar con Google</span></button>
        ${CFG.apple ? `<button class="btn block abtn" id="aIn">${APPLE}<span>Continuar con Apple</span></button>` : ''}
      </div>
      <p class="mut" style="font-size:.82rem;margin-top:14px;text-align:center">¿Sin cuenta? No pasa nada: puedes seguir jugando como invitado y con jugadores locales.</p>
    </div>`;
    $('#gIn').onclick = () => { $('#gIn').disabled = true; signIn('google').finally(() => { const b = $('#gIn'); if (b) b.disabled = false; }); };
    const a = $('#aIn'); if (a) a.onclick = () => signIn('apple');
  }
  function askText(title, label, ph, max, cb, upper) {
    modal({
      title, html: `<div class="field"><label>${label}</label><input class="inp ${upper ? 'code-inp' : ''}" id="askIn" maxlength="${max}" placeholder="${esc(ph)}" autocomplete="off" ${upper ? 'autocapitalize="characters" spellcheck="false"' : ''}></div>`,
      buttons: [{ label: 'Cancelar', cls: 'ghost' }, { label: 'Aceptar', cls: 'primary', onClick: w => { const v = $('#askIn', w).value.trim(); if (!v) { toast('Escribe algo'); return false; } cb(v); } }],
      onOpen: w => $('#askIn', w).focus(),
    });
  }
  function editMe() {
    const meP = st.me || { name: '', color: '#2a62c9' };
    let color = meP.color;
    modal({
      title: 'Tu perfil',
      html: `<div class="field"><label>Nombre</label><input class="inp" id="pname" maxlength="24" value="${esc(meP.name)}"></div>
        <label class="mut" style="font-size:.85rem">Color</label>
        <div class="swatches">${COLORS.map(c => `<button class="sw ${c === color ? 'on' : ''}" data-c="${c}" style="background:${fill(c)}" aria-label="${colName(c)}"><span>${colName(c)}</span></button>`).join('')}</div>`,
      buttons: [{ label: 'Cancelar', cls: 'ghost' }, { label: 'Guardar', cls: 'primary', onClick: w => { const n = $('#pname', w).value.trim(); if (!n) { toast('Escribe un nombre'); return false; } updateMe(n, color); } }],
      onOpen: w => { $('.swatches', w).onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; color = b.dataset.c; $$('.sw', w).forEach(s => s.classList.toggle('on', s === b)); }; },
    });
  }
  // Ficha de un jugador con cuenta (desde Jugadores, Estadísticas o Cuenta)
  function personModal(pid, after) {
    const id = pid.slice(2);
    if (id === myId()) { editMe(); return; }
    const p = person(id);
    const isF = st.friends.includes(id);
    const groupsIn = st.groups.filter(g => g.members.includes(id));
    const locals = profiles.filter(x => !x.cloud);
    modal({
      title: esc(p.name),
      html: `<div style="display:flex;gap:12px;align-items:center;margin-bottom:10px">${av(p.name, p.color, 48)}<div><b>${isF ? 'Amigo' : groupsIn.length ? 'Compañero de grupo' : 'Jugó contigo'}</b><br><small class="mut">${groupsIn.map(g => esc(g.name)).join(' · ') || 'Con cuenta en Commandeath'}</small></div></div>
        ${locals.length ? `<div class="field"><label>¿Era un jugador local de este móvil?</label><div class="row"><select class="inp grow" id="lnk">${locals.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select><button class="btn sm" id="lnkGo">Vincular</button></div><small class="mut">Sus partidas pasarán a su cuenta.</small></div>` : ''}`,
      buttons: [
        ...(isF ? [{ label: 'Quitar amigo', cls: 'danger', onClick: () => { confirmBox('Quitar amigo', `¿Dejar de ser amigo de <b>${esc(p.name)}</b>?`, 'Quitar', () => unfriend(id).then(() => after && after())); } }]
          : (!st.outgoing.includes(id) && p.code ? [{ label: 'Añadir amigo', cls: 'ok', onClick: () => addFriend(p.code) }] : [])),
        { label: 'Cerrar', cls: 'primary' }],
      onOpen: (w, close) => { const b = $('#lnkGo', w); if (b) b.onclick = () => { const lid = $('#lnk', w).value; close(); linkLocal(lid, id); after && after(); }; },
    });
  }
  const groups = () => (signedIn() ? st.groups : []);

  return { enabled, init, signedIn, homeButton, onGameSaved, loadDetail, syncBadge, deleteGame, personModal, groups, refresh, signOut: () => (signedIn() ? signOut() : null) };
})();
