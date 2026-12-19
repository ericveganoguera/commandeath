/* ===== Commandeath — contador de vidas para Commander ===== */
'use strict';
const APP_VERSION = '0.4.0';

/* ---------- Utilidades ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
// Acorta un texto (que puede venir ya escapado) a n caracteres con «…». Safari antiguo no recorta bien con
// text-overflow:ellipsis dentro de botones flexibles (se sale por los lados o incluso se bloquea).
function clipHTML(html, n) {
  const d = document.createElement('div'); d.innerHTML = html;
  const t = d.textContent;
  return esc(t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t);
}
// Solo toca el DOM si el contenido cambia (en móviles antiguos cada cambio cuesta)
function setHTML(el, html) { if (el && el.__h !== html) { el.__h = html; el.innerHTML = html; } }
const addCls = (sel, c) => { const el = $(sel); if (el) el.classList.add(c); };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const clone = o => JSON.parse(JSON.stringify(o));
const now = () => Date.now();
const rnd = n => Math.floor(Math.random() * n);
const pl = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const pct = (a, b) => (b ? Math.round((a * 100) / b) : 0);
const sum = a => a.reduce((x, y) => x + y, 0);
const pad2 = n => String(n).padStart(2, '0');
function fmtClock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad2(m)}:${pad2(s % 60)}` : `${m}:${pad2(s % 60)}`;
}
function fmtDur(ms) {
  const m = Math.round(ms / 60000);
  if (m < 1) return `${Math.max(0, Math.round(ms / 1000))} s`;
  return m >= 60 ? `${Math.floor(m / 60)} h ${pad2(m % 60)} min` : `${m} min`;
}
/* ---------- Compatibilidad con Safari antiguo (iPad mini 2, iOS 12) ----------
   Sin «gap» en flexbox → clase .nogap en <html> (márgenes de reserva en styles.css).
   Sin unidades de contenedor (cqw/cqh, iOS 16) → se miden las cajas .slot/.pan/.ctile y se
   escriben sus tamaños en --qw/--qh (y --pqw/--pqh, del contenedor padre). En navegadores
   modernos no se hace nada: el CSS usa var(--qw, 1cqw). */
// Para probar en un navegador moderno: ?legacy=cq, ?legacy=gap o ?legacy=all
const FORCE_LEGACY = (location.search.match(/[?&]legacy=(\w+)/) || [])[1] || '';
const LEGACY_CQ = /cq|all/.test(FORCE_LEGACY) || !(window.CSS && CSS.supports && CSS.supports('width', '1cqw'));
let cqUpdate = () => { };
(function compat() {
  const root = document.documentElement;
  try {
    const d = document.createElement('div');
    d.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden';
    d.appendChild(document.createElement('div')); d.appendChild(document.createElement('div'));
    document.body.appendChild(d);
    if (/gap|all/.test(FORCE_LEGACY) || d.scrollHeight !== 1) root.classList.add('nogap');
    document.body.removeChild(d);
  } catch (e) { /* */ }
  if (!LEGACY_CQ) return;
  root.classList.add('nocq');
  const px = v => (v / 100).toFixed(3) + 'px';
  let raf = 0;
  function measure() {
    raf = 0;
    root.style.setProperty('--qw', px(innerWidth)); root.style.setProperty('--qh', px(innerHeight));
    const els = document.querySelectorAll('.slot,.pan,.ctile');
    for (let k = 0; k < els.length; k++) {
      const el = els[k];
      const w = el.offsetWidth, h = el.offsetHeight;
      if (!w && !h) continue;
      const par = el.parentElement && el.parentElement.closest('.slot,.pan,.ctile');
      const pw = par ? par.style.getPropertyValue('--qw') : px(innerWidth), ph = par ? par.style.getPropertyValue('--qh') : px(innerHeight);
      const key = w + '|' + h + '|' + pw + '|' + ph;
      if (el.__q === key) continue;
      el.__q = key;
      el.style.setProperty('--pqw', pw); el.style.setProperty('--pqh', ph);
      el.style.setProperty('--qw', px(w)); el.style.setProperty('--qh', px(h));
    }
  }
  cqUpdate = () => { if (!raf) raf = requestAnimationFrame(measure); };
  // al cambiar el contenido se mide en el acto (antes de pintar), para que no se vea un instante a tamaño erróneo
  // Se mide en el acto solo si aparecen cajas nuevas (.slot/.pan/.ctile); los cambios de texto (vidas, reloj) no cuentan
  const BOX = '.slot,.pan,.ctile';
  const hasBox = n => n.nodeType === 1 && (n.matches(BOX) || !!n.querySelector(BOX));
  new MutationObserver(recs => {
    for (let r = 0; r < recs.length; r++) {
      const added = recs[r].addedNodes;
      for (let k = 0; k < added.length; k++) {
        if (hasBox(added[k])) { if (raf) { cancelAnimationFrame(raf); raf = 0; } measure(); return; }
      }
    }
  }).observe(document.body, { childList: true, subtree: true });
  addEventListener('resize', cqUpdate);
  addEventListener('orientationchange', () => setTimeout(cqUpdate, 300));
  cqUpdate();
})();

// Modo ligero: menos efectos y animaciones. Automático en dispositivos antiguos (sin «gap» en flexbox ≈ iOS < 14.5)
const OLD_DEVICE = document.documentElement.classList.contains('nogap') || /lite/.test(FORCE_LEGACY);
const isLite = () => (settings.lite == null ? OLD_DEVICE : !!settings.lite);
function applyLite() { document.documentElement.classList.toggle('lite', isLite()); }

const fmtDate = t => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
const fmtDateTime = t => fmtDate(t) + ' · ' + new Date(t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
const initials = n => (String(n).trim()[0] || '?').toUpperCase();

const PALETTE = [
  ['Blanco', '#efe6cf'], ['Azul', '#2a62c9'], ['Negro', '#2a2230'], ['Rojo', '#d9381e'], ['Verde', '#2f8f46'],
  ['Incoloro', '#8d8a84'], ['Dorado', '#d4a017'],
  ['Azorius', '#efe6cf/#2a62c9'], ['Dimir', '#2a62c9/#2a2230'], ['Rakdos', '#2a2230/#d9381e'], ['Gruul', '#d9381e/#2f8f46'],
  ['Selesnya', '#2f8f46/#efe6cf'], ['Orzhov', '#efe6cf/#2a2230'], ['Izzet', '#2a62c9/#d9381e'], ['Golgari', '#2a2230/#2f8f46'],
  ['Boros', '#d9381e/#efe6cf'], ['Simic', '#2f8f46/#2a62c9'],
];
const COLORS = PALETTE.map(p => p[1]);
const colName = c => (PALETTE.find(p => p[1] === c) || ['Personal'])[0];
const parts = c => String(c || '#888888').split('/');
const fill = c => { const [a, b] = parts(c); return b ? `linear-gradient(120deg,${a} 0 50%,${b} 50% 100%)` : a; };
const cv = c => `--f:${fill(c)}`;

/* Iconos dibujados a mano, mismo trazo que la calavera */
const INK = '#16100e';
const IC = {
  back: `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4.5 7.5 12l7.5 7.5"/></svg>`,
  close: `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>`,
  sword: `<svg class="i" viewBox="0 0 48 48" stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"><path d="M42 6l-2 9-18 18-5-5L35 10z" fill="#fff"/><path d="M28 16 22 22" fill="none" stroke-width="2"/><path d="M10 25l13 13" fill="none" stroke-width="6"/><path d="M10 25l13 13" fill="none" stroke="#d4a017" stroke-width="2.5"/><path d="M16 32 8 40" fill="none" stroke-width="6"/><circle cx="6.5" cy="41.5" r="3.5" fill="#d9381e"/></svg>`,
  gem: `<svg class="i" viewBox="0 0 48 48" stroke="${INK}" stroke-width="3" stroke-linejoin="round"><path d="M24 4 41 14v20L24 44 7 34V14z" fill="#c6f03a"/><path d="M24 4v14M7 14l17 4 17-4M24 18v26" fill="none" stroke-width="2.4"/><path d="M13 16.5 24 19l11-2.5" fill="none" stroke="#fff" stroke-width="2" opacity=".6"/></svg>`,
  crown: `<svg class="i" viewBox="0 0 48 48" stroke="${INK}" stroke-width="3" stroke-linejoin="round"><path d="M6 37 8 13l9 10 7-14 7 14 9-10 2 24z" fill="#f2c230"/><path d="M6 37h36v5H6z" fill="#d9381e"/><circle cx="24" cy="29" r="3" fill="#2a62c9" stroke-width="2"/></svg>`,
  tower: `<svg class="i" viewBox="0 0 48 48" stroke="${INK}" stroke-width="3" stroke-linejoin="round"><path d="M11 43V15h4V8h5v7h8V8h5v7h4v28z" fill="#efe6cf"/><path d="M19 43V33a5 5 0 0 1 10 0v10" fill="${INK}"/><path d="M22 22h4" stroke-width="3" stroke-linecap="round"/></svg>`,
  flag: `<svg class="i" viewBox="0 0 48 48" stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"><path d="M12 44V6" fill="none" stroke="#efe6cf" stroke-width="7"/><path d="M12 44V6" fill="none" stroke-width="3"/><path d="M14 8c8-4 14 4 24 0v18c-10 4-16-4-24 0z" fill="#fff"/></svg>`,
};
/* Fichas de contadores en el panel: dibujo + número */
const CHIP_IC = {
  poison: `<svg viewBox="0 0 24 24"><path d="M12 2.5C9 7.5 6 10.6 6 14.5a6 6 0 0 0 12 0c0-3.9-3-7-6-12z" fill="#7ee03a" stroke="#16100e" stroke-width="2"/><path d="M9.3 14.8a2.8 2.8 0 0 0 2.4 2.7" fill="none" stroke="#e9ffd0" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  energy: `<svg viewBox="0 0 24 24"><path d="M14 2 5 13.5h6L9.5 22 19 9.8h-6.2z" fill="#ffd21f" stroke="#16100e" stroke-width="2" stroke-linejoin="round"/></svg>`,
  exp: `<svg viewBox="0 0 24 24"><path d="m12 2.5 2.8 6 6.5.7-4.9 4.4 1.4 6.4L12 16.8 6.2 20l1.4-6.4L2.7 9.2l6.5-.7z" fill="#8fd3ff" stroke="#16100e" stroke-width="2" stroke-linejoin="round"/></svg>`,
  rad: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#ffd21f" stroke="#16100e" stroke-width="2"/><path d="M12 12 8.2 5.4a7.6 7.6 0 0 1 7.6 0zM12 12l7.6 0a7.6 7.6 0 0 1-3.8 6.6zM12 12l-3.8 6.6A7.6 7.6 0 0 1 4.4 12z" fill="#16100e"/><circle cx="12" cy="12" r="1.9" fill="#ffd21f" stroke="#16100e" stroke-width="1.2"/></svg>`,
  tax: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" fill="#f2c230" stroke="#16100e" stroke-width="2"/><circle cx="12" cy="12" r="6" fill="none" stroke="#16100e" stroke-width="1.4" opacity=".55"/><path d="M8.5 14.5 9.3 9l2 2 .7-2.6.7 2.6 2-2 .8 5.5z" fill="#16100e"/></svg>`,
};
const raysSVG = `<svg class="rays" viewBox="-50 -50 100 100" aria-hidden="true">${Array.from({ length: 14 }, (_, k) => {
  const a = (k / 14) * Math.PI * 2, d = Math.PI / 28;
  return `<path d="M0 0L${(Math.cos(a - d) * 50).toFixed(1)} ${(Math.sin(a - d) * 50).toFixed(1)}L${(Math.cos(a + d) * 50).toFixed(1)} ${(Math.sin(a + d) * 50).toFixed(1)}Z" fill="currentColor"/>`;
}).join('')}</svg>`;
const CTR = {
  poison: { label: 'Veneno', icon: 'Ven' },
  energy: { label: 'Energía', icon: 'Ene' },
  exp: { label: 'Experiencia', icon: 'Exp' },
  rad: { label: 'Radiación', icon: 'Rad' },
};

const SKULL = `<svg viewBox="0 0 200 230" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
<g stroke="#000" stroke-linecap="round">
 <line x1="28" y1="158" x2="172" y2="214" stroke-width="30"/><line x1="172" y1="158" x2="28" y2="214" stroke-width="30"/>
 <line x1="28" y1="158" x2="172" y2="214" stroke="#fff" stroke-width="18"/><line x1="172" y1="158" x2="28" y2="214" stroke="#fff" stroke-width="18"/>
</g>
<g fill="#fff" stroke="#000" stroke-width="6">
 <circle cx="20" cy="150" r="13"/><circle cx="34" cy="146" r="12"/><circle cx="180" cy="150" r="13"/><circle cx="166" cy="146" r="12"/>
 <circle cx="20" cy="220" r="13"/><circle cx="34" cy="224" r="12"/><circle cx="180" cy="220" r="13"/><circle cx="166" cy="224" r="12"/>
</g>
<path d="M100 14C50 14 22 50 22 92c0 30 14 49 34 58v22c0 11 8 18 18 18h52c10 0 18-7 18-18v-22c20-9 34-28 34-58 0-42-28-78-78-78Z" fill="#fff" stroke="#000" stroke-width="6" stroke-linejoin="round"/>
<path d="M120 22l-8 16 10 8-6 14" fill="none" stroke="#000" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
<ellipse cx="68" cy="98" rx="22" ry="26" fill="#000"/><ellipse cx="132" cy="98" rx="22" ry="26" fill="#000"/>
<circle cx="61" cy="90" r="7" fill="#fff"/><circle cx="125" cy="90" r="7" fill="#fff"/><circle cx="74" cy="108" r="3" fill="#fff"/><circle cx="138" cy="108" r="3" fill="#fff"/>
<path d="M100 122l-11 19c6 5 16 5 22 0Z" fill="#000" stroke="#000" stroke-width="3" stroke-linejoin="round"/>
<path d="M56 150q44 14 88 0" fill="none" stroke="#000" stroke-width="5" stroke-linecap="round"/>
<g stroke="#000" stroke-width="4" stroke-linecap="round"><line x1="80" y1="156" x2="80" y2="188"/><line x1="100" y1="158" x2="100" y2="190"/><line x1="120" y1="156" x2="120" y2="188"/></g>
</svg>`;

const LOGO = `<svg viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
<defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8e44ad"/><stop offset="1" stop-color="#1f3a93"/></linearGradient></defs>
<path d="M256 40 432 108v144c0 106-74 182-176 224C154 434 80 358 80 252V108Z" fill="url(#lg)" stroke="#f5c542" stroke-width="16" stroke-linejoin="round"/>
<g transform="translate(161 158) scale(.95)">
<g stroke="#000" stroke-linecap="round">
 <line x1="28" y1="158" x2="172" y2="214" stroke-width="30"/><line x1="172" y1="158" x2="28" y2="214" stroke-width="30"/>
 <line x1="28" y1="158" x2="172" y2="214" stroke="#fff" stroke-width="18"/><line x1="172" y1="158" x2="28" y2="214" stroke="#fff" stroke-width="18"/>
</g>
<g fill="#fff" stroke="#000" stroke-width="6">
 <circle cx="20" cy="150" r="13"/><circle cx="34" cy="146" r="12"/><circle cx="180" cy="150" r="13"/><circle cx="166" cy="146" r="12"/>
 <circle cx="20" cy="220" r="13"/><circle cx="34" cy="224" r="12"/><circle cx="180" cy="220" r="13"/><circle cx="166" cy="224" r="12"/>
</g>
<path d="M100 14C50 14 22 50 22 92c0 30 14 49 34 58v22c0 11 8 18 18 18h52c10 0 18-7 18-18v-22c20-9 34-28 34-58 0-42-28-78-78-78Z" fill="#fff" stroke="#000" stroke-width="6" stroke-linejoin="round"/>
<path d="M120 22l-8 16 10 8-6 14" fill="none" stroke="#000" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
<ellipse cx="68" cy="98" rx="22" ry="26" fill="#000"/><ellipse cx="132" cy="98" rx="22" ry="26" fill="#000"/>
<circle cx="61" cy="90" r="7" fill="#fff"/><circle cx="125" cy="90" r="7" fill="#fff"/><circle cx="74" cy="108" r="3" fill="#fff"/><circle cx="138" cy="108" r="3" fill="#fff"/>
<path d="M100 122l-11 19c6 5 16 5 22 0Z" fill="#000" stroke="#000" stroke-width="3" stroke-linejoin="round"/>
<path d="M56 150q44 14 88 0" fill="none" stroke="#000" stroke-width="5" stroke-linecap="round"/>
<g stroke="#000" stroke-width="4" stroke-linecap="round"><line x1="80" y1="156" x2="80" y2="188"/><line x1="100" y1="158" x2="100" y2="190"/><line x1="120" y1="156" x2="120" y2="188"/></g>
</g>
<path d="M186 176l10-64 32 32 28-46 28 46 32-32 10 64Z" fill="#f5c542" stroke="#1d1300" stroke-width="7" stroke-linejoin="round"/>
</svg>`;

/* ---------- Almacenamiento ---------- */
const KEYS = { profiles: 'vc.profiles', games: 'vc.games', settings: 'vc.settings', current: 'vc.current' };
function load(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
function store(k, v) {
  try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); }
  catch (e) { toast('No se pudo guardar: almacenamiento lleno'); }
}
let profiles = load(KEYS.profiles, []);
let games = load(KEYS.games, []);
const DEFAULT_SETTINGS = { lite: null, startLife: 40, haptics: true, sound: true, alarmFx: true, wakeLock: true, askKiller: true, autoFullscreen: true, flip: false, lastSetup: null };
let settings = Object.assign({}, DEFAULT_SETTINGS, load(KEYS.settings, {}));
let game = load(KEYS.current, null);
const saveProfiles = () => store(KEYS.profiles, profiles);
const saveGames = () => store(KEYS.games, games);
const saveSettings = () => store(KEYS.settings, settings);
const persist = () => store(KEYS.current, game);

