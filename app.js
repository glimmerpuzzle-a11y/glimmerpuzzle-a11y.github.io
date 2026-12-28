'use strict';
/* Glimmer: UI layer. Engine lives in puzzle.js (window.Glimmer). */
const G = window.Glimmer;
const Badges = window.GlimmerBadges;
const Hints = window.GlimmerHints;
const Social = window.GlimmerSocial;
const $main = document.getElementById('view');
const $title = document.getElementById('title');
const $back = document.getElementById('backBtn');
const $help = document.getElementById('helpBtn');
const $toast = document.getElementById('toast');
let $view = $main; // the node the current screen renders into (set by the navigator)

// ---------------- persistence (per device, always guarded) ----------------
const KEY = 'glimmer-v1';
const fresh = () => ({ settings: { sound: true, haptics: true, autoDots: true, theme: 'washi', colorblind: false }, daily: {}, best: {}, archive: {}, solved: 0, tutorialDone: false, badges: {}, hintBank: 0 });
function load() {
  const base = fresh();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (!raw || typeof raw !== 'object') return base;
    const out = Object.assign(base, raw);
    // Reject wrong shapes instead of crashing on them.
    for (const k of ['settings', 'daily', 'best', 'archive', 'badges']) if (!out[k] || typeof out[k] !== 'object' || Array.isArray(out[k])) out[k] = fresh()[k];
    out.settings = Object.assign(fresh().settings, out.settings);
    if (typeof out.solved !== 'number') out.solved = 0;
    if (typeof out.hintBank !== 'number' || !(out.hintBank >= 0) || !isFinite(out.hintBank)) out.hintBank = 0;
    return out;
  } catch { return base; }
}
let store = load();
if (!['washi', 'night', 'sakura'].includes(store.settings.theme)) store.settings.theme = 'washi';
function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* storage blocked: play on */ } }

// ---------------- small helpers ----------------
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const btn = (label, onClick, cls = '') => { const b = el(`<button class="btn ${cls}">${label}</button>`); b.addEventListener('click', onClick); return b; };
const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function toast(msg, ms = 1800) { $toast.textContent = msg; $toast.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { $toast.hidden = true; }, ms); }
// ---------------- language ----------------
const { t } = window.I18N;
const levelName = (d) => t('levels')[d];
// Texts that live in index.html (header buttons, page title): set again on every language switch.
function applyStaticTexts() {
  document.documentElement.lang = window.I18N.getLang();
  document.title = t('htmlTitle');
  const md = document.querySelector('meta[name="description"]'); if (md) md.setAttribute('content', t('metaDesc'));
  $back.setAttribute('aria-label', t('back'));
  $help.setAttribute('aria-label', t('howToPlay'));
}
// Calendar date of a daily puzzle number (the inverse of G.dailyNumber, in local time).
function dailyDate(num) {
  const d = new Date(); d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - (G.dailyNumber() - num));
  return d;
}

// ---------------- ads (abstraction) ----------------
// The web build has no ads: every call succeeds at once. The Android wrapper replaces
// window.GlimmerAds with a real AdMob bridge (rewarded = extra hints, interstitial =
// only at natural breaks between puzzles). Gameplay never depends on it.
// Requests are lazy: app.js calls Ads.warm(kind) only when an ad could really be shown soon
// (the next hint costs an ad, a past daily is one tap away, the coming break has an interstitial).
const Ads = Object.assign({ available: false, rewarded: async () => true, interstitial: async () => {}, warm: () => {}, isReady: () => false, setMuted: () => {} }, window.GlimmerAds || {});
// Every ad goes through here, so the rating request can keep its distance from ads.
let lastAdAt = 0;
async function showAd(kind) { lastAdAt = Date.now(); try { return await Ads[kind](); } finally { lastAdAt = Date.now(); } }
const warmAd = (kind) => { if (Ads.available) try { Ads.warm(kind); } catch { /* ignore */ } };
const syncAdMute = () => { if (Ads.available) try { Ads.setMuted(!store.settings.sound); } catch { /* ignore */ } };
// Small "this plays an ad" mark (a play button in a screen) for every button that starts a video.
const AD_ICON = '<svg class="adi" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="2" y="5" width="20" height="14" rx="3.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 9.2v5.6l4.8-2.8z" fill="currentColor"/></svg>';
// The interstitial schedule (unchanged): after every 3rd practice solve, after every 4th Journey / Lone level.
function breakHasAd(meta) {
  if (meta.mode === 'practice') return ((store.practiceSolves || 0) + 1) % 3 === 0;
  if (meta.mode === 'journey') return meta.level % 4 === 0 && meta.level < JOURNEY_LEN;
  if (meta.mode === 'lone') return meta.level % 4 === 0 && meta.level < G.LONE_LEN;
  return false;
}

// ---------------- sound + haptics (WebAudio, no files) ----------------
let actx = null;
function tone(freq, when = 0, dur = 0.35, vol = 0.08, type = 'sine') {
  if (!store.settings.sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const t = actx.currentTime + when;
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(actx.destination); o.start(t); o.stop(t + dur + 0.05);
  } catch { /* audio unavailable */ }
}
const PENTA = [392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5]; // G major pentatonic
const buzz = (ms) => { if (store.settings.haptics && navigator.vibrate) try { navigator.vibrate(ms); } catch { /* ignore */ } };
// Washi sound set, synthesized (no files, so nothing to license):
// wood block tap, paper rustle, kalimba pluck.
function ctx() { if (!store.settings.sound) return null; try { return (actx = actx || new (window.AudioContext || window.webkitAudioContext)()); } catch { return null; } }
function woodTap(pitch = 1) {
  const a = ctx(); if (!a) return;
  try {
    const t = a.currentTime;
    [[620 * pitch, 0.10, 0.06], [1340 * pitch, 0.04, 0.035]].forEach(([f, vol, dur]) => {
      const o = a.createOscillator(), g = a.createGain(), bp = a.createBiquadFilter();
      o.type = 'sine'; o.frequency.setValueAtTime(f * 1.15, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.02);
      bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 6;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(bp).connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
    });
  } catch { /* audio unavailable */ }
}
let noiseBuf = null;
function paperRustle(vol = 0.05) {
  const a = ctx(); if (!a) return;
  try {
    if (!noiseBuf) { noiseBuf = a.createBuffer(1, a.sampleRate * 0.25, a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.3 ? 1 : 0.35); }
    const t = a.currentTime, src = a.createBufferSource(), hp = a.createBiquadFilter(), g = a.createGain();
    src.buffer = noiseBuf; hp.type = 'highpass'; hp.frequency.value = 2400;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    src.connect(hp).connect(g).connect(a.destination); src.start(t); src.stop(t + 0.14);
  } catch { /* audio unavailable */ }
}
function kalimba(freq, when = 0, vol = 0.08) {
  const a = ctx(); if (!a) return;
  try {
    const t = a.currentTime + when;
    [[1, vol, 1.1], [2.76, vol * 0.25, 0.25], [5.4, vol * 0.08, 0.12]].forEach(([m, v, dur]) => {
      const o = a.createOscillator(), g = a.createGain();
      o.type = 'sine'; o.frequency.value = freq * m;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.05);
    });
  } catch { /* audio unavailable */ }
}
function winSound() {
  if (isNight()) { [0, 2, 4, 5, 7].forEach((k, i) => tone(PENTA[k], i * 0.09, 0.6, 0.07, 'triangle')); return; }
  [0, 2, 4, 5, 7, 4].forEach((k, i) => kalimba(PENTA[k], i * 0.13, 0.08));
}

