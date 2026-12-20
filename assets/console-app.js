// The teacher's console: owns the game state and sends every change to the screen window.
import * as core from './core.js';
import { btn, panel } from './ui.js';
import { byId } from '../games/registry.js';

const { esc } = core;
const app = document.getElementById('app');
const toastEl = document.getElementById('toast');
const gid = new URLSearchParams(location.search).get('g');
const meta = byId(gid);

if (!meta) {
  app.innerHTML = '<div class="notfound"><h1>Гру не знайдено</h1><p><a href="index.html">← До списку ігор</a></p></div>';
  throw new Error('Unknown game');
}

document.title = `Пульт — ${meta.title}`;
document.documentElement.style.setProperty('--accent', meta.color);

const mod = (await import(`../games/${gid}/game.js`)).default;
const ui = {}; // console-only state (inputs, toggles); never sent to the screen
let state = null;
let lastPing = 0;
let toastTimer = null;

function freshState() {
  const players = core.loadPlayers();
  const base = {
    v: mod.version,
    game: gid,
    rev: state?.rev || 0,
    players,
    scores: Object.fromEntries(players.map((p) => [p, 0])),
    timer: null,
    flash: null,
    party: null,
    showScores: true,
  };
  return Object.assign(base, mod.init(base));
}

state = core.loadState(gid);
if (!state || state.v !== mod.version || state.game !== gid) state = freshState();

const channel = core.openChannel(gid, (m) => {
  if (!m || typeof m !== 'object') return;
  if (m.type === 'hello') {
    lastPing = Date.now();
    channel.post({ type: 'state', state });
    updateLive();
  } else if (m.type === 'ping') {
    lastPing = Date.now();
  }
});

function toast(text) {
  toastEl.textContent = text;
  toastEl.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('is-on'), 1900);
}

function commit() {
  state.rev = Math.max(Date.now(), (state.rev || 0) + 1);
  core.saveState(gid, state);
  channel.post({ type: 'state', state });
  render();
}

// Helpers handed to game modules.
const ctx = {
  meta,
  ui,
  sfx: core.sfx,
  toast,
  render,
  async copy(text, what = '') {
    const ok = await core.copyText(text);
    toast(ok ? `Скопійовано${what ? ` — ${what}` : ''} ✓` : 'Не вдалося скопіювати');
    return ok;
  },
  cardUrl: core.cardUrl,
  flash(text, kind = 'info', ms = 1800, html = false) {
    state.flash = { id: core.uid(), text, kind, at: Date.now(), ms, html };
  },
  party() {
    state.party = { id: core.uid(), at: Date.now() };
  },
  addScore(name, n = 1) {
    if (!name) return;
    state.scores[name] = (state.scores[name] || 0) + n;
  },
  startTimer(sec) {
    state.timer = core.timerStart(sec);
  },
  stopTimer() {
    state.timer = null;
  },
  timeLeft() {
    return core.timerLeft(state.timer);
  },
};

/* ---------- shared actions ---------- */

const shared = {
  openScreen() {
    const w = window.open(`screen.html?g=${encodeURIComponent(gid)}`, `ecg-screen-${gid}`, 'popup=yes,width=1280,height=760');
    if (!w) toast('Браузер заблокував вікно. Дозволь спливаючі вікна для цього сайту.');
    else w.focus();
    return false;
  },
  resetGame() {
    if (!confirm('Почати гру заново? Бали обнуляться.')) return false;
    state = freshState();
  },
  scoreUp(d) {
    ctx.addScore(d.p, 1);
    core.sfx.pop();
  },
  scoreDown(d) {
    ctx.addScore(d.p, -1);
  },
  timerQuick(d) {
    ctx.startTimer(Number(d.sec) || 60);
  },
  timerPause() {
    state.timer = core.timerPause(state.timer);
  },
  timerResume() {
    state.timer = core.timerResume(state.timer);
  },
  timerAdd(d) {
    state.timer = core.timerAdd(state.timer, Number(d.sec) || 0);
  },
  timerClear() {
    state.timer = null;
  },
  toggleScores() {
    state.showScores = !state.showScores;
  },
  confetti() {
    ctx.party();
    core.sfx.fanfare();
  },
  toggleMute() {
    core.sound.muted = !core.sound.muted;
    render();
    return false;
  },
  editPlayers() {
    ui.editPlayers = true;
    ui.playersText = state.players.join('\n');
    render();
    setTimeout(() => app.querySelector('[data-bind="ui.playersText"]')?.focus(), 30);
    return false;
  },
  cancelPlayers() {
    ui.editPlayers = false;
    render();
    return false;
  },
  savePlayers() {
    const names = core.savePlayers(core.parseNames(ui.playersText));
    state.players = names;
    for (const p of names) if (!(p in state.scores)) state.scores[p] = 0;
    ui.editPlayers = false;
    mod.onPlayers?.(state, ctx);
  },
};

function dispatch(act, data, ev) {
  if (shared[act]) {
    if (shared[act](data, ev) !== false) commit();
    return;
  }
  const fn = mod.actions?.[act];
  if (!fn) return;
  const r = fn(state, data, ctx, ev);
  if (r && typeof r.then === 'function') r.then((v) => v !== false && commit());
  else if (r !== false) commit();
}

app.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  e.preventDefault();
  dispatch(el.dataset.act, { ...el.dataset }, e);
});

function readBound(el) {
  if (el.dataset.type === 'bool') return el.checked;
  if (el.dataset.type === 'number') return el.value === '' ? '' : Number(el.value);
  return el.value;
}