/* Vibración: Android usa la Vibration API. iPhone no la tiene; desde iOS 17.4 un interruptor
   (<input type="checkbox" switch>) da un toque háptico al pulsarlo, pero solo si ocurre durante un toque real. */
let hapticLabel = null;
function iosTick() {
  if (!hapticLabel) {
    const box = document.createElement('div');
    box.setAttribute('aria-hidden', 'true');
    box.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;pointer-events:none';
    box.innerHTML = '<input type="checkbox" switch id="hapticSw" tabindex="-1"><label for="hapticSw"></label>';
    document.body.appendChild(box);
    hapticLabel = box.querySelector('label');
  }
  try { hapticLabel.click(); } catch (e) { /* */ }
}
function buzz(p = 8) {
  if (!settings.haptics) return;
  if (navigator.vibrate) { try { navigator.vibrate(p); } catch (e) { /* */ } }
  else if (isIOS() && !LEGACY_CQ) iosTick();
}

/* Sonido (Web Audio). iOS lo desbloquea con el primer toque; respeta el interruptor de silencio. */
let actx = null;
function audioCtx() {
  if (!actx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) { /* */ }
    actx = new AC();
  }
  if (actx.state === 'suspended') actx.resume().catch(() => { });
  return actx;
}
const PRESS_EVENTS = window.PointerEvent ? ['pointerdown'] : ['touchstart', 'touchend', 'mousedown'];
PRESS_EVENTS.forEach(ev => addEventListener(ev, () => { if (settings.sound) audioCtx(); }, { capture: true, passive: true }));
function tones(seq, vol = 0.32) {
  if (!settings.sound) return;
  const ctx = audioCtx();
  if (!ctx) return;
  let t = ctx.currentTime + 0.03;
  for (const [f, d, type] of seq) {
    if (f) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'triangle'; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(ctx.destination);
      o.start(t); o.stop(t + d + 0.03);
    }
    t += d + 0.04;
  }
}
const SOUNDS = {
  warn: () => tones([[660, 0.12], [0, 0.04], [660, 0.12]], 0.2),                                       // quedan 10 s
  over: () => tones([[880, 0.16, 'square'], [698, 0.16, 'square'], [523, 0.16, 'square'], [349, 0.5, 'square']], 0.22), // tiempo agotado
};

/* Sirena antiaérea: dos tonos desafinados (tercera menor) que suben, se mantienen y caen, con un temblor de rotor. */
let siren = null;
function stopSiren() {
  if (!siren) return;
  try { siren.stop(); } catch (e) { /* */ }
  siren = null;
}
/* Grabación real de una sirena antiaérea neumática (sounds/sirena.mp3): arranque, aullido y caída en 15 s.
   Autor: Glosome, CC BY-SA 4.0 (Wikimedia Commons). Si no carga, se usa la sirena sintetizada. */
let sirenBuf = null, sirenLoading = null;
function loadSiren() {
  const ctx = audioCtx();
  if (!ctx || sirenLoading) return sirenLoading;
  sirenLoading = fetch('sounds/sirena.mp3')
    .then(r => { if (!r.ok) throw new Error('sin sirena'); return r.arrayBuffer(); })
    .then(b => new Promise((res, rej) => ctx.decodeAudioData(b, res, rej)))
    .then(buf => { sirenBuf = buf; })
    .catch(() => { });
  return sirenLoading;
}
PRESS_EVENTS.forEach(ev => addEventListener(ev, () => { if (settings.sound) loadSiren(); }, { capture: true, passive: true }));
function playSirenSample(ctx) {
  const t0 = ctx.currentTime + 0.02;
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = sirenBuf;
  g.gain.setValueAtTime(0.9, t0);
  src.connect(g).connect(ctx.destination);
  src.start(t0);
  siren = {
    end: t0 + sirenBuf.duration,
    stop() {
      const n = ctx.currentTime;
      g.gain.cancelScheduledValues(n);
      g.gain.setValueAtTime(g.gain.value, n);
      g.gain.linearRampToValueAtTime(0, n + 0.3);
      src.stop(n + 0.35);
    },
  };
}
function playSiren() {
  if (!settings.sound) return;
  const ctx = audioCtx();
  if (!ctx) return;
  stopSiren();
  if (sirenBuf) { playSirenSample(ctx); return; }
  loadSiren();
  const t0 = ctx.currentTime + 0.03, rise = 2.2, hold = 1.6, fall = 3.2, end = t0 + rise + hold + fall;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t0);
  out.gain.exponentialRampToValueAtTime(0.3, t0 + 0.6);
  out.gain.setValueAtTime(0.3, t0 + rise + hold);
  out.gain.exponentialRampToValueAtTime(0.0001, end);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; lp.Q.value = 3;
  const lfo = ctx.createOscillator(), lfoGain = ctx.createGain();
  lfo.frequency.value = 6; lfoGain.gain.value = 7; lfo.connect(lfoGain);
  const oscs = [['sawtooth', 1, 0.55], ['square', 1.2, 0.35], ['triangle', 0.5, 0.5]].map(([type, ratio, vol]) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; g.gain.value = vol;
    o.frequency.setValueAtTime(150 * ratio, t0);
    o.frequency.exponentialRampToValueAtTime(560 * ratio, t0 + rise);
    o.frequency.setValueAtTime(560 * ratio, t0 + rise + hold);
    o.frequency.exponentialRampToValueAtTime(140 * ratio, end);
    lfoGain.connect(o.frequency);
    o.connect(g).connect(lp);
    o.start(t0); o.stop(end + 0.05);
    return o;
  });
  lp.connect(out).connect(ctx.destination);
  lfo.start(t0); lfo.stop(end + 0.05);
  siren = {
    end,
    stop() {
      const n = ctx.currentTime;
      out.gain.cancelScheduledValues(n);
      out.gain.setValueAtTime(Math.max(out.gain.value, 0.0001), n);
      out.gain.exponentialRampToValueAtTime(0.0001, n + 0.3);
      oscs.forEach(o => o.stop(n + 0.35)); lfo.stop(n + 0.35);
    },
  };
}
SOUNDS.over = playSiren;

/* Alarma visual: 0 nada · 1 panel en rojo · 2 luces de emergencia · 3 + temblor · 4 fin del mundo */
let alarmLevel = 0;
function setAlarm(level, overMs = 0, name = '') {
  const g = $('#game');
  if (!g) return;
  if (!settings.alarmFx) level = Math.min(level, 1);
  if (level !== alarmLevel) { alarmLevel = level; g.dataset.alarm = level || ''; }
  if (level >= 4) {
    const msg = `TIEMPO AGOTADO · +${fmtClock(overMs)} · ${name.toUpperCase()}, PASA EL TURNO · `;
    $$('.tape .track', g).forEach(tr => { if (tr.dataset.msg !== msg) { tr.dataset.msg = msg; tr.textContent = msg.repeat(6); } });
  }
}
function clearAlarm() { stopSiren(); setAlarm(0); }

/* ---------- Modales y avisos ---------- */
function modal({ title = '', html = '', buttons = [], cls = '', rot = 0, dismiss = true, parent, onOpen, onClose } = {}) {
  const host = parent || (game && !$('#game').hidden ? $('#g-modals') : null) || $('#modal-root');
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = `<div class="modal ${cls}" style="--rot:${rot}deg">${title ? `<h2>${title}</h2>` : ''}<div class="modal-body">${html}</div><div class="modal-btns"></div></div>`;
  let closed = false;
  const close = () => { if (closed) return; closed = true; wrap.remove(); onClose && onClose(); if (host.id === 'g-modals') setTimeout(gameModalsClosed, 0); };
  for (const b of buttons) {
    const el = document.createElement('button');
    el.className = 'btn ' + (b.cls || '');
    el.innerHTML = b.label;
    el.onclick = () => { const r = b.onClick ? b.onClick(wrap, close) : undefined; if (r !== false) close(); };
    $('.modal-btns', wrap).appendChild(el);
  }
  if (dismiss) wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
  host.appendChild(wrap);
  onOpen && onOpen(wrap, close);
  return { el: wrap, close };
}
function confirmBox(title, text, okLabel, onOk, danger = true) {
  return modal({ title, html: `<p>${text}</p>`, buttons: [{ label: 'Cancelar', cls: 'ghost' }, { label: okLabel, cls: danger ? 'danger' : 'primary', onClick: onOk }] });
}
function closeAllModals() { $$('.modal-wrap').forEach(m => m.remove()); }
let toastTimer;
function toast(msg, ms = 2200) {
  const host = game && !$('#game').hidden ? $('#g-toast') : $('#toast-root');
  if (!host) return;
  host.innerHTML = `<div class="toast">${msg}</div>`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { host.innerHTML = ''; }, ms);
}

/* ---------- Pantalla completa, orientación, pantalla encendida ---------- */
async function goFullscreen() {
  const d = document.documentElement;
  try {
    if (!document.fullscreenElement && d.requestFullscreen) await d.requestFullscreen({ navigationUI: 'hide' });
    else if (!document.webkitFullscreenElement && d.webkitRequestFullscreen) d.webkitRequestFullscreen();
  } catch (e) { /* no soportado */ }
}
async function lockOrientation(o) { try { await screen.orientation.lock(o); } catch (e) { /* no soportado */ } }
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && settings.wakeLock && 'wakeLock' in navigator) { if (!wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } }
    else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) { /* */ }
}

/* ====================================================================
   PANTALLAS VERTICALES
   ==================================================================== */
const app = $('#app');
let current = { name: 'home', arg: null };
const PARENT = { setup: 'home', players: 'home', stats: 'home', settings: 'home', player: 'stats', gamedetail: 'stats' };

function go(name, arg) {
  closeAllModals();
  $('#game').hidden = true;
  $('#game').innerHTML = '';
  app.hidden = false;
  current = { name, arg };
  SCREENS[name](arg);
  window.scrollTo(0, 0);
}
const SCREENS = {
  home: scrHome, setup: scrSetup, players: scrPlayers, stats: scrStats, player: scrPlayer,
  gamedetail: scrGameDetail, settings: scrSettings,
};
function topbar(title, back = 'home', extra = '') {
  return `<div class="topbar"><button class="back" data-back="${back}" aria-label="Volver">${IC.back}</button><h1>${title}</h1>${extra}</div>`;
}
app.addEventListener('click', e => {
  const b = e.target.closest('[data-back]');
  if (b) { const t = b.dataset.back; if (t === 'stats-games') go('stats', 'games'); else go(t); }
});

/* ---------- Inicio ---------- */
function scrHome() {
  const g = game;
  const last = settings.lastSetup;
  const lastNames = last ? setupToCfg(last).players.map(p => p.name).join(' · ') : '';
  app.innerHTML = `<div class="page">
    <div class="hero">
      <div class="emblem">${raysSVG}<div class="moon"></div><div class="skullwrap">${SKULL}</div><div class="crownmini">${IC.crown}</div></div>
      <div class="wordmark">Commandeath</div>
      <p class="tagline">Lleva las vidas. Entierra a tus amigos.</p>
    </div>
    <div class="home-menu">
      ${g ? `<button class="btn primary big" data-a="continue"><b>Continuar partida</b><small>${g.players.map(p => esc(p.name)).join(' · ')} · ${fmtDur(now() - g.startedAt)}</small></button>` : ''}
      <button class="btn ${g ? '' : 'primary'} big" data-a="new"><b>Nueva partida</b><small>De 2 a 6 jugadores, vida y cronómetro</small></button>
      ${last && !g ? `<button class="btn big" data-a="rematch"><b>Repetir la última mesa</b><small>${esc(lastNames)}</small></button>` : ''}
      <button class="btn big" data-a="players"><b>Jugadores</b><small>${profiles.length ? pl(profiles.length, 'perfil', 'perfiles') : 'Crea un perfil por persona'}</small></button>
      <button class="btn big" data-a="stats"><b>Estadísticas</b><small>${games.length ? pl(games.length, 'partida registrada', 'partidas registradas') : 'Ranking, némesis y rachas'}</small></button>
      <button class="btn big" data-a="settings"><b>Ajustes</b><small>Vida por defecto, vibración y copias</small></button>
    </div>
    <div id="installBox">${installHTML()}</div>
    <p class="foot mut">Commandeath v${APP_VERSION}</p>
  </div>`;
  app.querySelector('.home-menu').addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'continue') enterGame();
    else if (a === 'new') {
      if (game) confirmBox('Partida en curso', 'Hay una partida sin terminar. Si empiezas otra, la actual se descartará (no contará en las estadísticas).', 'Descartar y continuar', () => { game = null; persist(); go('setup'); });
      else go('setup');
    } else if (a === 'rematch') startGame(setupToCfg(settings.lastSetup));
    else go(a);
  });
  bindInstall();
}

/* ---------- Instalación ---------- */
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; const b = $('#installBox'); if (b) { b.innerHTML = installHTML(); bindInstall(); } });
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function installHTML() {
  if (isStandalone()) return '';
  if (deferredPrompt) return `<button class="btn ok block" id="installBtn">Instalar Commandeath en este móvil</button>`;
  if (isIOS()) return `<div class="card install"><b>Instálala en el iPhone:</b> pulsa <b>Compartir</b> en Safari y elige <b>“Añadir a pantalla de inicio”</b>. Se abrirá a pantalla completa, sin barras.</div>`;
  return `<div class="card install"><b>Instálala:</b> abre el menú del navegador (⋮) y pulsa <b>“Instalar aplicación”</b> o <b>“Añadir a pantalla de inicio”</b> para usarla a pantalla completa y sin conexión.</div>`;
}
function bindInstall() {
  const b = $('#installBtn');
  if (b) b.onclick = async () => { deferredPrompt.prompt(); await deferredPrompt.userChoice.catch(() => { }); deferredPrompt = null; const box = $('#installBox'); if (box) box.innerHTML = installHTML(); };
}