// ---------------- art (inline SVG) ----------------
// The lantern gradient lives once in index.html (#lg): a gradient defined inside a hidden
// screen would stop rendering for every lantern that points at it.
const LANTERN_WASHI = `<svg class="lantern" viewBox="0 0 64 64" aria-hidden="true">
  <path d="M32 1 v5" stroke="#2f4858" stroke-width="1.6" stroke-linecap="round"/>
  <rect x="23" y="6" width="18" height="5" rx="1.5" fill="#2b2a26"/>
  <path d="M23 11 C10 15 10 47 23 51 H41 C54 47 54 15 41 11Z" fill="url(#lg)"/>
  <g stroke="#7f2f20" stroke-width="1.1" fill="none" opacity=".45">
    <path d="M14.5 19 H49.5 M12.2 25 H51.8 M11.6 31 H52.4 M12.2 37 H51.8 M14.5 43 H49.5"/>
  </g>
  <path d="M32 11 C26 20 26 42 32 51" stroke="#fff3d6" stroke-width="1.2" fill="none" opacity=".35"/>
  <rect x="23" y="51" width="18" height="5" rx="1.5" fill="#2b2a26"/>
  <path d="M32 56 v6" stroke="#c8553d" stroke-width="2" stroke-linecap="round"/>
</svg>`;

const LANTERN_NIGHT = `<svg class="lantern" viewBox="0 0 64 64" aria-hidden="true">
  <rect x="26" y="6" width="12" height="5" rx="2" fill="#7a4a1c"/>
  <path d="M32 11 C14 15 12 46 32 52 C52 46 50 15 32 11Z" fill="url(#lg)"/>
  <path d="M32 11 C24 18 24 45 32 52 M32 11 C40 18 40 45 32 52" stroke="#c76b17" stroke-width="1.6" fill="none" opacity=".55"/>
  <rect x="26" y="51" width="12" height="5" rx="2" fill="#7a4a1c"/>
  <path d="M32 56 v5" stroke="#c76b17" stroke-width="2" stroke-linecap="round"/>
</svg>`;
// Theme: 'washi' (paper lanterns, default) or 'night' (the original night lake).
// LANTERN is read at render time, so reassigning it re-skins every screen drawn afterwards.
let LANTERN = LANTERN_WASHI;
const THEME_STOPS = { washi: ['#ffe9b0', '#f2a541', '#c8553d', '#8f2f1f'], night: ['#fff4c2', '#ffc94d', '#ffc94d', '#e07a1f'], sakura: ['#ffe3ef', '#f7a8c6', '#e26d9c', '#b24a78'] };
function applyTheme() {
  const theme = store.settings.theme || 'washi';
  const night = theme === 'night';
  const sakura = theme === 'sakura';
  LANTERN = night ? LANTERN_NIGHT : LANTERN_WASHI;
  const css = document.getElementById('themeCss');
  const href = night ? 'style-night.css' : 'style.css';
  if (css && css.getAttribute('href') !== href) css.setAttribute('href', href);
  document.body.classList.toggle('theme-sakura', sakura);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = night ? '#0f0d24' : sakura ? '#fbe9f0' : '#f4ecdc';
  THEME_STOPS[night ? 'night' : sakura ? 'sakura' : 'washi'].forEach((c, i) => { const s = document.getElementById('lg' + i); if (s) s.setAttribute('stop-color', c); });
}
// Accessibility: a colour-blind player gets a shape cue on errors, not colour alone.
function applyA11y() { document.body.classList.toggle('cblind', !!(store.settings && store.settings.colorblind)); }
const isNight = () => store.settings.theme === 'night';
const FLAME = '<svg class="flame" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-3 2-4 2-7 2 1 3 3 3 5 1-2 1-5 0-9z" fill="#ff9f2e"/><path d="M12 12c.6 2 2.5 2.8 2.5 5a2.5 2.5 0 0 1-5 0c0-1.6 1.2-2.4 2.5-5z" fill="#ffd36b"/></svg>';

// ---------------- navigation ----------------
// Every screen owns a DOM node. List screens re-render when shown again; a game board
// is rendered once and kept alive (with its timer) while other screens sit on top.
// The browser history mirrors the stack, so Android's Back button walks back too.
let stack = [];
let current = null; // entry being rendered (screens attach cleanup/persist to it)
function makeEntry(render, title, opts = {}) {
  const node = el('<div class="screen"></div>');
  $main.append(node);
  return { render, title, node, keep: !!opts.keep, rendered: false, cleanup: null, persist: null };
}
function go(render, title, opts = {}) {
  if (opts.replace && stack.length > 1) { dispose(stack.pop()); history.replaceState({ d: stack.length }, ''); }
  else history.pushState({ d: stack.length }, '');
  stack.push(makeEntry(render, title, opts));
  show();
}
function dispose(entry) { if (entry.cleanup) entry.cleanup(); entry.node.remove(); }
function popTo(depth) { while (stack.length - 1 > depth) dispose(stack.pop()); show(); }
function back() { if (stack.length > 1) history.back(); }
function home() { if (stack.length > 1) history.go(-(stack.length - 1)); }
window.addEventListener('popstate', (e) => {
  const d = e.state && typeof e.state.d === 'number' ? e.state.d : 0;
  if (d < stack.length - 1) popTo(d);
  if (afterHome && stack.length === 1) { const f = afterHome; afterHome = null; f(); }
});
// Leave everything (e.g. rules + guided puzzle) and open a new screen right above home, so one
// Back from it lands on home. Runs after the history walk back has finished (popstate).
let afterHome = null;
function fromHome(f) { if (stack.length <= 1) { f(); return; } afterHome = f; home(); }
function show() {
  const cur = stack[stack.length - 1];
  stack.forEach((e) => { e.node.hidden = e !== cur; });
  // Titles are functions so they follow a language switch.
  $title.textContent = typeof cur.title === 'function' ? cur.title() : cur.title; $back.hidden = stack.length <= 1;
  if (!cur.keep || !cur.rendered) {
    cur.node.innerHTML = ''; $view = cur.node; current = cur;
    cur.render(); cur.rendered = true;
  }
  $view = cur.node; current = cur;
  window.scrollTo(0, 0);
}
$back.addEventListener('click', back);
$help.addEventListener('click', () => { if (stack[stack.length - 1].render !== rulesScreen) go(rulesScreen, () => t('howToPlay')); });

