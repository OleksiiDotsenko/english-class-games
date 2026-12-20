// English Class Games — shared core. No dependencies, no network calls.
// Everything a game needs: storage, the screen ↔ console link, timers, sounds, copy, DOM patching.

export const APP = 'ecg';

/* ---------- small helpers ---------- */

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const uid = () => Math.random().toString(36).slice(2, 9);
export const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

// Deterministic pseudo-random numbers from a string seed (used for confetti so it doesn't jump on re-render).
export function seeded(seed) {
  let h = 2166136261;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- players (kept only in this browser) ---------- */

const PLAYERS_KEY = `${APP}:players`;

export function parseNames(text) {
  return String(text || '')
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function loadPlayers() {
  try {
    const v = JSON.parse(localStorage.getItem(PLAYERS_KEY) || '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()) : [];
  } catch {
    return [];
  }
}

export function savePlayers(list) {
  const clean = [...new Set(list.map((s) => String(s).trim()).filter(Boolean))].slice(0, 16);
  localStorage.setItem(PLAYERS_KEY, JSON.stringify(clean));
  return clean;
}

/* ---------- game state: persistence and the screen ↔ console link ---------- */

const stateKey = (g) => `${APP}:state:${g}`;

export function loadState(g) {
  try {
    return JSON.parse(localStorage.getItem(stateKey(g)) || 'null');
  } catch {
    return null;
  }
}

export function saveState(g, s) {
  try {
    localStorage.setItem(stateKey(g), JSON.stringify(s));
  } catch {
    /* storage full or blocked — the live channel still works */
  }
}

// Two windows of the same site talk over BroadcastChannel; localStorage "storage" events are the fallback.
export function openChannel(g, onMsg) {
  let bc = null;
  if (typeof BroadcastChannel !== 'undefined') {
    bc = new BroadcastChannel(`${APP}:${g}`);
    bc.onmessage = (e) => onMsg(e.data);
  }
  window.addEventListener('storage', (e) => {
    if (e.key !== stateKey(g) || !e.newValue) return;
    try {
      onMsg({ type: 'state', state: JSON.parse(e.newValue), via: 'storage' });
    } catch {
      /* ignore broken JSON */
    }
  });
  return {
    post(msg) {
      if (bc) bc.postMessage(msg);
    },
  };
}

/* ---------- timers (all times are Date.now() milliseconds) ---------- */

export function timerStart(sec) {
  const dur = Math.round(sec * 1000);
  return { dur, end: Date.now() + dur, left: dur, run: true, done: false };
}

export function timerLeft(t, now = Date.now()) {
  if (!t) return 0;
  return t.run ? Math.max(0, t.end - now) : Math.max(0, t.left ?? 0);
}

export function timerPause(t) {
  if (!t || !t.run) return t;
  return { ...t, left: timerLeft(t), run: false };
}

export function timerResume(t) {
  if (!t || t.run || t.done) return t;
  return { ...t, end: Date.now() + (t.left ?? 0), run: true };
}

export function timerAdd(t, sec) {
  if (!t) return t;
  const add = sec * 1000;
  if (t.done) return { ...t, dur: Math.max(add, 1000), end: Date.now() + add, left: add, run: true, done: false };
  if (t.run) return { ...t, end: Math.max(Date.now(), t.end + add), dur: Math.max(1000, t.dur + add) };
  return { ...t, left: Math.max(0, (t.left ?? 0) + add), dur: Math.max(1000, t.dur + add) };
}

export function fmtTime(ms) {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/* ---------- sounds (played by the console window, where the teacher clicks) ---------- */

let ac = null;
const MUTE_KEY = `${APP}:mute`;
export const sound = {
  get muted() {
    return localStorage.getItem(MUTE_KEY) === '1';
  },
  set muted(v) {
    localStorage.setItem(MUTE_KEY, v ? '1' : '0');
  },
};

function audio() {
  if (sound.muted) return null;
  if (!ac) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ac = new C();
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}

function tone(freq, dur = 0.15, type = 'sine', gain = 0.15, when = 0) {
  const a = audio();
  if (!a) return;
  const o = a.createOscillator();
  const g = a.createGain();
  const t0 = a.currentTime + when;
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(a.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

export const sfx = {
  ding() {
    tone(880, 0.16, 'sine', 0.2);
    tone(1320, 0.28, 'sine', 0.15, 0.1);
  },
  buzz() {
    tone(150, 0.35, 'square', 0.07);
  },
  pop() {
    tone(620, 0.08, 'triangle', 0.15);
  },
  end() {
    tone(660, 0.2, 'triangle', 0.2);
    tone(523, 0.2, 'triangle', 0.2, 0.22);
    tone(392, 0.45, 'triangle', 0.2, 0.44);
  },
  fanfare() {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, 'triangle', 0.14, i * 0.12));
  },
  drum() {
    for (let i = 0; i < 10; i++) tone(90 + (i % 2) * 20, 0.07, 'square', 0.05, i * 0.09);
  },
};

/* ---------- clipboard ---------- */

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

/* ---------- personal role cards: card.html#<payload> ---------- */
// The payload is lightly scrambled so a role can't be read at a glance in the link itself.

const CARD_KEY = 'ecg-card';

function b64url(bytes) {
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function encodeCard(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  return b64url(bytes.map((b, i) => b ^ CARD_KEY.charCodeAt(i % CARD_KEY.length)));
}

export function decodeCard(str) {
  try {
    const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(bin, (c, i) => c.charCodeAt(0) ^ CARD_KEY.charCodeAt(i % CARD_KEY.length));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

export function siteBase() {
  const u = new URL(location.href);
  u.hash = '';
  u.search = '';
  u.pathname = u.pathname.replace(/[^/]*$/, '');
  return u.href;
}

export const cardUrl = (obj) => `${siteBase()}card.html#${encodeCard(obj)}`;

/* ---------- DOM patching: re-render from an HTML string without recreating unchanged nodes ---------- */
// Keeps focus, typed text and running CSS animations. Give an element data-key="…" to force a fresh node
// (e.g. to replay an animation when the key changes).

export function patch(el, html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  patchChildren(el, tpl.content);
}

const keyOf = (n) => (n.nodeType === 1 ? n.getAttribute('data-key') || '' : '');
const sameNode = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName && keyOf(a) === keyOf(b);

function patchChildren(oldP, newP) {
  const olds = Array.from(oldP.childNodes);
  const news = Array.from(newP.childNodes);
  news.forEach((n, i) => {
    const o = olds[i];
    if (!o) {
      oldP.appendChild(n);
      return;
    }
    if (!sameNode(o, n)) {
      oldP.replaceChild(n, o);
      return;
    }
    if (n.nodeType !== 1) {
      if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue;
      return;
    }
    patchAttrs(o, n);
    if (o.nodeName === 'INPUT' || o.nodeName === 'TEXTAREA') {
      syncValue(o, n);
      return;
    }
    patchChildren(o, n);
    if (o.nodeName === 'SELECT') syncSelect(o, n);
  });
  for (let i = olds.length - 1; i >= news.length; i--) oldP.removeChild(olds[i]);
}

function patchAttrs(o, n) {
  for (const { name } of Array.from(o.attributes)) if (!n.hasAttribute(name)) o.removeAttribute(name);
  for (const { name, value } of Array.from(n.attributes)) if (o.getAttribute(name) !== value) o.setAttribute(name, value);
}

function syncValue(o, n) {
  if (o.type === 'checkbox' || o.type === 'radio') {
    o.checked = n.hasAttribute('checked');
    return;
  }
  if (document.activeElement === o) return;
  const v = o.nodeName === 'TEXTAREA' ? n.textContent : n.getAttribute('value') ?? '';
  if (o.value !== v) o.value = v;
}

function syncSelect(o, n) {
  if (document.activeElement === o) return;
  const sel = n.querySelector('option[selected]');
  const v = sel ? sel.getAttribute('value') ?? sel.textContent : o.options[0]?.value ?? '';
  if (o.value !== v) o.value = v;
}