/* ---------- Nueva partida ---------- */
const LAYOUTS = {
  2: { cols: '1fr', rows: '1fr 1fr', areas: "'a' 'b'", seats: [['b', 0], ['a', 180]] },
  3: { cols: '1fr 1.7fr', rows: '1fr 1fr', areas: "'a b' 'a c'", seats: [['c', 0], ['a', 90], ['b', 180]] },
  4: { cols: '1fr 1fr', rows: '1fr 1fr', areas: "'a b' 'c d'", seats: [['c', 0], ['a', 180], ['b', 180], ['d', 0]] },
  5: { cols: '1fr 1.45fr 1.45fr', rows: '1fr 1fr', areas: "'a b c' 'a d e'", seats: [['d', 0], ['a', 90], ['b', 180], ['c', 180], ['e', 0]] },
  6: { cols: '1fr 1fr 1fr', rows: '1fr 1fr', areas: "'a b c' 'd e f'", seats: [['d', 0], ['a', 180], ['b', 180], ['c', 180], ['f', 0], ['e', 0]] },
};
let setup = null;
function freshSetup() {
  return { n: 4, life: settings.startLife, seats: [], timer: true, limit: 0, first: 'random' };
}
function ensureSeats(s) {
  while (s.seats.length < 6) {
    const used = s.seats.map(x => x.color);
    s.seats.push({ profileId: null, guest: '', color: COLORS.find(c => !used.includes(c)) || COLORS[s.seats.length], partner: false });
  }
  // eliminar perfiles borrados
  s.seats.forEach(x => { if (x.profileId && !profiles.find(p => p.id === x.profileId)) x.profileId = null; });
}
function setupToCfg(s) {
  ensureSeats(s);
  return {
    life: s.life, timer: s.timer, limit: s.limit, first: s.first,
    players: s.seats.slice(0, s.n).map((x, i) => {
      const pr = profiles.find(p => p.id === x.profileId);
      return { name: pr ? pr.name : (x.guest || '').trim() || `Jugador ${i + 1}`, color: x.color, profileId: pr ? pr.id : null, partner: !!x.partner };
    }),
  };
}
function scrSetup() {
  if (!setup) setup = settings.lastSetup ? clone(settings.lastSetup) : freshSetup();
  ensureSeats(setup);
  const s = setup;
  const lifeOpts = [20, 25, 30, 40];
  const custom = !lifeOpts.includes(s.life);
  const L = LAYOUTS[s.n];
  const cfg = setupToCfg(s);
  app.innerHTML = `<div class="page">
    ${topbar('Nueva partida')}
    <div class="sec-title">Jugadores en la mesa</div>
    <div class="seg" id="nSeg">${[2, 3, 4, 5, 6].map(n => `<button class="${n === s.n ? 'on' : ''}" data-n="${n}">${n}</button>`).join('')}</div>

    <div class="sec-title">Vida inicial</div>
    <div class="seg" id="lifeSeg">${lifeOpts.map(v => `<button class="${v === s.life ? 'on' : ''}" data-l="${v}">${v}</button>`).join('')}<button class="${custom ? 'on' : ''}" data-l="x">${custom ? s.life : 'Otra'}</button></div>

    <div class="sec-title">Asientos <small style="text-transform:none;letter-spacing:0">(orden de turno, sentido horario)</small></div>
    <div class="card" style="padding:10px">
      <div class="tprev" style="grid-template-columns:${L.cols};grid-template-rows:${L.rows};grid-template-areas:${L.areas}">
        ${cfg.players.map((p, i) => `<div class="slot" style="grid-area:${L.seats[i][0]}"><div class="seat r${L.seats[i][1] === -90 ? 270 : L.seats[i][1]}"><div class="pv" style="${cv(p.color)}"><small>${i + 1}</small>${esc(p.name)}</div></div></div>`).join('')}
        <div class="dotc"></div>
      </div>
      <p class="mut" style="font-size:.8rem;margin:8px 2px 0">Vista de la mesa con el móvil en horizontal. El asiento 1 es el de abajo a la izquierda.</p>
    </div>
    <div id="seats">${s.seats.slice(0, s.n).map((x, i) => seatRowHTML(x, i)).join('')}</div>
    <div class="row" style="margin-bottom:4px">
      <button class="btn ghost sm grow" id="shuffle">Barajar asientos</button>
      <button class="btn ghost sm grow" id="newProf">Nuevo jugador</button>
    </div>

    <div class="sec-title">Opciones</div>
    <div class="card" style="padding:4px 14px">
      <div class="switch"><div class="lbl"><b>Cronómetro de turnos</b><small>Marca el turno activo y mide el tiempo de cada jugador</small></div>
        <label class="tog"><input type="checkbox" id="optTimer" ${s.timer ? 'checked' : ''}><span></span></label></div>
      <div class="switch" ${s.timer ? '' : 'hidden'} id="limitRow"><div class="lbl"><b>Aviso de turno largo</b><small>Suena y parpadea en rojo al pasarse del tiempo</small></div>
        <select class="inp" id="optLimit" style="width:auto">${[[0, 'Sin límite'], [60, '1 min'], [120, '2 min'], [180, '3 min'], [300, '5 min'], [600, '10 min']].map(([v, l]) => `<option value="${v}" ${s.limit === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="switch"><div class="lbl"><b>Quién empieza</b><small>Se anuncia al empezar la partida</small></div>
        <select class="inp" id="optFirst" style="width:auto"><option value="random">Al azar</option>${cfg.players.map((p, i) => `<option value="${i}" ${String(s.first) === String(i) ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
    </div>
    <div class="sticky-go"><button class="btn primary block" id="goBtn">¡A jugar!</button></div>
  </div>`;

  const rerender = () => { const y = scrollY; scrSetup(); window.scrollTo(0, y); };
  $('#nSeg').onclick = e => { const b = e.target.closest('[data-n]'); if (!b) return; s.n = +b.dataset.n; if (s.first !== 'random' && +s.first >= s.n) s.first = 'random'; rerender(); };
  $('#lifeSeg').onclick = e => {
    const b = e.target.closest('[data-l]'); if (!b) return;
    if (b.dataset.l === 'x') {
      modal({
        title: 'Vida inicial', html: `<input class="inp" id="lifeIn" type="number" inputmode="numeric" min="1" max="999" value="${s.life}">`,
        buttons: [{ label: 'Cancelar', cls: 'ghost' }, { label: 'Aceptar', cls: 'primary', onClick: w => { const v = parseInt($('#lifeIn', w).value, 10); if (v > 0 && v < 1000) { s.life = v; rerender(); } } }],
        onOpen: w => $('#lifeIn', w).focus(),
      });
    } else { s.life = +b.dataset.l; rerender(); }
  };
  $('#optTimer').onchange = e => { s.timer = e.target.checked; $('#limitRow').hidden = !s.timer; };
  $('#optLimit').onchange = e => { s.limit = +e.target.value; };
  $('#optFirst').onchange = e => { s.first = e.target.value === 'random' ? 'random' : +e.target.value; };
  $('#shuffle').onclick = () => {
    const part = s.seats.slice(0, s.n);
    for (let i = part.length - 1; i > 0; i--) { const j = rnd(i + 1);[part[i], part[j]] = [part[j], part[i]]; }
    s.seats.splice(0, s.n, ...part); buzz(15); rerender();
  };
  $('#newProf').onclick = () => editProfile(null, p => {
    const free = s.seats.slice(0, s.n).find(x => !x.profileId && !x.guest);
    if (free) { free.profileId = p.id; free.color = p.color; }
    rerender();
  });
  $('#seats').addEventListener('change', e => {
    const row = e.target.closest('[data-seat]'); if (!row) return;
    const x = s.seats[+row.dataset.seat];
    if (e.target.matches('select')) {
      const v = e.target.value;
      if (v === '__new') {
        e.target.value = x.profileId || '';
        editProfile(null, p => { x.profileId = p.id; x.color = p.color; rerender(); });
        return;
      }
      x.profileId = v || null;
      const pr = profiles.find(p => p.id === v);
      if (pr) {
        const usedByOther = s.seats.slice(0, s.n).some(o => o !== x && o.color === pr.color);
        if (!usedByOther) x.color = pr.color;
      }
      rerender();
    }
  });
  $('#seats').addEventListener('input', e => {
    if (!e.target.matches('.guest')) return;
    const row = e.target.closest('[data-seat]');
    s.seats[+row.dataset.seat].guest = e.target.value;
  });
  $('#seats').addEventListener('focusout', e => { if (e.target.matches('.guest')) rerender(); });
  $('#seats').addEventListener('click', e => {
    const row = e.target.closest('[data-seat]'); if (!row) return;
    const x = s.seats[+row.dataset.seat];
    if (e.target.closest('.swatch')) colorPicker(x.color, c => { x.color = c; rerender(); });
    if (e.target.closest('.pchip')) { x.partner = !x.partner; rerender(); }
  });
  $('#goBtn').onclick = () => {
    const cfg2 = setupToCfg(s);
    const names = cfg2.players.map(p => p.name.toLowerCase());
    if (new Set(names).size !== names.length) { toast('Hay dos jugadores con el mismo nombre'); return; }
    settings.lastSetup = clone(s); saveSettings();
    startGame(cfg2);
  };
}
function seatRowHTML(x, i) {
  const taken = setup.seats.slice(0, setup.n).filter(o => o !== x && o.profileId).map(o => o.profileId);
  const opts = profiles.slice().sort((a, b) => a.name.localeCompare(b.name, 'es'))
    .map(p => `<option value="${p.id}" ${p.id === x.profileId ? 'selected' : ''} ${taken.includes(p.id) ? 'disabled' : ''}>${esc(p.name)}</option>`).join('');
  return `<div class="seat-row" data-seat="${i}">
    <div class="seat-no">${i + 1}</div>
    <button class="swatch" style="background:${fill(x.color)}" aria-label="Color"></button>
    <div class="seat-main">
      <select class="inp"><option value="">Invitado</option>${opts}<option value="__new">Crear jugador…</option></select>
      ${x.profileId ? '' : `<input class="inp guest" placeholder="Nombre del invitado (Jugador ${i + 1})" value="${esc(x.guest)}" maxlength="20">`}
    </div>
    <button class="pchip ${x.partner ? 'on' : ''}" title="Dos comandantes (compañeros)">${x.partner ? '2 cmd' : '1 cmd'}</button>
  </div>`;
}
function colorPicker(cur, cb) {
  let sel = cur;
  modal({
    title: 'Color',
    html: `<div class="swatches">${COLORS.map(c => `<button class="sw ${c === cur ? 'on' : ''}" data-c="${c}" style="background:${fill(c)}" aria-label="${colName(c)}"><span>${colName(c)}</span></button>`).join('')}</div>
      <div class="field" style="margin-top:10px"><label>Personalizado</label><input type="color" id="cpick" value="${parts(cur)[0]}" style="width:100%;height:44px;border:0;background:none"></div>`,
    buttons: [{ label: 'Cancelar', cls: 'ghost' }, { label: 'Aceptar', cls: 'primary', onClick: () => cb(sel) }],
    onOpen: w => {
      $('.swatches', w).onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; sel = b.dataset.c; $$('.sw', w).forEach(s => s.classList.toggle('on', s === b)); $('#cpick', w).value = sel; };
      $('#cpick', w).oninput = e => { sel = e.target.value; $$('.sw', w).forEach(s => s.classList.remove('on')); };
    },
  });
}

/* ---------- Perfiles de jugador ---------- */
function editProfile(id, after) {
  const p = id ? profiles.find(x => x.id === id) : null;
  const used = profiles.map(x => x.color);
  let color = p ? p.color : (COLORS.find(c => !used.includes(c)) || COLORS[rnd(COLORS.length)]);
  modal({
    title: p ? 'Editar jugador' : 'Nuevo jugador',
    html: `<div class="field"><label>Nombre</label><input class="inp" id="pname" maxlength="20" value="${esc(p ? p.name : '')}" placeholder="Ej.: Laura"></div>
      <label class="mut" style="font-size:.85rem">Color</label>
      <div class="swatches">${COLORS.map(c => `<button class="sw ${c === color ? 'on' : ''}" data-c="${c}" style="background:${fill(c)}" aria-label="${colName(c)}"><span>${colName(c)}</span></button>`).join('')}</div>
      ${p ? `<button class="btn danger sm" id="pdel" style="margin-top:8px">Eliminar jugador</button>` : ''}`,
    buttons: [{ label: 'Cancelar', cls: 'ghost' }, {
      label: 'Guardar', cls: 'primary', onClick: w => {
        const name = $('#pname', w).value.trim();
        if (!name) { toast('Escribe un nombre'); return false; }
        if (profiles.some(x => x.id !== id && x.name.toLowerCase() === name.toLowerCase())) { toast('Ya existe un jugador con ese nombre'); return false; }
        let res;
        if (p) {
          p.name = name; p.color = color; res = p;
          games.forEach(g => g.players.forEach(pl => { if (pl.profileId === p.id) pl.name = name; }));
          saveGames();
        } else { res = { id: uid(), name, color, created: now() }; profiles.push(res); }
        saveProfiles();
        after && after(res);
      },
    }],
    onOpen: (w, close) => {
      if (!p) $('#pname', w).focus();
      $('.swatches', w).onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; color = b.dataset.c; $$('.sw', w).forEach(s => s.classList.toggle('on', s === b)); };
      const del = $('#pdel', w);
      if (del) del.onclick = () => {
        close();
        confirmBox('Eliminar jugador', `¿Eliminar a <b>${esc(p.name)}</b>? Sus partidas pasadas se conservan en el historial, pero dejará de aparecer en el ranking.`, 'Eliminar', () => {
          profiles = profiles.filter(x => x.id !== p.id); saveProfiles();
          games.forEach(g => g.players.forEach(pl => { if (pl.profileId === p.id) pl.profileId = null; })); saveGames();
          after && after(null);
        });
      };
    },
  });
}
function scrPlayers() {
  const st = computeStats(() => true);
  app.innerHTML = `<div class="page">
    ${topbar('Jugadores', 'home', `<button class="btn primary sm" id="addP">Añadir</button>`)}
    ${profiles.length ? `<div class="plist">${profiles.slice().sort((a, b) => a.name.localeCompare(b.name, 'es')).map(p => {
      const s = st.by[p.id];
      return `<button class="prow" data-id="${p.id}"><div class="avatar" style="background:${fill(p.color)}">${esc(initials(p.name))}</div>
        <div class="grow"><div class="nm">${esc(p.name)}</div><small>${pl(s.played, 'partida', 'partidas')} · ${pl(s.wins, 'victoria', 'victorias')}${s.played ? ` · ${pct(s.wins, s.played)}%` : ''}</small></div><span class="edit-hint">Editar</span></button>`;
    }).join('')}</div>`
      : `<div class="empty card">Aún no hay jugadores.<br>Crea un perfil para cada persona de tu grupo y así tendréis estadísticas individuales (sin necesidad de apuntar mazos).</div>`}
    <p class="mut" style="font-size:.82rem;margin-top:14px">Toca un jugador para cambiarle el nombre o el color. Los invitados también pueden jugar, pero sus partidas no suman a ningún perfil.</p>
  </div>`;
  $('#addP').onclick = () => editProfile(null, () => scrPlayers());
  const plist = app.querySelector('.plist');
  if (plist) plist.addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) editProfile(b.dataset.id, () => scrPlayers()); });
}

/* ====================================================================
   PARTIDA
   ==================================================================== */