// ---------------- screens ----------------
let rulesOffered = false;
function homeScreen() {
  const num = G.dailyNumber();
  const done = store.daily[num];
  const streak = currentStreak();
  $view.append(el(`<div class="hero">
    <div class="hero-lantern">${LANTERN}</div>
    <div class="muted">${t('tagline')}</div>
  </div>`));
  $view.append(el(`<div class="card daily">
    <div class="daily-head"><div><div class="eyebrow">${t('dailyPuzzle')}</div><h2>Glimmer #${num}</h2></div>
    <div class="streak" title="${t('dailyStreak')}">${FLAME}${streak}</div></div>
    <div class="muted">${done ? t('dailyDone', { time: fmt(done.time), hints: done.hints }) : t('dailyIntro')}</div>
  </div>`));
  $view.append(btn(done ? t('shareToday') : t('playToday'), () => (done ? share(done) : startDaily()), 'primary'));
  const jl = Math.min((store.journey || 0) + 1, JOURNEY_LEN);
  $view.append(btn(`<b>${t('journey')}</b><div class="muted">${store.journey >= JOURNEY_LEN ? t('journeyAll') : t('journeyProgress', { k: jl, total: JOURNEY_LEN })}</div>`, () => go(journeyScreen, () => t('journey'))));
  const lone = store.lone || 0;
  $view.append(btn(`<b>${t('lonePack')}${lone ? '' : ` <span class="tag">${t('newTag')}</span>`}</b><div class="muted">${lone >= G.LONE_LEN ? t('loneAll') : lone ? t('journeyProgress', { k: lone + 1, total: G.LONE_LEN }) : t('loneTeaser')}</div>`, () => go(loneScreen, () => t('lonePack'))));
  const row0 = el('<div class="row"></div>');
  row0.append(btn(t('practice'), () => go(practiceScreen, () => t('practice'))));
  row0.append(btn(t('pastDailies'), () => go(archiveScreen, () => t('pastDailies'))));
  $view.append(row0);
  const row = el('<div class="row"></div>');
  row.append(btn(t('stats'), () => go(statsScreen, () => t('stats'))));
  const earned = Object.keys(store.badges).length;
  const unseen = earned > (store.badgesSeen || 0);
  row.append(btn(`${t('badges')}${unseen ? ` <span class="tag">${t('newTag')}</span>` : ''}<div class="muted">${t('badgesCount', { k: earned, total: Badges.LIST.length })}</div>`, () => go(badgesScreen, () => t('badges'))));
  $view.append(row);
  $view.append(btn(t('settings'), () => go(settingsScreen, () => t('settings'))));
  // Web only: a text link to the Android app.
  if (!inApp()) $view.append(el(`<p class="center get-app"><a class="link" href="${Social.PLAY_URL}" target="_blank" rel="noopener">${t('getOnPlay')}</a></p>`));
  // First launch: offer the rules once per session, only if the player is still on home.
  if (!store.tutorialDone && !rulesOffered) {
    rulesOffered = true;
    setTimeout(() => { if (stack.length === 1) go(rulesScreen, () => t('howToPlay')); }, 350);
  }
}

// ---------------- Journey: 100 fixed levels with a gentle difficulty ramp ----------------
const JOURNEY_LEN = 100;
function journeyScreen() {
  const done = store.journey || 0;
  $view.append(el(`<div class="card"><div class="eyebrow">${t('journey')}</div><h2>${t('journeyLit', { done, total: JOURNEY_LEN })}</h2>
    <div class="muted">${t('journeyIntro')}</div></div>`));
  const grid = el('<div class="journey"></div>');
  for (let k = 1; k <= JOURNEY_LEN; k++) {
    const state = k <= done ? 'lit' : k === done + 1 ? 'next' : 'locked';
    const tile = el(`<button class="jl ${state}" aria-label="${t(state === 'lit' ? 'levelSolved' : state === 'locked' ? 'levelLocked' : 'level', { k })}">${state === 'lit' ? LANTERN : `<span>${k}</span>`}</button>`);
    if (state !== 'locked') tile.onclick = () => startJourney(k);
    else tile.disabled = true;
    grid.append(tile);
  }
  $view.append(grid);
  setTimeout(() => { const nx = grid.querySelector('.next'); if (nx && grid.isConnected) nx.scrollIntoView({ block: 'center' }); }, 50);
}
function startJourney(k, replace = false) {
  const L = G.journeyLevel(k);
  playScreenWhenReady(() => G.generate(L.n, L.seed, L.d), { mode: 'journey', level: k }, () => t('level', { k }), replace);
}

// ---------------- Lone Lanterns: 40 levels with a fourth rule (lanterns never touch) ----------------
function loneScreen() {
  const done = store.lone || 0;
  $view.append(el(`<div class="card"><div class="eyebrow">${t('lonePack')}</div><h2>${t('journeyLit', { done, total: G.LONE_LEN })}</h2>
    <div class="lone-rule">${loneDiagram()}<div>${t('loneRule')}</div></div>
    <div class="muted">${t('loneIntro')}</div></div>`));
  const grid = el('<div class="journey"></div>');
  for (let k = 1; k <= G.LONE_LEN; k++) {
    const state = k <= done ? 'lit' : k === done + 1 ? 'next' : 'locked';
    const tile = el(`<button class="jl ${state}" aria-label="${t(state === 'lit' ? 'levelSolved' : state === 'locked' ? 'levelLocked' : 'level', { k })}">${state === 'lit' ? LANTERN : `<span>${k}</span>`}</button>`);
    if (state !== 'locked') tile.onclick = () => startLone(k);
    else tile.disabled = true;
    grid.append(tile);
  }
  $view.append(grid);
  setTimeout(() => { const nx = grid.querySelector('.next'); if (nx && grid.isConnected && done > 9) nx.scrollIntoView({ block: 'center' }); }, 50);
}
// A tiny 3x3 picture of rule 4: one lantern, its 8 neighbours dark.
function loneDiagram() {
  let cells = '';
  for (let i = 0; i < 9; i++) cells += i === 4 ? `<i class="on">${LANTERN}</i>` : '<i><b class="dot"></b></i>';
  return `<div class="mini" aria-hidden="true">${cells}</div>`;
}
function startLone(k, replace = false) {
  const L = G.loneLevel(k);
  playScreenWhenReady(() => G.generate(L.n, L.seed, L.d, L.variant), { mode: 'lone', level: k }, () => t('lonePack'), replace); // the level number is in the HUD (a longer title wraps)
}

// ---------------- Past dailies (last 30 days) ----------------
function archiveScreen() {
  const today = G.dailyNumber();
  if (today <= 1) { $view.append(el(`<div class="card muted">${t('archiveEmpty')}</div>`)); return; }
  $view.append(el(`<div class="card muted">${t('archiveIntro')}${Ads.available ? ` ${t('archiveAdNote')}` : ''}</div>`));
  let locked = 0;
  for (let num = today - 1; num >= Math.max(1, today - 30); num--) {
    const res = store.daily[num] || store.archive[num];
    if (!res) locked++;
    const play = Ads.available && !res ? `<span class="adplay">${AD_ICON}${t('play')}</span>` : t('play');
    $view.append(btn(`<span class="kv"><span class="arch"><span>Glimmer #${num}</span><span class="muted small">${t('date', { d: dailyDate(num) })}</span></span><b>${res ? fmt(res.time) : play}</b></span>`, async () => {
      if (!res && Ads.available && !(await showAd('rewarded'))) { toast(t('noVideo')); return; }
      playScreenWhenReady(() => G.daily(num), { mode: 'archive', num }, () => t('dailyNum', { num }));
    }));
  }
  if (locked) warmAd('rewarded'); // an unplayed past daily is one tap away
}