function onBind(e, isChange) {
  const el = e.target.closest('[data-bind]');
  if (!el) return;
  const [scope, ...rest] = el.dataset.bind.split('.');
  const key = rest.join('.');
  const value = readBound(el);
  if (scope === 'ui') {
    ui[key] = value;
    if (isChange || el.type === 'checkbox') render();
    return;
  }
  if (!isChange && el.type !== 'checkbox' && el.tagName !== 'SELECT') return; // commit text and numbers on change only
  if (scope === 'set') state.settings[key] = value;
  else if (scope === 'st') state[key] = value;
  mod.onSetting?.(state, key, value, ctx);
  commit();
}

app.addEventListener('input', (e) => onBind(e, false));
app.addEventListener('change', (e) => onBind(e, true));

/* ---------- side panels ---------- */

function timerPanel() {
  const t = state.timer;
  const controls = t
    ? `<div class="btn-row">
        ${t.run ? btn('⏸ Пауза', 'timerPause', { cls: 'btn-sm' }) : t.done ? '' : btn('▶ Далі', 'timerResume', { cls: 'btn-sm' })}
        ${btn('+15 с', 'timerAdd', { cls: 'btn-sm', data: { sec: 15 } })}
        ${btn('−15 с', 'timerAdd', { cls: 'btn-sm', data: { sec: -15 } })}
        ${btn('✕', 'timerClear', { cls: 'btn-sm btn-ghost', title: 'Прибрати таймер' })}
      </div>`
    : `<div class="btn-row">${[30, 60, 90, 120]
        .map((s) => btn(s < 60 ? `${s} с` : `${s / 60} хв`, 'timerQuick', { cls: 'btn-sm', data: { sec: s } }))
        .join('')}</div>`;
  return panel(
    'Таймер',
    `<div class="c-timer ${t ? '' : 'is-empty'}" data-timer>${t ? core.fmtTime(core.timerLeft(t)) : '—'}</div>${controls}`,
    { cls: 'panel-timer' }
  );
}

function playersPanel() {
  if (ui.editPlayers) {
    return panel(
      'Гравці',
      `<textarea class="input" rows="7" data-bind="ui.playersText" placeholder="Sam&#10;Mia&#10;Leo">${esc(ui.playersText || '')}</textarea>
       <p class="field-hint">Кожне ім’я з нового рядка або через кому. Імена зберігаються лише в цьому браузері.</p>
       <div class="btn-row">${btn('Зберегти', 'savePlayers', { cls: 'btn-primary btn-sm' })}${btn('Скасувати', 'cancelPlayers', { cls: 'btn-sm btn-ghost' })}</div>`
    );
  }
  const rows = state.players.length
    ? state.players
        .map(
          (p) => `<div class="prow"><span class="prow-name">${esc(p)}</span><span class="prow-pts">${state.scores[p] || 0}</span>
            ${btn('−', 'scoreDown', { cls: 'btn-xs btn-ghost', data: { p } })}${btn('+', 'scoreUp', { cls: 'btn-xs', data: { p } })}</div>`
        )
        .join('')
    : '<p class="warn">Спершу додай імена учнів.</p>';
  return panel('Гравці й бали', `${rows}<div class="btn-row">${btn('✎ Змінити список', 'editPlayers', { cls: 'btn-sm btn-ghost' })}</div>`);
}

function screenPanel() {
  return panel(
    'Екран',
    `<label class="check"><input type="checkbox" data-act="toggleScores"${state.showScores ? ' checked' : ''}> Показувати рахунок</label>
     <div class="btn-row">${btn('🎉 Конфеті', 'confetti', { cls: 'btn-sm btn-ghost' })}</div>`
  );
}

function header() {
  const on = Date.now() - lastPing < 5000;
  return `<header class="c-head">
    <a class="c-back" href="index.html">← Усі ігри</a>
    <div class="c-title"><span class="c-emoji">${meta.emoji}</span>${esc(meta.title)}<span class="c-tag">пульт</span></div>
    <div class="c-head-right">
      <span class="c-conn ${on ? 'is-on' : ''}" data-conn>${on ? 'Екран підключено' : 'Екран не відкрито'}</span>
      ${btn(core.sound.muted ? '🔇' : '🔊', 'toggleMute', { cls: 'btn-ghost btn-sm', title: 'Звуки пульта' })}
      ${btn('🖥 Відкрити екран', 'openScreen', { cls: 'btn-primary' })}
    </div>
  </header>`;
}

function render() {
  const html = `${header()}
    <main class="c-main">
      <section class="c-game">${mod.console(state, ctx)}</section>
      <aside class="c-side">${timerPanel()}${playersPanel()}${screenPanel()}
        <div class="c-foot">${btn('↺ Почати гру заново', 'resetGame', { cls: 'btn-ghost btn-sm' })}</div>
      </aside>
    </main>`;
  core.patch(app, html);
}

// Live bits that change every second: timers and the connection badge.
function updateLive() {
  const t = state.timer;
  if (t && t.run && core.timerLeft(t) === 0) {
    state.timer = { ...t, run: false, left: 0, done: true };
    core.sfx.end();
    mod.onTimerEnd?.(state, ctx);
    commit();
    return;
  }
  const text = t ? core.fmtTime(core.timerLeft(t)) : '—';
  app.querySelectorAll('[data-timer]').forEach((el) => {
    if (el.textContent !== text) el.textContent = text;
  });
  const on = Date.now() - lastPing < 5000;
  app.querySelectorAll('[data-conn]').forEach((el) => {
    el.classList.toggle('is-on', on);
    el.textContent = on ? 'Екран підключено' : 'Екран не відкрито';
  });
}

render();
channel.post({ type: 'state', state });
setInterval(updateLive, 250);