function newPlayer(i, c, life) {
  return {
    i, name: c.name, color: c.color, profileId: c.profileId, partner: !!c.partner,
    life, poison: 0, energy: 0, exp: 0, rad: 0, tax: [0, 0], cmd: {},
    dead: false, place: null, killedBy: null, deathAt: null, deathRound: null, ignoreLethal: false,
    st: { lost: 0, gained: 0, cmdDealt: 0, cmdTaken: 0, low: life, high: life, kills: 0, turns: [] },
  };
}
function startGame(cfg) {
  const n = cfg.players.length;
  // Quién empieza se decide al pulsar el botón de la pantalla de inicio; hasta entonces el reloj no corre
  const firstMode = cfg.first === 'random' || cfg.first == null ? 'random' : Math.min(+cfg.first, n - 1);
  const first = firstMode === 'random' ? 0 : firstMode;
  game = {
    id: uid(), v: 1, startedAt: now(), startLife: cfg.life, cfg: clone(cfg), prestart: true, firstMode,
    players: cfg.players.map((c, i) => newPlayer(i, c, cfg.life)),
    monarch: null, initiative: null, log: [], undo: [], series: [],
    timer: { enabled: !!cfg.timer, limit: cfg.limit || 0, active: first, first, turn: 1, round: 1, acc: 0, since: null },
  };
  game.series.push([0, ...game.players.map(p => p.life)]);
  persist();
  enterGame(true);
}
function enterGame(isNew) {
  closeAllModals();
  if (settings.autoFullscreen) goFullscreen().then(() => lockOrientation('landscape'));
  else lockOrientation('landscape');
  keepAwake(true);
  renderGame();
}
function leaveGame() {
  resumeFromMenu();
  clearAlarm();
  commitPending();
  persist();
  closeAllModals();
  keepAwake(false);
  lockOrientation('portrait');
  go('home');
}
const alive = () => game.players.filter(p => !p.dead).map(p => p.i);
function addLog(e) {
  e.t = now();
  e.turn = game.timer.enabled ? game.timer.turn : null;
  e.round = game.timer.enabled ? game.timer.round : null;
  game.log.push(e);
}
function sample() { game.series.push([Math.round((now() - game.startedAt) / 1000), ...game.players.map(p => p.life)]); }
const turnElapsed = () => { const t = game.timer; return t.acc + (t.since ? now() - t.since : 0); };

/* --- Instantáneas para deshacer --- */
function snapshot(kind) {
  return {
    kind, players: clone(game.players), monarch: game.monarch, initiative: game.initiative,
    timer: Object.assign({}, game.timer, { el: turnElapsed() }), logLen: game.log.length, serLen: game.series.length,
  };
}
function pushUndo(s) { game.undo.push(s); if (game.undo.length > 250) game.undo.splice(0, game.undo.length - 250); }
function undo() {
  commitPending();
  const s = game.undo.pop();
  if (!s) { toast('No hay nada que deshacer'); return; }
  const what = game.log[s.logLen] ? logText(game.log[s.logLen], game.players) : '';
  game.players = s.players;
  game.monarch = s.monarch; game.initiative = s.initiative;
  const t = game.timer, ts = s.timer;
  if (ts.enabled !== t.enabled || ts.active !== t.active || ts.turn !== t.turn) {
    const running = !!t.since || !t.enabled;
    game.timer = Object.assign({}, ts, { acc: ts.el, since: running ? now() : null });
    delete game.timer.el;
  }
  game.log.length = s.logLen; game.series.length = s.serLen;
  persist();
  game.players.forEach(p => { closeOv(p.i); });
  updateAll();
  buzz(20);
  toast('Deshecho' + (what ? ': ' + what : ''));
}

/* --- Cambios de vida y contadores (agrupados) --- */
let pending = null;
function curVal(p, kind, src, slot) {
  if (kind === 'life') return p.life;
  if (kind === 'cmd') return (p.cmd[src] || [0, 0])[slot];
  if (kind === 'tax') return p.tax[slot];
  return p[kind];
}
function change(i, kind, d, src = null, slot = 0) {
  if (!game) return;
  const p = game.players[i];
  if (p.dead) return;
  const cur = curVal(p, kind, src, slot);
  const real = kind === 'life' ? d : Math.max(0, cur + d) - cur;
  if (!real) return;
  const key = `${i}:${kind}:${src}:${slot}`;
  if (pending && pending.key !== key) commitPending();
  if (!pending) pending = { key, i, kind, src, slot, d: 0, snap: snapshot('chg'), lifeBefore: p.life, valBefore: cur };
  if (kind === 'life') p.life += real;
  else if (kind === 'cmd') { (p.cmd[src] || (p.cmd[src] = [0, 0]))[slot] += real; p.life -= real; }
  else if (kind === 'tax') p.tax[slot] += real;
  else p[kind] += real;
  pending.d += real;
  buzz(kind === 'life' && Math.abs(d) >= 10 ? 25 : 8);
  clearTimeout(pending.timer);
  pending.timer = setTimeout(commitPending, 1600);
  updatePanel(i);
}
function commitPending() {
  if (!pending || !game) { pending = null; return; }
  const pd = pending; pending = null;
  clearTimeout(pd.timer);
  const p = game.players[pd.i];
  if (pd.d) {
    pushUndo(pd.snap);
    const ld = p.life - pd.lifeBefore;
    if (ld < 0) p.st.lost += -ld; else p.st.gained += ld;
    p.st.low = Math.min(p.st.low, p.life); p.st.high = Math.max(p.st.high, p.life);
    if (pd.kind === 'cmd') { p.st.cmdTaken += pd.d; game.players[pd.src].st.cmdDealt += pd.d; }
    addLog({ type: pd.kind, i: pd.i, d: pd.d, src: pd.src, slot: pd.slot, before: pd.kind === 'life' || pd.kind === 'cmd' ? pd.lifeBefore : pd.valBefore, after: pd.kind === 'life' || pd.kind === 'cmd' ? p.life : curVal(p, pd.kind, pd.src, pd.slot) });
    if (ld) sample();
    persist();
  }
  updatePanel(pd.i);
  if (pd.d) checkLethal(pd.i);
}
function lethalReason(p) {
  if (p.life <= 0) return `Tu vida ha llegado a <b>${p.life}</b>.`;
  if (p.poison >= 10) return `Tienes <b>${p.poison}</b> contadores de veneno.`;
  for (const src in p.cmd) {
    const a = p.cmd[src];
    for (let s = 0; s < a.length; s++) if (a[s] >= 21) return `Has recibido <b>${a[s]}</b> de daño del comandante de ${esc(game.players[src].name)}${s ? ' (compañero)' : ''}.`;
  }
  return null;
}
function lethalSource(p) {
  for (const src in p.cmd) if (p.cmd[src].some(v => v >= 21)) return +src;
  return null;
}
function checkLethal(i) {
  const p = game.players[i];
  if (p.dead) return;
  const r = lethalReason(p);
  if (!r) { if (p.ignoreLethal) { p.ignoreLethal = false; persist(); } return; }
  if (p.ignoreLethal) return;
  openOv(i, 'death', { reason: r });
}
function eliminate(i, killer) {
  commitPending();
  const p = game.players[i];
  if (p.dead) return;
  const snap = snapshot('death');
  const al = alive();
  p.dead = true; p.place = al.length; p.killedBy = killer; p.deathAt = now();
  p.deathRound = game.timer.enabled ? game.timer.round : null;
  if (killer != null && killer !== i) game.players[killer].st.kills++;
  const t = game.timer;
  if (game.monarch === i) game.monarch = t.enabled && t.active !== i ? t.active : (killer !== i ? killer : null);
  if (game.initiative === i) game.initiative = null;
  pushUndo(snap);
  addLog({ type: 'death', i, killer });
  sample();
  if (t.enabled && t.active === i && alive().length > 1) advanceTurn();
  persist();
  closeOv(i);
  updateAll();
  buzz([60, 40, 120]);
  const rest = alive();
  if (rest.length === 1) setTimeout(() => declareWinner(rest[0]), 700);
}
function revive(i) {
  const p = game.players[i];
  if (!p.dead) return;
  const snap = snapshot('revive');
  if (p.killedBy != null && p.killedBy !== i) game.players[p.killedBy].st.kills = Math.max(0, game.players[p.killedBy].st.kills - 1);
  const oldPlace = p.place;
  p.dead = false; p.place = null; p.killedBy = null; p.deathAt = null; p.deathRound = null; p.ignoreLethal = true;
  // reajustar puestos de los que murieron después
  game.players.forEach(q => { if (q.dead && q.place < oldPlace) q.place++; });
  pushUndo(snap);
  addLog({ type: 'revive', i });
  persist();
  closeOv(i);
  updateAll();
}

/* --- Turnos --- */
function nextAliveFrom(i) {
  const n = game.players.length;
  for (let k = 1; k <= n; k++) { const j = (i + k) % n; if (!game.players[j].dead) return j; }
  return i;
}
function advanceTurn() {
  const t = game.timer;
  const el = turnElapsed();
  game.players[t.active].st.turns.push(el);
  const n = game.players.length;
  const nx = nextAliveFrom(t.active);
  for (let k = 1; k <= n; k++) { const j = (t.active + k) % n; if (j === t.first) { t.round++; break; } if (j === nx) break; }
  menuPaused = false; t.active = nx; t.turn++; t.acc = 0; t.since = now(); t.warned = false; t.pre = false; t.lastRemind = 0;
  addLog({ type: 'turn', i: nx });
}
function passTurn() {
  commitPending();
  if (!game.timer.enabled) return;
  clearAlarm();
  const snap = snapshot('turn');
  advanceTurn();
  pushUndo(snap);
  persist();
  updateAll();
  buzz(30);
}
function togglePause() {
  const t = game.timer;
  if (t.since) { t.acc = turnElapsed(); t.since = null; toast('Cronómetro en pausa'); }
  else { t.since = now(); toast('Cronómetro en marcha'); }
  persist(); updateAll();
}
function enableTimer(i) {
  commitPending();
  const snap = snapshot('timer');
  menuPaused = false;
  Object.assign(game.timer, { enabled: true, active: i, first: i, turn: 1, round: 1, acc: 0, since: now() });
  pushUndo(snap);
  addLog({ type: 'turn', i });
  persist(); updateAll();
}
setInterval(() => {
  if (!game || !game.timer.enabled || $('#game').hidden) { if (alarmLevel || siren) clearAlarm(); return; }
  const t = game.timer;
  const seat = $(`.seat[data-i="${t.active}"]`);
  if (!seat) return;
  const el = turnElapsed();
  const tt = $('.tt', seat);
  if (tt) tt.textContent = fmtClock(el) + (t.since ? '' : ' · pausa');
  const over = t.limit && el > t.limit * 1000;
  seat.classList.toggle('over', !!over);
  if (t.limit && t.since) {
    const left = t.limit * 1000 - el;
    if (left <= 10000 && left > 0 && !t.pre) { t.pre = true; SOUNDS.warn(); buzz(60); }
    const om = over ? el - t.limit * 1000 : 0;
    const level = over ? Math.min(4, 1 + Math.floor(om / 60000)) : 0;
    if (over && !t.warned) { t.warned = true; t.lastRemind = el; playSiren(); buzz([400, 150, 400, 150, 800]); }
    else if (level >= 4) {
      // fin del mundo: la sirena no para, se encadena una tras otra
      if (!siren || !actx || actx.currentTime > siren.end - 0.25) { t.lastRemind = el; playSiren(); buzz([400, 150, 400, 150, 800]); }
    } else if (over && el - (t.lastRemind || 0) >= 15000) { t.lastRemind = el; playSiren(); buzz([400, 150, 400, 150, 800]); }
    if (over) setAlarm(level, om, game.players[t.active].name);
    else if (alarmLevel || siren) clearAlarm();
  } else if (alarmLevel || siren) clearAlarm();
}, 250);

/* --- Fichas: monarca / iniciativa --- */
function toggleToken(i, tok) {
  commitPending();
  const snap = snapshot('tok');
  game[tok] = game[tok] === i ? null : i;
  pushUndo(snap);
  addLog({ type: tok, i: game[tok] });
  persist(); updateAll();
}

/* --- Textos del historial --- */
function logText(e, P) {
  const N = i => (P[i] ? esc(P[i].name) : '?');
  const sg = d => (d > 0 ? '+' : '−') + Math.abs(d);
  switch (e.type) {
    case 'start': return `Comienza la partida · empieza ${N(e.i)}`;
    case 'life': return `${N(e.i)} ${sg(e.d)} vida (${e.before} → ${e.after})`;
    case 'cmd': return e.d > 0
      ? `${N(e.i)} recibe ${e.d} de daño de comandante de ${N(e.src)}${e.slot ? ' (compañero)' : ''} (${e.before} → ${e.after})`
      : `${N(e.i)}: corrige ${sg(e.d)} daño de comandante de ${N(e.src)} (${e.before} → ${e.after})`;
    case 'tax': return e.d > 0 ? `${N(e.i)} lanza su comandante${e.slot ? ' (compañero)' : ''} · impuesto +${e.after * 2}` : `${N(e.i)}: impuesto ${e.slot ? '(compañero) ' : ''}corregido a +${e.after * 2}`;
    case 'poison': case 'energy': case 'exp': case 'rad':
      return `${N(e.i)} ${sg(e.d)} ${CTR[e.type].label.toLowerCase()} (${e.after})`;
    case 'death': return `${N(e.i)} ha sido eliminado${e.killer != null && e.killer !== e.i ? ' por ' + N(e.killer) : ''}`;
    case 'revive': return `${N(e.i)} vuelve a la partida`;
    case 'turn': return `Turno de ${N(e.i)}`;
    case 'monarch': return e.i == null ? 'Nadie es el monarca' : `${N(e.i)} es el monarca`;
    case 'initiative': return e.i == null ? 'Nadie tiene la iniciativa' : `${N(e.i)} tiene la iniciativa`;
    default: return e.type;
  }
}
const logActor = e => (e.type === 'death' || e.type === 'revive' || e.type === 'turn' || e.type === 'start' ? e.i : e.i);