function practiceScreen() {
  const s = store.practice || (store.practice = { n: 6, d: 0 });
  if (s.v !== 'lone') s.v = 'classic';
  const card = el('<div class="card"></div>');
  card.append(el(`<div class="eyebrow">${t('rules')}</div>`));
  const rules = el('<div class="seg"></div>');
  [['classic', t('rulesClassic')], ['lone', t('lonePack')]].forEach(([v, name]) => { const b = el(`<button class="${s.v === v ? 'on' : ''}" aria-pressed="${s.v === v}">${name}</button>`); b.onclick = () => { s.v = v; save(); show(); }; rules.append(b); });
  card.append(rules);
  card.append(el(`<div class="eyebrow">${t('size')}</div>`));
  const sizes = el('<div class="seg"></div>');
  [5, 6, 7, 8].forEach((n) => { const b = el(`<button class="${s.n === n ? 'on' : ''}" aria-pressed="${s.n === n}">${n}×${n}</button>`); b.onclick = () => { s.n = n; save(); show(); }; sizes.append(b); });
  card.append(sizes);
  card.append(el(`<div class="eyebrow">${t('difficulty')}</div>`));
  const lv = el('<div class="seg"></div>');
  t('levels').forEach((name, d) => { const b = el(`<button class="${s.d === d ? 'on' : ''}" aria-pressed="${s.d === d}">${name}</button>`); b.onclick = () => { s.d = d; save(); show(); }; lv.append(b); });
  card.append(lv);
  const best = store.best[bestKey(s.n, s.d, s.v)];
  card.append(el(`<div class="muted">${best ? t('bestTime', { time: fmt(best) }) : t('noBest')} ${t('levelInfo')[s.d]}${s.v === 'lone' ? ` ${t('loneRuleShort')}` : ''}</div>`));
  $view.append(card);
  $view.append(btn(t('newPuzzle'), () => startPractice(false), 'primary'));
}
function startPractice(replace) {
  const s = store.practice;
  const seed = (Math.random() * 2 ** 31) >>> 0;
  const v = s.v === 'lone' ? 'lone' : 'classic';
  playScreenWhenReady(() => G.generate(s.n, seed, s.d, v), { mode: 'practice' }, () => `${s.n}×${s.n} ${levelName(s.d)}`, replace);
}
// Practice best times: classic keys stay "6-1" (as released), Lone Lanterns ones get an "L" prefix.
const bestKey = (n, d, v) => `${v === 'lone' ? 'L' : ''}${n}-${d}`;

function rulesScreen() {
  $view.append(el(`<div class="card rules">
    <h2>${t('threeRules')}</h2>
    <ol>
      <li>${t('rule1')}</li>
      <li>${t('rule2')}</li>
      <li>${t('rule3')}</li>
    </ol>
    <div class="muted">${t('rulesHow')}</div>
  </div>`));
  $view.append(btn(t('tryGuided'), startTutorial, 'primary'));
  if (!store.tutorialDone) $view.append(btn(t('skipRules'), () => { store.tutorialDone = true; save(); home(); }));
}
function startTutorial() { const p = G.generate(5, 1, 0); playScreenWhenReady(() => p, { mode: 'tutorial' }, () => t('guidedPuzzle')); }

function statsScreen() {
  const days = Object.keys(store.daily).length;
  const times = Object.values(store.daily).map((x) => x.time);
  const avg = times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : 0;
  $view.append(el(`<div class="card"><div class="stats">
    <div><b>${days}</b><span class="muted">${t('stDailies')}</span></div>
    <div><b>${currentStreak()}</b><span class="muted">${t('stStreak')}</span></div>
    <div><b>${Math.max(store.maxStreak || 0, currentStreak())}</b><span class="muted">${t('stBestStreak')}</span></div>
    <div><b>${store.solved}</b><span class="muted">${t('stSolved')}</span></div>
    <div><b>${avg ? fmt(avg) : '-'}</b><span class="muted">${t('stAvg')}</span></div>
    <div><b>${Object.values(store.daily).filter((x) => !x.hints).length}</b><span class="muted">${t('stNoHint')}</span></div>
  </div></div>`));
  const bests = Object.entries(store.best).sort();
  if (bests.length) {
    const c = el(`<div class="card"><h2>${t('bestPractice')}</h2></div>`);
    for (const [k, secs] of bests) {
      const lone = k[0] === 'L'; const [n, d] = k.replace(/^L/, '').split('-');
      c.append(el(`<div class="kv"><span>${lone ? `${t('loneShort')} ` : ''}${n}×${n} ${levelName(d)}</span><b>${fmt(secs)}</b></div>`));
    }
    $view.append(c);
  }
}

// ---------------- Badges ----------------
// Progress lives in badges.js (no DOM); this screen only draws it.
const badgeCtx = () => ({ streak: currentStreak() });
function checkBadges() { return Badges.update(store, badgeCtx(), todayKey()); }
function badgeDate(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key || '');
  return m ? t('date', { d: new Date(+m[1], +m[2] - 1, +m[3], 12) }) : '';
}
function badgesScreen() {
  const list = Badges.evaluate(store, badgeCtx());
  const earned = list.filter((b) => b.earned).length;
  store.badgesSeen = Object.keys(store.badges).length; save();
  $view.append(el(`<div class="card"><div class="eyebrow">${t('badges')}</div><h2>${t('badgesCount', { k: earned, total: list.length })}</h2>
    <div class="muted">${t('badgesIntro')}</div></div>`));
  const grid = el('<div class="badges"></div>');
  for (const b of list) {
    const pct = Math.round((100 * b.have) / b.need);
    const status = b.earned ? (b.date ? t('badgeEarnedOn', { date: badgeDate(b.date) }) : '') : b.need > 1 ? `${b.have} / ${b.need}` : t('badgeLocked');
    grid.append(el(`<div class="badge ${b.earned ? 'earned' : 'locked'}">
      <div class="badge-icon" aria-hidden="true">${LANTERN}</div>
      <div class="badge-text"><b>${t(`badge.${b.id}`)}</b><span class="muted">${t(`badgeDesc.${b.id}`)}</span>
      ${!b.earned && b.need > 1 ? `<span class="bar"><i style="width:${pct}%"></i></span>` : ''}
      <span class="muted small">${status}</span></div>
    </div>`));
  }
  $view.append(grid);
}

function settingsScreen() {
  const c = el('<div class="card"></div>');
  const opt = (key, label, hint, after) => {
    const row = el(`<label class="toggle"><span><b>${label}</b><br><span class="muted">${hint}</span></span><input type="checkbox" ${store.settings[key] ? 'checked' : ''}></label>`);
    row.querySelector('input').onchange = (e) => { store.settings[key] = e.target.checked; save(); if (after) after(); };
    c.append(row);
  };
  // Language first: a player who landed in the wrong language finds it at the top.
  const lc = el(`<div class="card"><div class="eyebrow">${t('language')}</div></div>`);
  const seg = el('<div class="seg lang"></div>');
  window.I18N.LANGS.forEach((l) => {
    const on = window.I18N.getLang() === l;
    const b = el(`<button class="${on ? 'on' : ''}" aria-pressed="${on}" lang="${l}">${window.I18N.LANG_NAMES[l]}</button>`);
    b.onclick = () => { if (window.I18N.getLang() === l) return; window.I18N.setLang(l); applyStaticTexts(); show(); };
    seg.append(b);
  });
  lc.append(seg);
  $view.append(lc);
  const tc = el(`<div class="card"><div class="eyebrow">${t('theme')}</div></div>`);
  const tseg = el('<div class="seg theme"></div>');
  [['washi', t('themeWashi')], ['night', t('themeNight')], ['sakura', t('themeSakura')]].forEach(([k, label]) => {
    const on = (store.settings.theme || 'washi') === k;
    const b = el(`<button class="${on ? 'on' : ''}" aria-pressed="${on}">${label}</button>`);
    b.onclick = () => { if (on) return; store.settings.theme = k; save(); applyTheme(); show(); };
    tseg.append(b);
  });
  tc.append(tseg);
  $view.append(tc);
  opt('sound', t('sound'), t('soundHint'), syncAdMute);
  opt('haptics', t('vibration'), t('vibrationHint'));
  opt('autoDots', t('dots'), t('dotsHint'));
  opt('colorblind', t('colorblind'), t('colorblindHint'), applyA11y);
  $view.append(c);
  if (Ads.available && Ads.privacyOptionsRequired && Ads.privacyOptionsRequired()) {
    $view.append(btn(t('adPrivacy'), async () => { try { await Ads.privacyOptions(); } catch { /* form unavailable */ } }));
  }
  $view.append(btn(t('replayGuided'), startTutorial));
  const foot = el(`<p class="muted center">${t('footer')} <a href="privacy.html" class="link">${t('privacy')}</a></p>`);
  // Open the policy inside the app: leaving the page would break Back (and a standalone PWA has no address bar).
  foot.querySelector('a').addEventListener('click', (e) => { e.preventDefault(); go(privacyScreen, () => t('privacyTitle')); });
  $view.append(foot);
}

function privacyScreen() {
  const root = $view;
  const box = el(`<div class="card privacy"><div class="loading">${t('loading')}</div></div>`);
  root.append(box);
  const fail = () => { if (box.isConnected) box.innerHTML = `<p>${t('privacyOffline')}</p><p><a class="link" href="privacy.html">privacy.html</a></p>`; };
  fetch('privacy.html').then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status)))).then((html) => {
    if (!box.isConnected) return;
    const main = new DOMParser().parseFromString(html, 'text/html').querySelector('main');
    if (!main) { fail(); return; }
    main.querySelectorAll('script, .backlink').forEach((n) => n.remove()); // our own page; drop its "back to game" link
    box.innerHTML = main.innerHTML;
  }).catch(fail);
}

function currentStreak() {
  let n = G.dailyNumber(); let s = 0;
  if (!store.daily[n]) n--; // today not played yet: the streak is still alive from yesterday
  while (store.daily[n]) { s++; n--; }
  return s;
}

function startDaily() {
  const num = G.dailyNumber();
  playScreenWhenReady(() => G.daily(num), { mode: 'daily', num }, () => t('dailyNum', { num }));
}

// Generation can take a few hundred ms on big hard boards: show a short "lighting" screen,
// then swap it for the board, but only if the player is still waiting on that screen.
let starting = false;
function playScreenWhenReady(make, meta, title, replace = false) {
  if (starting) return; // ignore a double tap while a board is being built
  starting = true;
  go(() => { $view.append(el(`<div class="loading">${t('loading')}</div>`)); }, title, { replace });
  const loading = stack[stack.length - 1];
  setTimeout(() => {
    starting = false;
    if (stack[stack.length - 1] !== loading) return; // player left: drop it
    const p = make();
    if (stack[stack.length - 1] !== loading) return;
    go(() => playScreen(p, meta), title, { keep: true, replace: true });
  }, 30);
}