/* --- Render del tablero --- */
function seatClass(rot) { return 'r' + (rot < 0 ? 360 + rot : rot); }
function renderGame() {
  alarmLevel = 0;
  app.hidden = true;
  const el = $('#game');
  el.hidden = false;
  const L = LAYOUTS[game.players.length];
  el.innerHTML = `<div class="board" style="grid-template-columns:${L.cols};grid-template-rows:${L.rows};grid-template-areas:${L.areas}">
    ${game.players.map((p, i) => `<div class="slot" style="grid-area:${L.seats[i][0]}">
      <div class="seat ${seatClass(L.seats[i][1])}" data-i="${i}" style="${cv(p.color)}">
        <div class="pan">
          <button class="zone minus" data-hold="life:${i}:-1" aria-label="Restar vida">−</button>
          <button class="zone plus" data-hold="life:${i}:1" aria-label="Sumar vida">+</button>
          <div class="pname">${esc(p.name)}</div>
          <div class="badges"></div>
          <div class="lifebox"><div class="life"></div><div class="delta"></div></div>
          <div class="chips"></div>
          <button class="tool t-cmd" data-act="cmd" aria-label="Daño de comandante">${IC.sword}</button>
          <button class="tool t-ctr" data-act="ctr" aria-label="Contadores">${IC.gem}</button>
          <button class="pass" data-act="pass"><span class="tt">0:00</span> · <b>Pasar turno</b></button>
          <div class="dead" data-act="deadtap"><div class="skull">${SKULL}</div><div class="dname"></div><div class="dinfo"></div></div>
          <div class="ov"></div>
        </div>
      </div></div>`).join('')}
  </div>
  <div class="alarm" aria-hidden="true"><div class="vign"></div><div class="beam"></div><div class="beam b2"></div><div class="strobe"></div>
    <div class="tape top"><div class="track"></div></div><div class="tape bot"><div class="track"></div></div></div>
  <button class="hamb" data-act="menu" aria-label="Menú de opciones"><span></span><span></span><span></span></button>
  ${game.prestart ? gateHTML() : ''}
  <div class="g-modals" id="g-modals"></div>
  <div class="toast-layer" id="g-toast"></div>`;
  ovState = {};
  fitGame();
  updateAll();
}
/* --- Pantalla de inicio: el tablero se ve detrás, borroso, con un botón grande --- */
let starting = false;
function gateHTML() {
  const fixed = game.firstMode !== 'random';
  return `<div class="gate"><div class="gate-card">
    <button class="gate-go" data-act="gate"><span class="gate-in"><b>${fixed ? 'Empieza ' + esc(game.players[game.firstMode].name) : '¿Quién empieza?'}</b>
      <small>${fixed ? 'Toca para comenzar' : 'Toca para elegir al azar'}</small></span></button>
    <button class="gate-exit" data-act="gate-exit">Salir al menú</button></div></div>`;
}
function beginStart() {
  if (!game || !game.prestart || starting) return;
  starting = true;
  const gid = game.id;
  const gate = $('.gate');
  if (gate) { gate.classList.add('out'); setTimeout(() => gate.remove(), 260); }
  audioCtx();
  const target = game.firstMode === 'random' ? rnd(game.players.length) : game.firstMode;
  const announce = () => {
    if (!game || game.id !== gid) { starting = false; return; }
    addCls(`.seat[data-i="${target}"]`, 'flash');
    setTimeout(() => $$('.seat').forEach(s => s.classList.remove('flash')), 1600);
    openOv(target, 'msg', { text: '¡Empiezas tú!', sub: game.timer.enabled ? 'Pulsa «Pasar turno» al acabar' : '', ms: 2800 });
    buzz([40, 40, 80]);
    // cuando desaparece el aviso empieza de verdad la partida (y el reloj)
    setTimeout(() => realStart(gid, target), 2800);
  };
  if (game.firstMode === 'random') spinFirst(target, announce); else announce();
}
function realStart(gid, i) {
  starting = false;
  if (!game || game.id !== gid || !game.prestart) return;
  game.prestart = false;
  const t = game.timer;
  t.active = i; t.first = i; t.acc = 0; t.since = t.enabled ? now() : null;
  game.startedAt = now();
  game.series = [[0, ...game.players.map(p => p.life)]];
  addLog({ type: 'start', i });
  persist();
  updateAll();
}
function fitGame() {
  const el = $('#game');
  if (el.hidden) return;
  let w = innerWidth, h = innerHeight;
  // iOS (app instalada): innerHeight a veces descuenta la barra de estado y deja una franja vacía.
  // La app ocupa toda la pantalla, así que usamos el tamaño real de la pantalla.
  if (isIOS() && isStandalone()) {
    const a = Math.min(screen.width, screen.height), b = Math.max(screen.width, screen.height);
    if (h > w) { w = a; h = b; } else { w = b; h = a; }
  }
  if (h > w) {
    el.style.width = h + 'px'; el.style.height = w + 'px';
    el.style.transform = settings.flip ? `translate(0,${h}px) rotate(-90deg)` : `translate(${w}px,0) rotate(90deg)`;
    el.className = settings.flip ? 'rot270' : 'rot90';
    if (isIOS() && !rotateHintShown) {
      rotateHintShown = true;
      setTimeout(() => toast('Gira el iPhone en horizontal (con el bloqueo de rotación desactivado) para ocultar la barra superior', 5000), 3800);
    }
  } else { el.style.width = w + 'px'; el.style.height = h + 'px'; el.style.transform = ''; el.className = 'land'; }
  cqUpdate();
}
let rotateHintShown = false;
addEventListener('resize', fitGame);
addEventListener('orientationchange', () => { fitGame(); setTimeout(fitGame, 300); });
if (window.visualViewport) visualViewport.addEventListener('resize', fitGame);

function updateAll() { if (game && !$('#game').hidden) game.players.forEach((_, i) => updatePanel(i)); }
function updatePanel(i) {
  const p = game.players[i];
  const seat = $(`.seat[data-i="${i}"]`);
  if (!seat) return;
  $('.life', seat).textContent = p.life;
  const dEl = $('.delta', seat);
  const pd = pending && pending.i === i && (pending.kind === 'life' || pending.kind === 'cmd') ? p.life - pending.lifeBefore : 0;
  if (pd) { dEl.textContent = (pd > 0 ? '+' : '−') + Math.abs(pd); dEl.className = 'delta show ' + (pd > 0 ? 'up' : 'down'); }
  else dEl.className = 'delta';
  const chips = [];
  game.players.forEach((q, j) => {
    const a = p.cmd[j]; if (!a) return;
    a.forEach((v, s) => { if (v > 0) chips.push(`<span class="chip ${v >= 15 ? 'warn' : ''}"><i style="${cv(q.color)}"></i>${v}${s ? '²' : ''}</span>`); });
  });
  if (p.poison) chips.push(`<span class="chip ${p.poison >= 7 ? 'warn' : ''}" title="Veneno">${CHIP_IC.poison}${p.poison}</span>`);
  if (p.tax[0] || p.tax[1]) chips.push(`<span class="chip" title="Impuesto de comandante">${CHIP_IC.tax}+${p.tax[0] * 2}${p.partner ? ' / +' + p.tax[1] * 2 : ''}</span>`);
  ['energy', 'exp', 'rad'].forEach(k => { if (p[k]) chips.push(`<span class="chip" title="${CTR[k].label}">${CHIP_IC[k]}${p[k]}</span>`); });
  setHTML($('.chips', seat), chips.join(''));
  setHTML($('.badges', seat), (game.monarch === i ? IC.crown : '') + (game.initiative === i ? IC.tower : ''));
  seat.classList.toggle('isdead', p.dead);
  seat.classList.toggle('low', !p.dead && p.life <= 10);
  if (p.dead) {
    $('.dname', seat).textContent = p.name;
    $('.dinfo', seat).textContent = `${p.place}º puesto` + (p.killedBy != null && p.killedBy !== i ? ` · eliminado por ${game.players[p.killedBy].name}` : '');
  }
  const t = game.timer;
  const act = t.enabled && t.active === i && !p.dead && !game.prestart;
  seat.classList.toggle('active', act);
  if (!act) seat.classList.remove('over');
  else { const tt = $('.tt', seat); if (tt) tt.textContent = fmtClock(turnElapsed()) + (t.since ? '' : ' · pausa'); }
  // valores de overlays abiertos
  $$('[data-val]', seat).forEach(el => {
    const [k, a, b] = el.dataset.val.split(':');
    let v;
    if (k === 'cmd') v = (p.cmd[a] || [0, 0])[+b];
    else if (k === 'tax') v = '+' + p.tax[+a] * 2;
    else v = p[k];
    el.textContent = v;
    if (k === 'cmd') el.classList.toggle('l', v >= 21);
  });
  $$('[data-tok]', seat).forEach(el => el.classList.toggle('on', game[el.dataset.tok] === i));
}

/* --- Overlays dentro del panel de cada jugador --- */
let ovState = {};
function openOv(i, type, data = {}) {
  commitPendingIfOther(i);
  const seat = $(`.seat[data-i="${i}"]`);
  if (!seat) return;
  ovState[i] = { type, data };
  const ov = $('.ov', seat);
  ov.innerHTML = OV[type](i, data);
  ov.classList.toggle('xl', closeOnLeft(seat));
  ov.classList.add('open');
  updatePanel(i);
  if (type === 'msg') setTimeout(() => { if (ovState[i] && ovState[i].type === 'msg') closeOv(i); }, data.ms || 2600);
}
/* ¿Queda el botón central a la derecha del jugador (en su propio sentido de lectura)?
   Se calcula con la posición del hueco en el tablero, sin transformaciones, y el giro del asiento. */
function closeOnLeft(seat) {
  const slot = seat.parentElement, board = slot.parentElement;
  const dx = board.clientWidth / 2 - (slot.offsetLeft + slot.offsetWidth / 2);
  const dy = board.clientHeight / 2 - (slot.offsetTop + slot.offsetHeight / 2);
  const rot = seat.classList.contains('r180') ? 180 : seat.classList.contains('r90') ? 90 : seat.classList.contains('r270') ? 270 : 0;
  const lx = rot === 0 ? dx : rot === 180 ? -dx : rot === 90 ? dy : -dy;
  return lx > 1;
}
function commitPendingIfOther(i) { if (pending && pending.i !== i) commitPending(); }
function closeOv(i) {
  const seat = $(`.seat[data-i="${i}"]`);
  delete ovState[i];
  if (!seat) return;
  const ov = $('.ov', seat);
  ov.classList.remove('open'); ov.innerHTML = '';
}
const OV = {
  cmd(i) {
    const p = game.players[i];
    const tiles = [];
    game.players.forEach((q, j) => {
      if (j === i) return;
      const slots = q.partner ? [0, 1] : [0];
      slots.forEach(s => tiles.push(`<div class="ctile" style="${cv(q.color)}">
        <div class="cn"><em>${esc(q.name)}${s ? ' · 2º' : ''}</em></div><div class="cv" data-val="cmd:${j}:${s}">0</div>
        <button class="ch m" data-hold="cmd:${i}:${j}:${s}:-1" aria-label="Restar">−</button>
        <button class="ch p" data-hold="cmd:${i}:${j}:${s}:1" aria-label="Sumar">+</button></div>`));
    });
    const n = tiles.length;
    const cols = n <= 3 ? n : Math.ceil(n / 2);
    const rows = n <= 3 ? 1 : 2;
    return `<div class="ovhead"><span>Daño de comandante recibido</span><b><span data-val="life"></span> vidas</b><button class="ovx" data-act="close" aria-label="Cerrar">${IC.close}</button></div>
      <div class="ovgrid" style="grid-template-columns:repeat(${cols},1fr);grid-template-rows:repeat(${rows},1fr)">${tiles.join('')}</div>`;
  },
  ctr(i) {
    const p = game.players[i];
    const t = (k, icon, label, valKey, hold) => `<div class="ctile ctr"><div class="cn">${label}</div><div class="cv" data-val="${valKey}">0</div>
      <button class="ch m" data-hold="${hold}:-1" aria-label="Restar">−</button><button class="ch p" data-hold="${hold}:1" aria-label="Sumar">+</button></div>`;
    const tiles = [
      t('poison', '', 'Veneno', 'poison', `ctr:${i}:poison`),
      t('tax', '', p.partner ? 'Impuesto 1' : 'Impuesto', 'tax:0', `tax:${i}:0`),
      ...(p.partner ? [t('tax', '', 'Impuesto 2', 'tax:1', `tax:${i}:1`)] : []),
      t('energy', '', 'Energía', 'energy', `ctr:${i}:energy`),
      t('exp', '', 'Experiencia', 'exp', `ctr:${i}:exp`),
      t('rad', '', 'Radiación', 'rad', `ctr:${i}:rad`),
      `<button class="ctile tok" data-act="tok" data-tok="monarch">${IC.crown}<span class="tl">Monarca</span></button>`,
      `<button class="ctile tok" data-act="tok" data-tok="initiative">${IC.tower}<span class="tl">Iniciativa</span></button>`,
      `<button class="ctile tok bad" data-act="concede">${IC.flag}<span class="tl">Me rindo</span></button>`,
    ];
    const cols = Math.ceil(tiles.length / 2);
    return `<div class="ovhead"><span>Contadores</span><button class="ovx" data-act="close" aria-label="Cerrar">${IC.close}</button></div>
      <div class="ovgrid" style="grid-template-columns:repeat(${cols},1fr);grid-template-rows:repeat(2,1fr)">${tiles.join('')}</div>`;
  },
  death(i, d) {
    return `<div class="ovc"><div class="sk-sm">${SKULL}</div><h3>¿Estás muerto?</h3><p>${d.reason}</p>
      <div class="obtns"><button class="obtn bad" data-act="dead-yes">Sí, estoy muerto</button><button class="obtn good" data-act="dead-no">No, sigo vivo</button></div></div>`;
  },
  killer(i, d) {
    const others = alive().filter(j => j !== i);
    return `<div class="ovc"><h3>¿Quién te ha eliminado?</h3>
      <div class="obtns">${others.map(j => `<button class="obtn kb ${d.suggest === j ? 'sug' : ''}" style="${cv(game.players[j].color)}" data-act="killer" data-j="${j}">${esc(game.players[j].name)}</button>`).join('')}
      <button class="obtn" data-act="killer" data-j="-1">Nadie / Yo mismo</button></div>
      <button class="obtn link" data-act="close">Cancelar</button></div>`;
  },
  revive(i) {
    return `<div class="ovc"><h3>¿${esc(game.players[i].name)} vuelve a la partida?</h3><p>Útil si se marcó la muerte por error.</p>
      <div class="obtns"><button class="obtn good" data-act="revive">Revivir</button><button class="obtn" data-act="close">Cancelar</button></div></div>`;
  },
  msg(i, d) { return `<div class="ovc"><div class="ovmsg">${d.text}</div>${d.sub ? `<p>${d.sub}</p>` : ''}</div>`; },
};

/* --- Gestos: toque (±1) y mantener pulsado (±10 / ±5) con multitáctil --- */
const holds = new Map();
function holdStep(el, big) {
  const a = el.dataset.hold.split(':');
  const k = a[0];
  if (k === 'life') change(+a[1], 'life', +a[2] * (big ? 10 : 1));
  else if (k === 'cmd') change(+a[1], 'cmd', +a[4] * (big ? 5 : 1), +a[2], +a[3]);
  else if (k === 'ctr') change(+a[1], a[2], +a[3] * (big ? 5 : 1));
  else if (k === 'tax') change(+a[1], 'tax', +a[3], null, +a[2]);
}
function bindGameInput() {
  const root = $('#game');
  const start = (id, target) => {
    const el = target && target.closest ? target.closest('[data-hold]') : null;
    if (!el) return null;
    const st = { el, held: false };
    holds.set(id, st);
    el.classList.add('press');
    st.t1 = setTimeout(() => {
      st.held = true; holdStep(el, true);
      st.t2 = setInterval(() => holdStep(el, true), 550);
    }, 450);
    return el;
  };
  const fin = (id, apply) => {
    const st = holds.get(id);
    if (!st) return;
    holds.delete(id);
    clearTimeout(st.t1); clearInterval(st.t2);
    st.el.classList.remove('press');
    if (apply && !st.held) holdStep(st.el, false);
  };
  if (window.PointerEvent) {
    root.addEventListener('pointerdown', e => {
      if (!start(e.pointerId, e.target)) return;
      e.preventDefault();
      try { e.target.closest('[data-hold]').setPointerCapture(e.pointerId); } catch (er) { /* */ }
    });
    root.addEventListener('pointerup', e => fin(e.pointerId, true));
    root.addEventListener('pointercancel', e => fin(e.pointerId, false));
  } else {
    // Safari antiguo (iOS 12): eventos táctiles, también multitáctil
    root.addEventListener('touchstart', e => {
      let used = false;
      for (let k = 0; k < e.changedTouches.length; k++) { const t = e.changedTouches[k]; if (start('t' + t.identifier, t.target)) used = true; }
      if (used) e.preventDefault(); // evita el zoom por doble toque y el clic fantasma
    }, { passive: false });
    const each = (e, apply) => { for (let k = 0; k < e.changedTouches.length; k++) fin('t' + e.changedTouches[k].identifier, apply); };
    root.addEventListener('touchend', e => each(e, true));
    root.addEventListener('touchcancel', e => each(e, false));
    // que la pantalla de juego no se desplace ni rebote (salvo listas con scroll)
    root.addEventListener('touchmove', e => { if (!e.target.closest('.modal, .hist, .scrollx, .pick-list')) e.preventDefault(); }, { passive: false });
    // ratón (por si se usa en un ordenador antiguo)
    root.addEventListener('mousedown', e => { if (start('m', e.target)) e.preventDefault(); });
    addEventListener('mouseup', () => fin('m', true));
  }
  root.addEventListener('contextmenu', e => e.preventDefault());
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const seat = b.closest('.seat');
    const i = seat ? +seat.dataset.i : null;
    const a = b.dataset.act;
    switch (a) {
      case 'menu': openGameMenu(); break;
      case 'gate': beginStart(); break;
      case 'gate-exit': leaveGame(); break;
      case 'cmd': case 'ctr': openOv(i, a); break;
      case 'close': closeOv(i); commitPending(); break;
      case 'pass': passTurn(); break;
      case 'tok': toggleToken(i, b.dataset.tok); break;
      case 'concede': openOv(i, 'death', { reason: 'Vas a marcarte como eliminado.' }); break;
      case 'dead-no': game.players[i].ignoreLethal = true; persist(); closeOv(i); toast('¡Sigue luchando!'); break;
      case 'dead-yes': {
        const others = alive().filter(j => j !== i);
        const sug = lethalSource(game.players[i]);
        if (others.length === 1) eliminate(i, others[0]);
        else if (!settings.askKiller || others.length === 0) eliminate(i, null);
        else openOv(i, 'killer', { suggest: sug });
        break;
      }
      case 'killer': { const j = +b.dataset.j; eliminate(i, j < 0 ? null : j); break; }
      case 'deadtap': if (!ovState[i]) openOv(i, 'revive'); break;
      case 'revive': revive(i); break;
    }
  });
}