// ---------------- the game board ----------------
function playScreen(p, meta) {
  const root = $view; const entry = current;
  const { n, clues } = p;
  const variant = p.variant === 'lone' ? 'lone' : 'classic';
  const lone = variant === 'lone';
  const sig = clues.join(',');
  // cell marks: 0 empty, 1 lantern, 2 dark mark
  const ip = store.inProgress;
  const saved = meta.mode === 'daily' && ip && ip.num === meta.num && ip.sig === sig ? ip : null;
  const marks = saved ? saved.marks.slice() : new Array(n * n).fill(0);
  let seconds = saved ? saved.seconds : 0; let hints = saved ? saved.hints : 0;
  const undo = [];
  let solved = false; let tutorialStep = null; let version = 0; let lastHintAt = -1;
  let hintOn = false; let feedbackOn = false; // a hint is on screen / the "not solved yet" note is on screen
  const tut = meta.mode === 'tutorial';
  const stuck = Hints.createStuck(seconds); let prevErrors = -1; // gentle help offer when the player is stuck
  let offerEl = null; let watching = false;

  const hudLabel = meta.mode === 'daily' || meta.mode === 'archive' ? t('hudDaily') : tut ? t('hudGuided') : meta.mode === 'journey' || meta.mode === 'lone' ? t('hudLevel', { k: meta.level, lvl: levelName(p.difficulty) }) : `${lone ? `${t('loneShort')} · ` : ''}${levelName(p.difficulty)}`;
  const hud = el(`<div class="hud"><span>${hudLabel} · ${n}×${n}</span><span class="clock">${tut ? '' : fmt(seconds)}</span></div>`);
  const clock = hud.querySelector('.clock');
  const board = el(`<div class="board n${n}" role="grid" aria-label="${t('boardLabel')}" style="grid-template-columns:repeat(${n},1fr);grid-template-rows:repeat(${n},1fr)"></div>`);
  const msg = el('<div class="coach" hidden aria-live="polite"></div>');
  const cells = [];
  for (let i = 0; i < n * n; i++) {
    const r = Math.floor(i / n), c = i % n;
    const cell = el(`<div class="cell${clues[i] >= 0 ? ' num' : ''}" role="gridcell"></div>`);
    if (clues[i] >= 0) {
      cell.innerHTML = `<span>${clues[i]}</span>`;
      cell.setAttribute('aria-label', t('cellNumber', { r: r + 1, c: c + 1, v: clues[i] }));
    } else {
      cell.tabIndex = 0;
      bindPress(cell, () => tap(i), () => tap(i, true));
      cell.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(i); }
        const mv = { ArrowUp: -n, ArrowDown: n, ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (mv) { e.preventDefault(); const j = i + mv; if (j >= 0 && j < n * n && cells[j].tabIndex === 0) cells[j].focus(); }
      });
    }
    board.append(cell); cells.push(cell);
  }
  const tools = el('<div class="tools"></div>');
  const bUndo = btn(t('undo'), () => { if (undo.length && !solved) { const [i, v] = undo.pop(); marks[i] = v; version++; render(); persist(); } });
  const bHint = btn(t('hint'), () => hint());
  const bReset = btn(t('restart'), () => { if (!solved && confirm(t('confirmClear'))) { marks.fill(0); undo.length = 0; version++; clearHint(); render(); persist(); } });
  bHint.setAttribute('aria-pressed', 'false');
  if (tut) tools.append(bHint); else tools.append(bUndo, bHint, bReset);
  root.append(hud, board, msg, tools);
  updateHintBtn();
  if (!tut && breakHasAd(meta)) warmAd('interstitial'); // this puzzle ends at a break with an ad: load it now, not at the break

  const timer = setInterval(() => {
    if (solved || document.hidden || tut || root.hidden) return;
    seconds++; clock.textContent = fmt(seconds);
    if (seconds % 5 === 0) persist();
    checkStuck();
  }, 1000);
  entry.cleanup = () => { clearInterval(timer); persist(); };
  entry.persist = persist;

  function persist() {
    if (meta.mode !== 'daily' || solved) return;
    store.inProgress = { num: meta.num, sig, marks: marks.slice(), seconds, hints }; save();
  }

  // Tap = cycle, press-and-hold = mark dark directly.
  function bindPress(cell, onTap, onHold) {
    let tm = null, held = false;
    cell.addEventListener('pointerdown', () => { held = false; tm = setTimeout(() => { held = true; onHold(); }, 450); });
    const cancel = () => { clearTimeout(tm); tm = null; };
    cell.addEventListener('pointerup', cancel); cell.addEventListener('pointerleave', cancel); cell.addEventListener('pointercancel', cancel);
    cell.addEventListener('click', (e) => { if (held) { e.preventDefault(); return; } onTap(); });
    cell.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  function tap(i, hold = false) {
    if (solved) return;
    if (tutorialStep && !tutorialStep.cells.includes(i)) { buzz(30); flash(tutorialStep.cells); return; }
    if (!tutorialStep) cells[i].classList.remove('target');
    // The hint is done once every glowing cell has been acted on (or it had none): clear it.
    if (hintOn && !cells.some((x) => x.classList.contains('target'))) clearHint();
    // Guided puzzle: one tap marks all the dark cells of the current step at once.
    if (tutorialStep && tutorialStep.set === G.EMPTY) {
      tutorialStep.cells.slice().forEach((j) => { marks[j] = 2; });
      version++; if (isNight()) tone(196, 0, 0.12, 0.03); else paperRustle(0.04); buzz(4); render();
      tutorialStep.cells = []; tutorialAdvance();
      return;
    }
    const before = marks[i];
    marks[i] = tutorialStep ? 1 : hold ? (marks[i] === 2 ? 0 : 2) : (marks[i] + 1) % 3;
    if (marks[i] === before) return;
    undo.push([i, before]); version++;
    if (marks[i] === 1) { if (isNight()) tone(PENTA[i % n] * (1 + Math.floor(i / n) / n / 2), 0, 0.45, 0.07, 'triangle'); else { woodTap(1 + (i % n) / (n * 3)); paperRustle(0.035); } buzz(8); }
    else if (marks[i] === 2) { if (isNight()) tone(196, 0, 0.12, 0.03); else paperRustle(0.045); buzz(hold ? 15 : 4); }
    render(); persist();
    if (tutorialStep) { tutorialStep.cells = tutorialStep.cells.filter((j) => j !== i); if (!tutorialStep.cells.length) tutorialAdvance(); }
  }

  function render() {
    const lan = []; for (let i = 0; i < n * n; i++) if (marks[i] === 1) lan.push({ r: Math.floor(i / n), c: i % n });
    const res = G.check(n, clues, lan, variant);
    const rowHas = new Array(n).fill(false), colHas = new Array(n).fill(false);
    lan.forEach(({ r, c }) => { rowHas[r] = true; colHas[c] = true; });
    const warm = new Set();
    const around = (r, c, f) => { for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const rr = r + dr, cc = c + dc; if ((dr || dc) && rr >= 0 && rr < n && cc >= 0 && cc < n) f(rr * n + cc); } };
    lan.forEach(({ r, c }) => around(r, c, (j) => warm.add(j)));
    for (let i = 0; i < n * n; i++) {
      const c = cells[i], r = Math.floor(i / n), col = i % n;
      c.classList.toggle('err', res.errors.has(i));
      c.classList.toggle('warm', warm.has(i));
      if (clues[i] >= 0) {
        let k = 0, open = 0;
        around(r, col, (j) => { if (marks[j] === 1) k++; if (clues[j] < 0 && marks[j] === 0) open++; });
        // A number glows once it is met. A 0 only glows when the player has darkened its neighbours.
        c.classList.toggle('done', !res.errors.has(i) && k === clues[i] && (clues[i] > 0 || open === 0));
        continue;
      }
      c.classList.toggle('lit', marks[i] === 1);
      const auto = store.settings.autoDots && marks[i] === 0 && (rowHas[r] || colHas[col] || (lone && warm.has(i)));
      const want = marks[i] === 1 ? 'L' : solved ? '' : marks[i] === 2 ? 'D' : auto ? 'F' : '';
      if (c.dataset.v !== want) { // only touch the DOM when the cell really changes (keeps animations smooth)
        c.dataset.v = want;
        c.innerHTML = want === 'L' ? LANTERN : want === 'D' ? '<i class="dot"></i>' : want === 'F' ? '<i class="dot faint"></i>' : '';
      }
      c.setAttribute('aria-label', t('cellState', { r: r + 1, c: col + 1, state: t(marks[i] === 1 ? 'stLantern' : marks[i] === 2 ? 'stDark' : 'stEmpty') }));
    }
    if (!solved && !tut) { notSolvedYet(res, lan, rowHas, colHas); trackProgress(res); }
    if (res.solved && !solved) win();
  }

  // The board can look finished (every number glows, nothing is red) and still not be solved:
  // a lantern is missing from a row and a column that no number touches. Say what is left
  // instead of staying silent. With all n lanterns placed, point at the numbers still short.
  function notSolvedYet(res, lan, rowHas, colHas) {
    let text = '';
    if (!res.solved && !res.errors.size && lan.length >= Math.ceil(n / 2)) {
      const short = [];
      for (let i = 0; i < n * n; i++) {
        if (clues[i] < 0) continue;
        const r = Math.floor(i / n), c = i % n;
        const k = lan.filter((l) => Math.abs(l.r - r) <= 1 && Math.abs(l.c - c) <= 1).length;
        if (k < clues[i]) short.push(i);
      }
      if (!short.length && lan.length < n) {
        const rows = [...Array(n).keys()].filter((r) => !rowHas[r]).map((r) => r + 1);
        const cols = [...Array(n).keys()].filter((c) => !colHas[c]).map((c) => c + 1);
        text = t('missingLines', { k: rows.length, r: rows.join(', '), c: cols.join(', ') });
      } else if (lan.length === n && short.length) {
        short.forEach((i) => cells[i].classList.add('err'));
        text = t('numbersShort', { k: short.length });
      }
    }
    if (text) { if (hintOn) clearHint(); coach(text); feedbackOn = true; }
    else if (feedbackOn) { msg.hidden = true; feedbackOn = false; }
  }

  function flash(idxs, cls = 'pulse') {
    idxs.forEach((i) => { cells[i].classList.remove(cls); void cells[i].offsetWidth; cells[i].classList.add(cls); });
  }

  // Player state for the logic engine: only trust lanterns/dots that agree with the solution.
  function engineState() {
    const st = G.initState(n, clues);
    for (let i = 0; i < n * n; i++) {
      if (clues[i] >= 0) continue;
      const isSol = p.solution[Math.floor(i / n)] === i % n;
      if (marks[i] === 1 && isSol) st[i] = G.LANTERN;
      if (marks[i] === 2 && !isSol) st[i] = G.EMPTY;
    }
    return st;
  }
  // Next deduction worth showing: "row/column already done" steps (and in Lone Lanterns the
  // dark ring around a lantern) are obvious from the helper dots, so apply them silently and
  // move on to the first interesting one.
  function nextUseful(level) {
    const st = engineState();
    for (let k = 0; k < n * n; k++) {
      const d = G.nextDeduction(n, clues, st, level, variant);
      if (!d || (d.rule !== 'line-done' && d.rule !== 'lone-space')) return d;
      d.cells.forEach((i) => { st[i] = d.set; });
    }
    return null;
  }
  function wrongMarks() {
    const out = [];
    for (let i = 0; i < n * n; i++) {
      const isSol = p.solution[Math.floor(i / n)] === i % n;
      if ((marks[i] === 1 && !isSol) || (marks[i] === 2 && isSol)) out.push(i);
    }
    return out;
  }
  // Persistent highlight: targets glow gold, the reason (number/line) glows violet.
  function markTargets(targets, focus) {
    cells.forEach((c) => c.classList.remove('target', 'reason'));
    // A cell that is both (a "what if" step) shows as a target: gold means "act here".
    focus.forEach((i) => { if (!targets.includes(i)) cells[i].classList.add('reason'); });
    targets.forEach((i) => cells[i].classList.add('target'));
  }
  // Hint is a toggle: pressing it while a hint is on screen hides it again (free).
  function setHintOn() { if (tut) return; hintOn = true; feedbackOn = false; bHint.classList.add('on'); bHint.setAttribute('aria-pressed', 'true'); }
  function clearHint() {
    if (tut) return;
    if (hintOn) { markTargets([], []); msg.hidden = true; }
    hintOn = false; bHint.classList.remove('on'); bHint.setAttribute('aria-pressed', 'false');
  }
  let lastHint = null;
  function hintCost() { return Hints.nextHintCost({ used: hints, bank: store.hintBank, ads: Ads.available, tutorial: tut }); }
  // What a hint would show now, or null when there is nothing to point at (the player is on track).
  function nextHintAction() {
    const wrong = wrongMarks();
    if (wrong.length) return () => { flash(wrong, 'pulse-bad'); coach(t('wrongMarks', { k: wrong.length })); };
    const d = nextUseful(2);
    if (!d) return null;
    return () => {
      markTargets(d.set === G.LANTERN ? d.cells.slice(0, 1) : d.cells, d.focus);
      coach(explain(d) + t(d.set === G.LANTERN ? 'hintLight' : d.cells.length > 1 ? 'hintDark' : 'hintDarkOne'));
    };
  }
  async function hint() {
    if (solved) return;
    if (hintOn) { clearHint(); return; }
    // Pressing Hint again without changing the board just shows the same hint: no charge.
    if (lastHintAt === version && lastHint) { lastHint(); setHintOn(); return; }
    const showIt = nextHintAction();
    if (!showIt) { coach(t('onTrack')); setHintOn(); return; } // nothing to show: never charged
    const cost = hintCost();
    if (cost === 'ad') { showOffer(false); return; } // the player chooses: watch an ad or not
    if (cost === 'bank') { store.hintBank = Math.max(0, store.hintBank - 1); save(); }
    giveHint(showIt);
  }
  function giveHint(showIt) {
    closeOffer();
    if (!tut) hints++;
    lastHintAt = version; lastHint = showIt; showIt(); setHintOn(); persist(); updateHintBtn();
  }
  // Hint button: a small tag says what the next press costs (saved hints, or an ad for +2).
  function updateHintBtn() {
    if (tut) return;
    const cost = hintCost(); const bank = store.hintBank || 0; const k = Hints.AD_REWARD;
    const tag = cost === 'ad' ? `<span class="tag ad">${AD_ICON}+${k}</span>` : Ads.available && bank > 0 ? `<span class="tag">${bank}</span>` : '';
    bHint.innerHTML = `${t('hint')}${tag}`;
    bHint.setAttribute('aria-label', cost === 'ad' ? t('hintAdAria', { k }) : Ads.available && bank > 0 ? t('hintBankAria', { k: bank }) : t('hint'));
    if (cost === 'ad') warmAd('rewarded'); // the next press offers a video: have one ready
  }
  // Rewarded offer: a card under the tools, never a video by itself. "Not now" closes it for this puzzle.
  function showOffer(fromStuck) {
    if (offerEl || solved) return;
    const k = Hints.AD_REWARD;
    offerEl = el(`<div class="card offer" role="group" aria-label="${t('adWatch', { k })}">
      <div class="eyebrow">${fromStuck ? t('adOfferStuck') : t('adOfferUsed')}</div>
      <div>${t('adOfferText', { k })}</div>
    </div>`);
    const row = el('<div class="offer-row"></div>');
    row.append(btn(`<span class="adplay">${AD_ICON}${t('adWatch', { k })}</span>`, watchAd, 'primary'), btn(t('notNow'), () => { closeOffer(); stuck.dismiss(); }));
    offerEl.append(row);
    tools.after(offerEl);
    warmAd('rewarded');
  }
  function closeOffer() { if (offerEl) offerEl.remove(); offerEl = null; }
  async function watchAd() {
    if (watching) return;
    watching = true;
    let ok = false;
    try { ok = await showAd('rewarded'); } finally { watching = false; }
    if (!ok) { toast(t('noVideo')); return; }
    store.hintBank = (store.hintBank || 0) + Hints.AD_REWARD; save();
    toast(t('adReward', { k: Hints.AD_REWARD }));
    closeOffer();
    if (!board.isConnected || solved) return;
    // The player watched for help: show it at once (one of the new hints).
    const showIt = lastHintAt === version ? null : nextHintAction();
    if (showIt && !hintOn) { store.hintBank--; save(); giveHint(showIt); } else updateHintBtn();
  }
  // Stuck detection: progress = more cells marked in agreement with the solution; a mistake = a new rule error.
  function trackProgress(res) {
    let correct = 0;
    for (let i = 0; i < n * n; i++) {
      if (clues[i] >= 0) continue;
      const isSol = p.solution[Math.floor(i / n)] === i % n;
      if ((marks[i] === 1 && isSol) || (marks[i] === 2 && !isSol)) correct++;
    }
    stuck.progress(correct, seconds);
    if (prevErrors >= 0 && res.errors.size > prevErrors) stuck.mistake();
    prevErrors = res.errors.size;
  }
  function checkStuck() {
    if (tut || solved || hintOn || offerEl || watching || !stuck.isStuck(seconds)) return;
    if (!nextHintAction()) return; // nothing a hint could show
    if (hintCost() === 'ad') {
      if (!Ads.isReady('rewarded')) { warmAd('rewarded'); return; } // offer only a video that can play now
      stuck.offered(seconds); showOffer(true);
    } else {
      stuck.offered(seconds);
      bHint.classList.remove('nudge'); void bHint.offsetWidth; bHint.classList.add('nudge');
      toast(t('stuckHint'), 2600);
    }
  }
  function coach(text) { msg.hidden = false; msg.textContent = text; }
  // The engine reports which rule fired and its numbers; the wording comes from i18n.js.
  function explain(d) { const s = t(`rule.${d.rule}`, d.args || {}); return s === `rule.${d.rule}` ? d.text : s; }

  // Guided puzzle: walk through the engine's own deductions, one at a time.
  function tutorialAdvance() {
    markTargets([], []);
    const d = nextUseful(0);
    if (!d) { tutorialStep = null; return; }
    const targets = d.set === G.LANTERN ? d.cells.slice(0, 1) : d.cells.slice();
    tutorialStep = { set: d.set, cells: targets };
    markTargets(targets, d.focus);
    coach(explain(d) + t(d.set === G.LANTERN ? 'tutLight' : (targets.length > 1 ? 'tutDarkMany' : 'tutDarkOne')));
  }

  function win() {
    solved = true; clearInterval(timer); closeOffer();
    markTargets([], []); msg.hidden = true;
    board.classList.add('solved');
    cells.forEach((c, i) => { if (clues[i] < 0 && marks[i] !== 1) { c.innerHTML = ''; c.dataset.v = ''; } });
    winSound(); buzz([15, 40, 15]);
    if (!tut) { store.solved++; if (Native) Social.noteSolve(store, todayKey()); }
    let result = null;
    if (meta.mode === 'daily') {
      result = { num: meta.num, time: seconds, hints, n, date: todayKey() };
      store.daily[meta.num] = result; store.inProgress = null;
      store.maxStreak = Math.max(store.maxStreak || 0, currentStreak());
    } else if (meta.mode === 'practice') {
      const k = bestKey(n, p.difficulty, variant);
      if (!hints && (!store.best[k] || seconds < store.best[k])) store.best[k] = seconds;
    } else if (tut) { store.tutorialDone = true; }
    else if (meta.mode === 'journey') { store.journey = Math.max(store.journey || 0, meta.level); }
    else if (meta.mode === 'lone') { store.lone = Math.max(store.lone || 0, meta.level); }
    else if (meta.mode === 'archive') {
      const prev = store.archive[meta.num];
      if (!prev || seconds < prev.time) store.archive[meta.num] = { time: seconds, hints };
    }
    const newBadges = tut ? [] : checkBadges();
    save();
    if (newBadges.length) toast(newBadges.length === 1 ? t('badgeNew', { name: t(`badge.${newBadges[0]}`) }) : t('badgesNew', { k: newBadges.length }), 2600);
    // light the lanterns one after another, then show the result card (only if still on this board)
    const lit = cells.filter((c) => c.classList.contains('lit'));
    lit.forEach((c, k) => setTimeout(() => c.classList.add('bloom'), 120 * k));
    setTimeout(() => {
      if (!board.isConnected) return;
      msg.hidden = true; tools.remove();
      const card = el(`<div class="card result">
        <div class="seal" aria-hidden="true">${LANTERN}</div>
        <div class="eyebrow">${tut ? t('youGotIt') : t('solved')}</div>
        <div class="big">${tut ? t('wellDone') : fmt(seconds)}</div>
        <div class="muted">${tut ? t('tutDone') : `${hints ? t('hintsN', { k: hints }) : t('noHints')}${meta.mode === 'daily' ? ` · ${FLAME}${t('streakN', { k: currentStreak() })}` : ''}`}</div>
      </div>`);
      if (newBadges.length) {
        card.append(el(`<div class="badge-won">${newBadges.map((id) => `<span>${LANTERN}${t('badgeNew', { name: t(`badge.${id}`) })}</span>`).join('')}</div>`));
      }
      root.append(card);
      if (meta.mode === 'daily') root.append(btn(t('shareResult'), () => share(result), 'primary'));
      if (meta.mode === 'practice') root.append(btn(t('nextPuzzle'), async () => {
        store.practiceSolves = (store.practiceSolves || 0) + 1; save();
        if (Ads.available && store.practiceSolves % 3 === 0) await showAd('interstitial');
        startPractice(true);
      }, 'primary'));
      if (tut) root.append(btn(t('playToday'), () => fromHome(startDaily), 'primary'));
      if (meta.mode === 'journey' && meta.level < JOURNEY_LEN) root.append(btn(t('level', { k: meta.level + 1 }), async () => {
        if (Ads.available && meta.level % 4 === 0) await showAd('interstitial');
        startJourney(meta.level + 1, true);
      }, 'primary'));
      if (meta.mode === 'lone' && meta.level < G.LONE_LEN) root.append(btn(t('loneLevel', { k: meta.level + 1 }), async () => {
        if (Ads.available && meta.level % 4 === 0) await showAd('interstitial');
        startLone(meta.level + 1, true);
      }, 'primary'));
      root.append(btn(t('home'), home));
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      maybeAskReview(meta, () => board.isConnected && !root.hidden);
    }, 120 * lit.length + 400);
  }

  render();
  // Lone Lanterns: until the player has solved one, open every board with rule 4 in words.
  if (lone && !(store.lone > 0) && !Object.keys(store.best).some((k) => k[0] === 'L')) coach(t('loneCoach'));
  if (tut) {
    coach(t('tutIntro'));
    setTimeout(() => { if (board.isConnected && !tutorialStep) tutorialAdvance(); }, 1400);
  }
}

// ---------------- share + rating ----------------
// The Android wrapper sets window.GlimmerNative (share sheet, Play review); androidBridge is injected
// by Capacitor itself, so the app never shares its own https://localhost/ address.
const Native = window.GlimmerNative || null;
const inApp = () => !!(Native || window.androidBridge);
let sharing = false;
async function share(r) {
  const link = Social.shareLink({ native: inApp(), origin: location.origin, pathname: location.pathname });
  const text = Social.shareText({ r, time: fmt(r.time), streak: currentStreak(), noHints: t('shareNoHints'), link });
  if (Native) {
    sharing = true;
    try { await Native.share(text, t('shareResult')); return; } catch { /* no share sheet: copy instead */ } finally { sharing = false; }
  } else if (navigator.share) { navigator.share({ text }).catch(() => {}); return; }
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => toast(t('copied'))).catch(() => toast(text, 4000));
  else toast(text, 4000);
}
// Quietly asks Google for its rating card once the result is on screen (rules: social.js).
// The player may already be moving on: then nothing happens and the attempt is not used up.
function maybeAskReview(meta, onScreen) {
  const adNext = breakHasAd(meta);
  const due = () => Social.reviewDue({ store, now: Date.now(), native: !!Native, tutorial: meta.mode === 'tutorial', lastAdAt, adNext });
  if (!due()) return;
  setTimeout(() => {
    if (!onScreen() || document.hidden || sharing || !due()) return;
    Social.noteAsked(store, Date.now()); save();
    Native.requestReview().catch(() => {});
  }, 1500);
}

// ---------------- boot ----------------
// Badges already earned before this update are recorded at once (quietly, the home tag shows them).
if (checkBadges().length) save();
applyTheme();
applyA11y();
applyStaticTexts();
syncAdMute(); // video ads follow the game's sound setting
history.replaceState({ d: 0 }, '');
stack = [makeEntry(homeScreen, 'Glimmer')];
show();
// Save in-progress boards when the app goes to the background; refresh home after midnight.
let shownDay = G.dailyNumber();
function dayCheck() { if (G.dailyNumber() !== shownDay) { shownDay = G.dailyNumber(); if (stack.length === 1) show(); } }
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { stack.forEach((e) => e.persist && e.persist()); return; }
  dayCheck();
});
setInterval(dayCheck, 60000);
// Offline support. Skipped on the dev server (127.0.0.1) so edits show up immediately.
const DEV = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
if ('serviceWorker' in navigator && !DEV) navigator.serviceWorker.register('sw.js').catch(() => {});