/* --- ¿Quién empieza? (animación) --- */
function spinFirst(target, done) {
  const n = game.players.length;
  const seq = [];
  let k = rnd(n);
  const total = 14 + n * 2 + ((target - (k + 14 + n * 2)) % n + n) % n;
  for (let s = 0; s <= total; s++) seq.push((k + s) % n);
  let idx = 0;
  const step = () => {
    $$('.seat').forEach(s => s.classList.remove('pick'));
    const cur = seq[idx];
    addCls(`.seat[data-i="${cur}"]`, 'pick');
    buzz(5);
    idx++;
    if (idx < seq.length) setTimeout(step, 55 + Math.pow(idx / seq.length, 3) * 380);
    else setTimeout(() => { $$('.seat').forEach(s => s.classList.remove('pick')); done(); }, 250);
  };
  step();
}
function randomPlayer() {
  const al = alive();
  const target = al[rnd(al.length)];
  const seq = [];
  let k = rnd(al.length);
  const steps = 12 + al.length * 2;
  for (let s = 0; s < steps; s++) seq.push(al[(k + s) % al.length]);
  seq.push(target);
  let idx = 0;
  const step = () => {
    $$('.seat').forEach(s => s.classList.remove('pick'));
    addCls(`.seat[data-i="${seq[idx]}"]`, 'pick');
    idx++;
    if (idx < seq.length) setTimeout(step, 50 + Math.pow(idx / seq.length, 3) * 320);
    else setTimeout(() => { $$('.seat').forEach(s => s.classList.remove('pick')); openOv(target, 'msg', { text: '¡Te toca!', ms: 2200 }); buzz([40, 40, 80]); }, 300);
  };
  step();
}

/* --- Menú central --- */
let menuRot = 0;
/* El cronómetro de turno se congela mientras el menú central (o algo abierto desde él) está en pantalla */
let menuPaused = false;
function pauseForMenu() {
  const t = game && game.timer;
  if (!t || !t.enabled || !t.since) return;
  t.acc = turnElapsed(); t.since = null; menuPaused = true;
  persist(); updateAll();
}
function resumeFromMenu() {
  if (!menuPaused) return;
  menuPaused = false;
  const t = game && game.timer;
  if (t && t.enabled && !t.since) { t.since = now(); persist(); updateAll(); }
}
function gameModalsClosed() {
  const host = $('#g-modals');
  if (host && !host.querySelector('.modal-wrap')) resumeFromMenu();
}
function openGameMenu(view) {
  commitPending();
  pauseForMenu();
  const t = game.timer;
  const lastE = game.undo.length ? game.log[game.undo[game.undo.length - 1].logLen] : null;
  const I = {
    undo: ['undo', 'Deshacer', lastE ? logText(lastE, game.players) : 'Nada que deshacer', !game.undo.length, 'hl'],
    hist: ['hist', 'Historial', pl(game.log.length, 'movimiento', 'movimientos')],
    pass: ['pass', 'Pasar turno', game.prestart ? 'Aún no ha empezado' : `Le toca a ${esc(game.players[t.active].name)}`, !!game.prestart],
    pause: ['pause', t.since || menuPaused ? 'Pausar' : 'Reanudar', 'Cronómetro de turno', !!game.prestart],
    timer: ['timer', 'Cronómetro', 'Activar los turnos'],
    random: ['random', 'Al azar', 'Elegir un jugador'],
    dice: ['dice', 'Dados', 'Dado, moneda o jugador'],
    end: ['end', 'Terminar', 'Elegir ganador', false, 'hl'],
    fs: ['fs', 'Pantalla completa', 'Sin barras'],
    rot: ['rot', 'Girar menú', 'Hacia el otro lado'],
    flip: ['flip', 'Invertir', 'Si se ve al revés'],
    restart: ['restart', 'Reiniciar', 'Mismos jugadores'],
    exit: ['exit', 'Salir', 'La partida se guarda'],
  };
  const main = [I.undo, t.enabled ? I.pass : I.hist, I.dice, I.end];
  const FOLDERS = {
    partida: { label: 'Partida', sub: t.enabled ? 'Historial, pausa, reiniciar, salir' : 'Cronómetro, al azar, reiniciar, salir', items: t.enabled ? [I.hist, I.pause, I.restart, I.exit] : [I.timer, I.random, I.restart, I.exit] },
    pantalla: { label: 'Pantalla', sub: 'Completa, girar, invertir', items: [I.fs, I.rot, I.flip] },
  };
  const subOf = f => f.sub;
  const itemHTML = ([a, l, s, dis, cls]) => `<button class="gm-item ${cls || ''}" data-a="${a}" ${dis ? 'disabled' : ''}><span>${l}</span><small>${clipHTML(s, 22)}</small></button>`;
  const X = `<button class="gm-x" data-a="close" aria-label="Cerrar menú">${IC.close}</button>`;
  const render = v => {
    const f = FOLDERS[v];
    if (f) return `<div class="gm-head"><button class="gm-back" data-a="back" aria-label="Volver">${IC.back}</button><h2>${f.label}</h2>${X}</div>
      <div class="gm-grid">${f.items.map(itemHTML).join('')}</div>`;
    return `<div class="gm-head"><h2>Menú</h2>
        <span class="gm-pills"><span class="pill">Partida ${game.prestart ? '0:00' : fmtClock(now() - game.startedAt)}</span>${t.enabled && !game.prestart ? `<span class="pill">Ronda ${t.round} · Turno ${t.turn}</span>` : ''}</span>${X}</div>
      <div class="gm-grid gm-main">${main.map(itemHTML).join('')}</div>
      <div class="gm-folders">${Object.keys(FOLDERS).map(k => `<button class="gm-folder" data-f="${k}"><span>${FOLDERS[k].label}</span><small>${subOf(FOLDERS[k])}</small><i>›</i></button>`).join('')}</div>`;
  };
  const m = modal({
    rot: menuRot, cls: 'gmenu',
    html: render(view),
    onOpen: (w, close) => {
      const body = $('.modal-body', w);
      body.onclick = e => {
        const fb = e.target.closest('[data-f]');
        if (fb) { body.innerHTML = render(fb.dataset.f); return; }
        const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
        const a = b.dataset.a;
        if (a === 'back') { body.innerHTML = render(); return; }
        close();
        switch (a) {
          case 'close': break;
          case 'undo': undo(); break;
          case 'hist': openHistory(); break;
          case 'pass': passTurn(); break;
          case 'pause': if (menuPaused) { menuPaused = false; toast('Cronómetro en pausa'); } else togglePause(); break;
          case 'timer': pickPlayer('¿De quién es el turno ahora?', i => enableTimer(i)); break;
          case 'dice': openDice(); break;
          case 'fs': goFullscreen().then(() => lockOrientation('landscape')); break;
          case 'rot': menuRot = menuRot ? 0 : 180; openGameMenu('pantalla'); break;
          case 'flip': settings.flip = !settings.flip; saveSettings(); fitGame(); toast('Pantalla invertida (solo si el sistema no gira solo)'); break;
          case 'restart': modal({ rot: menuRot, title: 'Reiniciar partida', html: '<p>Se vuelve a empezar con los mismos jugadores y asientos. La partida actual no se guardará.</p>', buttons: [{ label: 'Cancelar', cls: 'ghost' }, { label: 'Reiniciar', cls: 'danger', onClick: () => restartGame() }] }); break;
          case 'end': openEndGame(); break;
          case 'exit': leaveGame(); break;
          case 'random': randomPlayer(); break;
        }
      };
    },
  });
  return m;
}
function pickPlayer(title, cb, list = alive()) {
  modal({
    rot: menuRot, title,
    html: `<div class="pick-list">${list.map(i => `<button class="btn colorbtn" style="${cv(game.players[i].color)}" data-i="${i}">${esc(game.players[i].name)}</button>`).join('')}</div>`,
    buttons: [{ label: 'Cancelar', cls: 'ghost' }],
    onOpen: (w, close) => { $('.pick-list', w).onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; close(); cb(+b.dataset.i); }; },
  });
}
function openHistory() {
  const P = game.players;
  const rows = game.log.slice().reverse().map(e => {
    const p = P[logActor(e)];
    return `<div class="hrow"><span class="tm">${fmtClock(e.t - game.startedAt)}</span><span class="dot" style="background:${fill(p ? p.color : '#666')}"></span><span class="grow">${logText(e, P)}${e.round ? ` <small>· R${e.round}</small>` : ''}</span></div>`;
  }).join('');
  modal({
    rot: menuRot, title: 'Historial',
    html: `<div class="hist">${rows || '<div class="empty">Sin movimientos</div>'}</div>`,
    buttons: [{ label: 'Deshacer último', cls: 'primary', onClick: () => { undo(); openHistory(); } }, { label: 'Cerrar', cls: 'ghost' }],
  });
}
function openDice() {
  modal({
    rot: menuRot, title: 'Dados y azar',
    html: `<div class="dice-out" id="dOut">?</div><div class="dice-row">
      <button class="btn" data-d="6">d6</button><button class="btn" data-d="20">d20</button><button class="btn" data-d="coin">Moneda</button><button class="btn" data-d="player">Jugador</button>
      <button class="btn" data-d="4">d4</button><button class="btn" data-d="8">d8</button><button class="btn" data-d="10">d10</button><button class="btn" data-d="12">d12</button></div>`,
    buttons: [{ label: 'Cerrar', cls: 'ghost' }],
    onOpen: (w, close) => {
      $('.dice-row', w).onclick = e => {
        const b = e.target.closest('[data-d]'); if (!b) return;
        const d = b.dataset.d;
        if (d === 'player') { close(); randomPlayer(); return; }
        const out = $('#dOut', w);
        let k = 0;
        const roll = () => d === 'coin' ? (rnd(2) ? 'Cara' : 'Cruz') : 1 + rnd(+d);
        const anim = setInterval(() => { out.textContent = roll(); if (++k > 9) { clearInterval(anim); const r = roll(); out.textContent = r; buzz(30); } }, 55);
      };
    },
  });
}
function restartGame() {
  const cfg = clone(game.cfg);
  cfg.first = 'random';
  game = null;
  startGame(cfg);
}
function openEndGame() {
  const al = alive();
  modal({
    rot: menuRot, title: 'Terminar partida',
    html: `<p>¿Quién ha ganado?</p><div class="pick-list">${al.map(i => `<button class="btn colorbtn" style="${cv(game.players[i].color)}" data-w="${i}">${esc(game.players[i].name)} <small>${game.players[i].life} vidas</small></button>`).join('')}
      <button class="btn" data-w="-1">Empate o sin ganador</button>
      <button class="btn danger" data-w="discard">Descartar (no se guarda)</button></div>`,
    buttons: [{ label: 'Cancelar', cls: 'ghost' }],
    onOpen: (w, close) => {
      $('.pick-list', w).onclick = e => {
        const b = e.target.closest('[data-w]'); if (!b) return;
        close();
        if (b.dataset.w === 'discard') {
          modal({ rot: menuRot, title: 'Descartar partida', html: '<p>La partida no contará en las estadísticas.</p>', buttons: [{ label: 'Cancelar', cls: 'ghost' }, { label: 'Descartar', cls: 'danger', onClick: () => { game = null; persist(); leaveGame(); } }] });
          return;
        }
        endGame(+b.dataset.w < 0 ? null : +b.dataset.w);
      };
    },
  });
}
function declareWinner(w) {
  if (!game) return;
  const p = game.players[w];
  buzz([80, 60, 80, 60, 200]);
  modal({
    rot: 0, dismiss: false,
    html: `<div style="text-align:center"><div class="bigcrown" style="width:96px;margin:0 auto;rotate:-6deg;filter:drop-shadow(3px 3px 0 #16100e)">${IC.crown}</div><h2 style="font-size:1.8rem;margin:.2em 0">¡${esc(p.name)} gana!</h2>
      <p class="mut">${fmtDur(now() - game.startedAt)}${game.timer.enabled ? ` · ${pl(game.timer.round, 'ronda', 'rondas')}` : ''}</p></div>`,
    buttons: [{ label: 'Deshacer', cls: 'ghost', onClick: () => undo() }, { label: 'Ver estadísticas', cls: 'primary', onClick: () => endGame(w) }],
  });
}
function endGame(winner) {
  clearAlarm();
  commitPending();
  const g = game;
  if (g.timer.enabled) {
    const a = g.players[g.timer.active];
    if (a && !a.dead) a.st.turns.push(turnElapsed());
  }
  // puestos de los supervivientes
  const al = alive();
  if (winner != null) {
    g.players[winner].place = 1;
    al.filter(i => i !== winner).sort((a, b) => g.players[b].life - g.players[a].life).forEach((i, k) => { g.players[i].place = 2 + k; });
  } else al.forEach(i => { g.players[i].place = 1; });
  sample();
  const end = now();
  const rec = {
    id: g.id, date: g.startedAt, end, duration: end - g.startedAt, startLife: g.startLife, n: g.players.length,
    timer: g.timer.enabled, rounds: g.timer.enabled ? g.timer.round : null, turns: g.timer.enabled ? g.timer.turn : null, winner,
    players: g.players.map(p => ({
      profileId: p.profileId, name: p.name, color: p.color, partner: p.partner, place: p.place, killedBy: p.killedBy,
      deathAt: p.deathAt ? Math.round((p.deathAt - g.startedAt) / 1000) : null, deathRound: p.deathRound,
      life: p.life, poison: p.poison, kills: p.st.kills, lost: p.st.lost, gained: p.st.gained,
      cmdDealt: p.st.cmdDealt, cmdTaken: p.st.cmdTaken, low: p.st.low, high: p.st.high,
      turns: p.st.turns.map(x => Math.round(x / 1000)), cmd: p.cmd, tax: p.tax,
    })),
    series: g.series, log: g.log.slice(-800),
  };
  games.push(rec);
  saveGames();
  game = null; persist();
  keepAwake(false);
  lockOrientation('portrait');
  closeAllModals();
  go('gamedetail', { id: rec.id, fresh: true });
}

/* ====================================================================
   RESUMEN DE PARTIDA
   ==================================================================== */
function lifeChart(rec) {
  const S = rec.series;
  if (!S || S.length < 2) return '<p class="mut">Sin datos suficientes para la gráfica.</p>';
  const W = 640, H = 280, L = 34, R = 12, T = 12, B = 26;
  const tMax = Math.max(1, S[S.length - 1][0]);
  const vals = S.flatMap(r => r.slice(1));
  const yMax = Math.max(rec.startLife, ...vals), yMin = Math.min(0, ...vals);
  const x = t => L + (t / tMax) * (W - L - R);
  const y = v => T + ((yMax - v) / (yMax - yMin || 1)) * (H - T - B);
  let g = '';
  const step = Math.max(5, Math.ceil((yMax - yMin) / 5 / 5) * 5);
  for (let v = Math.ceil(yMin / step) * step; v <= yMax; v += step) {
    g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${v === 0 ? '#b8141f' : 'rgba(22,16,14,.18)'}" stroke-width="${v === 0 ? 1.5 : 1}" ${v === 0 ? '' : 'stroke-dasharray="3 4"'}/>
      <text x="${L - 6}" y="${y(v) + 4}" fill="#6d5f57" font-weight="700" font-size="11" text-anchor="end">${v}</text>`;
  }
  const mins = tMax / 60;
  const tStep = mins > 90 ? 30 : mins > 40 ? 15 : mins > 15 ? 5 : mins > 5 ? 2 : 1;
  for (let m = 0; m <= mins; m += tStep) g += `<text x="${x(m * 60)}" y="${H - 6}" fill="#6d5f57" font-weight="700" font-size="11" text-anchor="middle">${m}′</text>`;
  const lines = rec.players.map((p, k) => {
    let d = '';
    S.forEach((r, idx) => { const xx = x(r[0]).toFixed(1), yy = y(r[k + 1]).toFixed(1); d += idx ? `H${xx}V${yy}` : `M${xx} ${yy}`; });
    d += `H${x(tMax).toFixed(1)}`;
    let mark = '';
    if (p.deathAt != null) {
      const row = S.filter(r => r[0] <= p.deathAt).pop() || S[S.length - 1];
      mark = `<g transform="translate(${x(p.deathAt).toFixed(1)} ${y(row[k + 1]).toFixed(1)})"><circle r="8" fill="${INK}" stroke="#f1e8d3" stroke-width="2"/><path d="M-3.5-3.5l7 7m0-7-7 7" stroke="#f1e8d3" stroke-width="2.2" stroke-linecap="round"/></g>`;
    }
    const [c1, c2] = parts(p.color);
    return `<path d="${d}" fill="none" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${c1}" stroke-width="4" stroke-linejoin="round"/>${c2 ? `<path d="${d}" fill="none" stroke="${c2}" stroke-width="4" stroke-dasharray="9 9" stroke-linejoin="round"/>` : ''}${mark}`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolución de la vida">${g}${lines}</svg>
    <div class="legend">${rec.players.map(p => `<span><i style="background:${fill(p.color)}"></i>${esc(p.name)}</span>`).join('')}</div>`;
}
function awardsFor(rec) {
  const P = rec.players;
  const top = (fn, min = 1) => { let best = null, bv = -Infinity; P.forEach((p, i) => { const v = fn(p); if (v != null && v > bv) { bv = v; best = i; } }); return best != null && bv >= min ? [best, bv] : null; };
  const low = (fn) => { let best = null, bv = Infinity; P.forEach((p, i) => { const v = fn(p); if (v != null && v < bv) { bv = v; best = i; } }); return best != null ? [best, bv] : null; };
  const avg = p => (p.turns && p.turns.length ? sum(p.turns) / p.turns.length : null);
  const out = [];
  const a = (ic, t, r, txt) => { if (r) out.push(`<div class="award"><b>${t}</b><span class="who"><i class="dot" style="background:${fill(P[r[0]].color)}"></i>${esc(P[r[0]].name)}</span><small>${txt(r[1])}</small></div>`); };
  a('', 'Verdugo', top(p => p.kills), v => pl(v, 'eliminación', 'eliminaciones'));
  a('', 'General', top(p => p.cmdDealt), v => `${v} de daño de comandante`);
  a('', 'Sanador', top(p => p.gained), v => `+${v} vidas ganadas`);
  a('', 'Saco de boxeo', top(p => p.lost), v => `${v} vidas perdidas`);
  if (P.some(p => p.turns && p.turns.length > 1)) {
    a('', 'Tortuga', top(p => (p.turns && p.turns.length ? avg(p) : null), 0), v => `${fmtClock(v * 1000)} por turno`);
    a('', 'Rayo', low(p => (p.turns && p.turns.length ? avg(p) : null)), v => `${fmtClock(v * 1000)} por turno`);
  }
  a('', 'Superviviente', top(p => (p.low <= 5 && p.place === 1 ? 10 - p.low : null), 0), () => 'ganó al borde de la muerte');
  return out.join('');
}
function summaryHTML(rec) {
  const P = rec.players;
  const w = rec.winner != null ? P[rec.winner] : null;
  const order = P.map((p, i) => ({ p, i })).sort((a, b) => (a.p.place || 99) - (b.p.place || 99));
  const tt = p => (p.turns && p.turns.length ? sum(p.turns) : 0);
  const hasTurns = P.some(p => p.turns && p.turns.length);
  return `
    <div class="winner" style="${cv(w ? w.color : '#2a2230')}">${w ? `<div class="crown">${IC.crown}</div>` : ''}<h2>${w ? esc(w.name) + ' gana' : 'Empate'}</h2>
      <p>${fmtDateTime(rec.date)}</p></div>
    <div class="kpis k3">
      <div class="kpi"><b>${fmtDur(rec.duration)}</b><span>Duración</span></div>
      <div class="kpi"><b>${rec.rounds != null ? rec.rounds : '—'}</b><span>Rondas</span></div>
      <div class="kpi"><b>${rec.n}</b><span>Jugadores · ${rec.startLife} vidas</span></div>
    </div>
    <div class="sec-title">Clasificación</div>
    <div class="card">${order.map(({ p, i }) => `<div class="standing"><div class="place-badge ${p.place === 1 && rec.winner != null ? 'p1' : ''}">${p.place}º</div>
      <div class="avatar" style="background:${fill(p.color)};width:34px;height:34px;font-size:.95rem">${esc(initials(p.name))}</div>
      <div class="grow"><b>${esc(p.name)}</b><small class="mut">${p.deathAt != null ? `Muerto ${p.killedBy != null && p.killedBy !== i ? 'por ' + esc(P[p.killedBy].name) + ' · ' : ''}min ${Math.floor(p.deathAt / 60)}${p.deathRound ? ' · ronda ' + p.deathRound : ''}` : `Termina con ${p.life} vidas`}</small></div>
      ${p.kills ? `<span class="kills">${pl(p.kills, 'baja', 'bajas')}</span>` : ''}</div>`).join('')}</div>
    <div class="sec-title">Evolución de la vida</div>
    <div class="card">${lifeChart(rec)}</div>
    <div class="sec-title">Premios</div>
    <div class="awards">${awardsFor(rec) || '<p class="mut">Sin premios esta vez.</p>'}</div>
    <div class="sec-title">Estadísticas por jugador</div>
    <div class="card scrollx" style="padding:8px 10px"><table class="tbl"><thead><tr><th>Jugador</th><th>Vida perdida</th><th>Vida ganada</th><th>Cmd. infligido</th><th>Cmd. recibido</th><th>Elim.</th><th>Vida mín.</th>${hasTurns ? '<th>Tiempo total</th><th>Turno medio</th><th>Turno máx.</th>' : ''}</tr></thead>
      <tbody>${P.map(p => `<tr><td><span class="dot" style="display:inline-block;background:${fill(p.color)};width:10px;height:10px;margin-right:6px;vertical-align:middle"></span>${esc(p.name)}</td>
        <td>${p.lost}</td><td>${p.gained}</td><td>${p.cmdDealt}</td><td>${p.cmdTaken}</td><td>${p.kills}</td><td>${p.low}</td>
        ${hasTurns ? `<td>${fmtClock(tt(p) * 1000)}</td><td>${p.turns.length ? fmtClock((tt(p) / p.turns.length) * 1000) : '—'}</td><td>${p.turns.length ? fmtClock(Math.max(...p.turns) * 1000) : '—'}</td>` : ''}</tr>`).join('')}</tbody></table></div>
    ${cmdMatrix(rec)}
    <details class="card"><summary>Historial de la partida (${rec.log ? rec.log.length : 0})</summary>
      <div class="hist" style="max-height:none">${(rec.log || []).slice().reverse().map(e => { const p = P[logActor(e)]; return `<div class="hrow"><span class="tm">${fmtClock(e.t - rec.date)}</span><span class="dot" style="background:${fill(p ? p.color : '#666')}"></span><span class="grow">${logText(e, P)}</span></div>`; }).join('')}</div></details>`;
}
function cmdMatrix(rec) {
  const P = rec.players;
  const any = P.some(p => Object.values(p.cmd || {}).some(a => a.some(v => v > 0)));
  if (!any) return '';
  return `<div class="sec-title">Daño de comandante (fila recibe de columna)</div>
    <div class="card scrollx" style="padding:8px 10px"><table class="tbl"><thead><tr><th></th>${P.map(p => `<th >${esc(p.name)}</th>`).join('')}</tr></thead>
    <tbody>${P.map((p, i) => `<tr><td>${esc(p.name)}</td>${P.map((q, j) => { if (i === j) return '<td class="mut">—</td>'; const a = (p.cmd || {})[j] || [0, 0]; const v = a[0] + (a[1] || 0); return `<td style="${v >= 21 ? 'color:#ff6b6b;font-weight:800' : ''}">${v || ''}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function scrGameDetail(arg) {
  const rec = games.find(g => g.id === arg.id);
  if (!rec) { go('stats', 'games'); return; }
  app.innerHTML = `<div class="page">
    ${topbar(arg.fresh ? 'Fin de la partida' : 'Partida', arg.fresh ? 'home' : 'stats-games')}
    ${summaryHTML(rec)}
    <div class="stack" style="margin-top:16px">
      ${arg.fresh ? `<button class="btn primary block" id="again">Revancha</button><button class="btn block" id="toStats">Estadísticas generales</button><button class="btn ghost block" data-back="home">Menú principal</button>`
      : `<button class="btn danger block" id="delG">Eliminar esta partida</button>`}
    </div></div>`;
  if (arg.fresh) {
    $('#again').onclick = () => {
      const cfg = { life: rec.startLife, timer: rec.timer, limit: settings.lastSetup ? settings.lastSetup.limit : 0, first: 'random', players: rec.players.map(p => ({ name: p.name, color: p.color, profileId: p.profileId, partner: p.partner })) };
      startGame(cfg);
    };
    $('#toStats').onclick = () => go('stats');
  } else {
    $('#delG').onclick = () => confirmBox('Eliminar partida', 'Se borrará de las estadísticas. No se puede deshacer.', 'Eliminar', () => { games = games.filter(g => g.id !== rec.id); saveGames(); go('stats', 'games'); });
  }
}

/* ====================================================================
   ESTADÍSTICAS
   ==================================================================== */
let statsPeriod = 'all';
const PERIODS = { all: ['Todo', 0], d30: ['30 días', 30], d90: ['90 días', 90], y: ['Este año', -1] };
function periodFilter(k) {
  const [, d] = PERIODS[k];
  if (!d) return () => true;
  if (d < 0) { const y = new Date().getFullYear(); return g => new Date(g.date).getFullYear() === y; }
  const from = now() - d * 864e5;
  return g => g.date >= from;
}
function computeStats(filter) {
  const gs = games.filter(filter).slice().sort((a, b) => a.date - b.date);
  const by = {};
  profiles.forEach(p => {
    by[p.id] = { id: p.id, name: p.name, color: p.color, played: 0, wins: 0, places: [], kills: 0, deaths: 0, firstOut: 0, cmdDealt: 0, cmdTaken: 0,
      gained: 0, lost: 0, turnSum: 0, turnCnt: 0, longestTurn: 0, streak: 0, best: 0, durSum: 0, killedBy: {}, killed: {}, pods: {}, h2h: {}, last: [] };
  });
  const keyOf = pl => pl.profileId || 'g:' + pl.name;
  gs.forEach(g => {
    g.players.forEach((pl, idx) => {
      const s = by[pl.profileId];
      if (!s) return;
      const won = g.winner === idx;
      s.played++; s.durSum += g.duration;
      if (won) { s.wins++; s.streak++; s.best = Math.max(s.best, s.streak); } else s.streak = 0;
      if (pl.place) s.places.push(pl.place);
      s.kills += pl.kills || 0;
      s.cmdDealt += pl.cmdDealt || 0; s.cmdTaken += pl.cmdTaken || 0; s.gained += pl.gained || 0; s.lost += pl.lost || 0;
      (pl.turns || []).forEach(t => { s.turnSum += t; s.turnCnt++; s.longestTurn = Math.max(s.longestTurn, t); });
      if (pl.deathAt != null) {
        s.deaths++;
        if (pl.place === g.n) s.firstOut++;
        if (pl.killedBy != null && pl.killedBy !== idx) { const k = g.players[pl.killedBy]; const kk = keyOf(k); s.killedBy[kk] = s.killedBy[kk] || { name: k.name, color: k.color, n: 0 }; s.killedBy[kk].n++; }
      }
      const pod = (s.pods[g.n] = s.pods[g.n] || { played: 0, wins: 0 }); pod.played++; if (won) pod.wins++;
      g.players.forEach((o, j) => {
        if (j === idx) return;
        if (o.killedBy === idx) { const kk = keyOf(o); s.killed[kk] = s.killed[kk] || { name: o.name, color: o.color, n: 0 }; s.killed[kk].n++; }
        if (o.profileId && by[o.profileId]) {
          const h = (s.h2h[o.profileId] = s.h2h[o.profileId] || { games: 0, mine: 0, theirs: 0 });
          h.games++; if (won) h.mine++; if (g.winner === j) h.theirs++;
        }
      });
      s.last.push({ id: g.id, date: g.date, place: pl.place, n: g.n, won });
    });
  });
  Object.values(by).forEach(s => { s.avgPlace = s.places.length ? sum(s.places) / s.places.length : null; s.last.reverse(); });
  return { games: gs, by };
}
function scrStats(tab = 'rank') {
  const filt = periodFilter(statsPeriod);
  const st = computeStats(filt);
  const gs = st.games;
  const list = Object.values(st.by).filter(s => s.played > 0)
    .sort((a, b) => b.wins - a.wins || pct(b.wins, b.played) - pct(a.wins, a.played) || b.played - a.played);
  const avgDur = gs.length ? sum(gs.map(g => g.duration)) / gs.length : 0;
  const longest = gs.reduce((m, g) => (g.duration > (m ? m.duration : 0) ? g : m), null);
  const podCount = {}; gs.forEach(g => { podCount[g.n] = (podCount[g.n] || 0) + 1; });
  const favPod = Object.entries(podCount).sort((a, b) => b[1] - a[1])[0];
  app.innerHTML = `<div class="page">
    ${topbar('Estadísticas')}
    <div class="seg" id="perSeg" style="margin-bottom:12px">${Object.entries(PERIODS).map(([k, [l]]) => `<button class="${k === statsPeriod ? 'on' : ''}" data-p="${k}">${l}</button>`).join('')}</div>
    <div class="kpis">
      <div class="kpi"><b>${gs.length}</b><span>Partidas</span></div>
      <div class="kpi"><b>${gs.length ? fmtDur(avgDur) : '—'}</b><span>Duración media</span></div>
      <div class="kpi"><b>${longest ? fmtDur(longest.duration) : '—'}</b><span>Partida más larga</span></div>
      <div class="kpi"><b>${favPod ? favPod[0] + ' jug.' : '—'}</b><span>Mesa más habitual</span></div>
    </div>
    <div class="tabs"><button class="btn sm ${tab === 'rank' ? 'primary' : ''}" data-t="rank">Ranking</button><button class="btn sm ${tab === 'games' ? 'primary' : ''}" data-t="games">Partidas</button></div>
    <div id="tabBody">${tab === 'rank' ? rankHTML(list) : gamesHTML(gs)}</div>
  </div>`;
  $('#perSeg').onclick = e => { const b = e.target.closest('[data-p]'); if (!b) return; statsPeriod = b.dataset.p; scrStats(tab); };
  $('.tabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) { current.arg = b.dataset.t; scrStats(b.dataset.t); } };
  $('#tabBody').onclick = e => {
    const r = e.target.closest('[data-pid]'); if (r) go('player', r.dataset.pid);
    const g = e.target.closest('[data-gid]'); if (g) go('gamedetail', { id: g.dataset.gid });
  };
}
function rankHTML(list) {
  if (!list.length) return `<div class="empty card">Todavía no hay partidas con jugadores registrados en este periodo.<br><br>Crea perfiles en <b>Jugadores</b> y elígelos al empezar cada partida.</div>`;
  return `<div class="rank">${list.map((s, k) => `<button class="rk ${k === 0 ? 'first' : ''}" data-pid="${s.id}">
      <div class="pos">${k + 1}</div>
      <div class="nm"><span class="dot" style="background:${fill(s.color)}"></span><span>${esc(s.name)}</span></div>
      <div class="val"><b>${pct(s.wins, s.played)}%</b><small>${s.wins}V / ${s.played}P</small></div>
      <div class="bar" style="${cv(s.color)}"><i style="width:${pct(s.wins, s.played)}%"></i></div>
    </button>`).join('')}</div>
    <p class="mut" style="font-size:.8rem;margin-top:10px">Ordenado por victorias. Toca un jugador para ver su ficha completa: némesis, víctima favorita, rachas, cara a cara…</p>`;
}
function gamesHTML(gs) {
  if (!gs.length) return `<div class="empty card">No hay partidas en este periodo.</div>`;
  return `<div class="glist">${gs.slice().reverse().map(g => {
    const w = g.winner != null ? g.players[g.winner] : null;
    return `<button class="gi" data-gid="${g.id}"><div class="dots">${g.players.map(p => `<i style="background:${fill(p.color)}"></i>`).join('')}</div>
      <div class="grow"><div class="t">${w ? 'Gana ' + esc(w.name) : 'Empate'}</div><small class="mut">${fmtDateTime(g.date)} · ${g.n} jug. · ${fmtDur(g.duration)}</small></div><span class="chev">›</span></button>`;
  }).join('')}</div>`;
}
function scrPlayer(id) {
  const st = computeStats(periodFilter(statsPeriod));
  const s = st.by[id];
  if (!s) { go('stats'); return; }
  const top = o => Object.values(o).sort((a, b) => b.n - a.n)[0];
  const nem = top(s.killedBy), vic = top(s.killed);
  const prof = profiles.find(p => p.id === id);
  const h2h = Object.entries(s.h2h).map(([pid, h]) => ({ p: profiles.find(x => x.id === pid), ...h })).filter(x => x.p).sort((a, b) => b.games - a.games);
  app.innerHTML = `<div class="page">
    ${topbar(esc(s.name), 'stats', `<button class="btn sm ghost" id="editMe">Editar</button>`)}
    <div class="winner" style="${cv(s.color)}"><div class="avatar">${esc(initials(s.name))}</div>
      <h2>${pct(s.wins, s.played)}% de victorias</h2><p>${pl(s.wins, 'victoria', 'victorias')} en ${pl(s.played, 'partida', 'partidas')} · ${PERIODS[statsPeriod][0].toLowerCase()}</p></div>
    <div class="kpis k3">
      <div class="kpi"><b>${s.avgPlace != null ? s.avgPlace.toFixed(1) + 'º' : '—'}</b><span>Posición media</span></div>
      <div class="kpi"><b>${s.streak}</b><span>Racha actual</span></div>
      <div class="kpi"><b>${s.best}</b><span>Mejor racha</span></div>
      <div class="kpi"><b>${s.kills}</b><span>Eliminaciones</span></div>
      <div class="kpi"><b>${s.deaths}</b><span>Muertes</span></div>
      <div class="kpi"><b>${s.firstOut}</b><span>Primero en caer</span></div>
      <div class="kpi"><b>${s.turnCnt ? fmtClock((s.turnSum / s.turnCnt) * 1000) : '—'}</b><span>Turno medio</span></div>
      <div class="kpi"><b>${s.longestTurn ? fmtClock(s.longestTurn * 1000) : '—'}</b><span>Turno más largo</span></div>
      <div class="kpi"><b>${s.played ? fmtDur(s.durSum / s.played) : '—'}</b><span>Partida media</span></div>
      <div class="kpi"><b>${s.cmdDealt}</b><span>Daño cmd. infligido</span></div>
      <div class="kpi"><b>${s.gained}</b><span>Vida ganada</span></div>
      <div class="kpi"><b>${s.lost}</b><span>Vida perdida</span></div>
    </div>
    <div class="awards" style="margin-bottom:4px">
      <div class="award"><b>Némesis</b><span>${nem ? esc(nem.name) : '—'}</span><small class="mut">${nem ? `te ha eliminado ${nem.n} ${nem.n === 1 ? 'vez' : 'veces'}` : 'nadie te ha eliminado aún'}</small></div>
      <div class="award"><b>Víctima favorita</b><span>${vic ? esc(vic.name) : '—'}</span><small class="mut">${vic ? `eliminado ${vic.n} ${vic.n === 1 ? 'vez' : 'veces'}` : 'sin eliminaciones'}</small></div>
    </div>
    <div class="sec-title">Por tamaño de mesa</div>
    <div class="card">${Object.keys(s.pods).length ? Object.entries(s.pods).sort((a, b) => a[0] - b[0]).map(([n, d]) => `<div class="hbar"><span>${n} jugadores</span><div class="bar" style="${cv(s.color)}"><i style="width:${pct(d.wins, d.played)}%"></i></div><span class="num" style="text-align:right">${pct(d.wins, d.played)}% <small>(${d.wins}/${d.played})</small></span></div>`).join('') : '<p class="mut">—</p>'}</div>
    <div class="sec-title">Cara a cara</div>
    <div class="card scrollx" style="padding:8px 10px">${h2h.length ? `<table class="tbl"><thead><tr><th>Rival</th><th>Juntos</th><th>Ganas tú</th><th>Gana el rival</th></tr></thead><tbody>
      ${h2h.map(h => `<tr><td><span class="dot" style="display:inline-block;background:${fill(h.p.color)};width:10px;height:10px;margin-right:6px;vertical-align:middle"></span>${esc(h.p.name)}</td><td>${h.games}</td><td>${h.mine}</td><td>${h.theirs}</td></tr>`).join('')}</tbody></table>` : '<p class="mut">Sin rivales registrados.</p>'}</div>
    <div class="sec-title">Últimas partidas</div>
    <div class="glist">${s.last.slice(0, 15).map(g => `<button class="gi" data-gid="${g.id}"><div class="place-badge ${g.won ? 'p1' : ''}">${g.place || '—'}º</div><div class="grow"><div class="t">${g.won ? 'Victoria' : g.place ? g.place + 'º de ' + g.n : '—'}</div><small class="mut">${fmtDateTime(g.date)} · ${g.n} jugadores</small></div><span class="chev">›</span></button>`).join('') || '<div class="empty">—</div>'}</div>
  </div>`;
  app.querySelector('.glist').onclick = e => { const g = e.target.closest('[data-gid]'); if (g) go('gamedetail', { id: g.dataset.gid }); };
  $('#editMe').onclick = () => prof && editProfile(id, p => (p ? scrPlayer(id) : go('stats')));
}

/* ====================================================================
   AJUSTES
   ==================================================================== */
function scrSettings() {
  const sw = (k, t, d) => `<div class="switch"><div class="lbl"><b>${t}</b><small>${d}</small></div><label class="tog"><input type="checkbox" data-k="${k}" ${settings[k] ? 'checked' : ''}><span></span></label></div>`;
  app.innerHTML = `<div class="page">
    ${topbar('Ajustes')}
    <div class="sec-title">Partida</div>
    <div class="card" style="padding:4px 14px">
      <div class="switch"><div class="lbl"><b>Vida inicial por defecto</b><small>Commander estándar: 40</small></div>
        <select class="inp" id="defLife" style="width:auto">${[20, 25, 30, 40, 50, 60].map(v => `<option ${settings.startLife === v ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      ${sw('autoFullscreen', 'Pantalla completa al jugar', 'Oculta la barra de estado y los botones de navegación')}
      ${sw('wakeLock', 'Mantener pantalla encendida', 'Evita que el móvil se bloquee durante la partida')}
      ${sw('haptics', 'Vibración', 'Al tocar y en el aviso de turno. En iPhone solo al tocar (iOS 17.4 o superior)')}
      ${sw('sound', 'Sonido de aviso de turno', 'Pitido 10 s antes del límite y sirena antiaérea cada 15 s al pasarse. En iPhone no suena en modo silencio')}
      ${sw('alarmFx', 'Alarma dramática', 'Cada minuto de más: luces rojas, temblor de pantalla y, al tercer minuto, el fin del mundo')}
      <div class="switch"><div class="lbl"><b>Probar el aviso</b><small>Escucha la sirena (pulsa otra vez para pararla)</small></div><button class="btn sm" id="testSound">Probar</button></div>
      ${sw('askKiller', 'Preguntar quién te eliminó', 'Necesario para las estadísticas de némesis y verdugo')}
      <div class="switch"><div class="lbl"><b>Modo ligero</b><small>Menos efectos y animaciones, para móviles y tablets antiguos${OLD_DEVICE ? ' (activado solo en este dispositivo)' : ''}</small></div>
        <label class="tog"><input type="checkbox" id="optLite" ${isLite() ? 'checked' : ''}><span></span></label></div>
    </div>
    <div class="sec-title">Datos</div>
    <div class="card stack">
      <p class="mut" style="margin:0;font-size:.85rem">Todo se guarda en este dispositivo (${profiles.length} jugadores, ${games.length} partidas). Haz copias de seguridad o pásalas a otro móvil.</p>
      <button class="btn block" id="exp">⬇️ Exportar copia de seguridad</button>
      <button class="btn block" id="imp">⬆️ Importar copia de seguridad</button>
      <input type="file" id="impFile" accept=".json,application/json" hidden>
      <button class="btn danger block" id="wipeStats">Borrar todas las partidas</button>
      <button class="btn danger block" id="wipeAll">Borrar todos los datos</button>
    </div>
    <div class="sec-title">Cómo se usa</div>
    <div class="card" style="font-size:.88rem;line-height:1.5">
      • <b>Toca</b> la mitad izquierda/derecha de tu panel para restar/sumar 1. <b>Mantén pulsado</b> para ±10.<br>
      • La <b>espada</b> abre el daño de comandante recibido (resta vida automáticamente; mantener = ±5).<br>
      • La <b>gema verde</b> abre veneno, impuesto de comandante, energía, experiencia, radiación, monarca, iniciativa y rendición.<br>
      • El botón central de <b>tres barras</b> abre el menú: deshacer, historial, cronómetro, dados, terminar…<br>
      • Al llegar a 0 vidas, 10 venenos o 21 de daño de un comandante se te pregunta si estás muerto.<br>
      • Si el panel muerto se tocó por error, tócalo para revivir (o usa Deshacer).
    </div>
    <p class="foot mut">Commandeath v${APP_VERSION} · funciona sin conexión</p>
    <p class="foot mut" style="font-size:.75rem">Sirena: «Pneumatic Air Raid Siren» de Glosome, <a href="https://commons.wikimedia.org/wiki/File:Pneumatic_Air_Raid_Siren.wav" target="_blank" rel="noopener" style="color:inherit">Wikimedia Commons</a>, licencia <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.es" target="_blank" rel="noopener" style="color:inherit">CC BY-SA 4.0</a> (recortada y normalizada).</p>
  </div>`;
  $('#defLife').onchange = e => { settings.startLife = +e.target.value; if (settings.lastSetup) settings.lastSetup.life = settings.startLife; saveSettings(); toast('Guardado'); };
  $('#testSound').onclick = () => { if (!settings.sound) { toast('Activa antes el sonido de aviso'); return; } if (siren) { stopSiren(); return; } playSiren(); buzz([400, 150, 400, 150, 800]); };
  $$('[data-k]').forEach(inp => { inp.onchange = () => { settings[inp.dataset.k] = inp.checked; saveSettings(); }; });
  $('#optLite').onchange = e => { settings.lite = e.target.checked; saveSettings(); applyLite(); };
  $('#exp').onclick = () => {
    const data = { app: 'commandeath', version: APP_VERSION, exported: new Date().toISOString(), profiles, games, settings };
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `commandeath-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  $('#imp').onclick = () => $('#impFile').click();
  $('#impFile').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (d.app !== 'commandeath' || !Array.isArray(d.profiles) || !Array.isArray(d.games)) throw new Error('formato');
      modal({
        title: 'Importar copia', html: `<p>El archivo contiene <b>${d.profiles.length}</b> jugadores y <b>${d.games.length}</b> partidas.</p><p>¿Combinar con los datos actuales o reemplazarlos?</p>`,
        buttons: [{ label: 'Cancelar', cls: 'ghost' },
          { label: 'Reemplazar', cls: 'danger', onClick: () => { profiles = d.profiles; games = d.games; saveProfiles(); saveGames(); toast('Datos importados'); scrSettings(); } },
          { label: 'Combinar', cls: 'primary', onClick: () => {
            d.profiles.forEach(p => { if (!profiles.find(x => x.id === p.id)) profiles.push(p); });
            d.games.forEach(g => { if (!games.find(x => x.id === g.id)) games.push(g); });
            saveProfiles(); saveGames(); toast('Datos combinados'); scrSettings();
          } }],
      });
    } catch (er) { toast('Archivo no válido'); }
    e.target.value = '';
  };
  $('#wipeStats').onclick = () => confirmBox('Borrar partidas', 'Se eliminarán todas las partidas y estadísticas. Los jugadores se conservan.', 'Borrar', () => { games = []; saveGames(); scrSettings(); toast('Partidas borradas'); });
  $('#wipeAll').onclick = () => confirmBox('Borrar todo', 'Se eliminarán jugadores, partidas, ajustes y la partida en curso.', 'Borrar todo', () => {
    Object.values(KEYS).forEach(k => localStorage.removeItem(k));
    profiles = []; games = []; game = null; settings = Object.assign({}, DEFAULT_SETTINGS); setup = null;
    go('home'); toast('Datos borrados');
  });
}

/* ====================================================================
   ARRANQUE
   ==================================================================== */
bindGameInput();
applyLite();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { if (game) { commitPending(); persist(); } }
  else if (game && !$('#game').hidden) keepAwake(true);
});
addEventListener('pagehide', () => { if (game) { commitPending(); persist(); } });
// botón «atrás» de Android
history.pushState({ vc: 1 }, '');
addEventListener('popstate', () => {
  history.pushState({ vc: 1 }, '');
  if ($('.modal-wrap')) { const all = $$('.modal-wrap'); all[all.length - 1].remove(); return; }
  if (game && !$('#game').hidden) { openGameMenu(); return; }
  if (current.name !== 'home') {
    const p = PARENT[current.name] || 'home';
    if (current.name === 'gamedetail' && current.arg && !current.arg.fresh) go('stats', 'games'); else go(p);
  }
});
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
}
go('home');
