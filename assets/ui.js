// Shared building blocks for the screen (what students see) and the console (what the teacher sees).
import { esc, fmtTime, timerLeft, seeded } from './core.js';

/* ================= SCREEN ================= */

// Prompts may contain "___" — shown as a bright blank to fill in.
export const blanks = (text) => esc(text).replace(/_{2,}/g, '<span class="blank">&nbsp;</span>');

export function timerRing(state, now, { size = 190, label = '' } = {}) {
  const t = state.timer;
  if (!t) return '';
  const left = timerLeft(t, now);
  const frac = t.dur ? Math.max(0, Math.min(1, left / t.dur)) : 0;
  const r = 44;
  const c = 2 * Math.PI * r;
  const cls = left === 0 ? 'is-done' : left <= 10000 ? 'is-low' : '';
  return `<div class="ring ${cls} ${t.run ? '' : 'is-paused'}" style="width:${size}px;height:${size}px">
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <circle class="ring-bg" cx="50" cy="50" r="${r}"/>
      <circle class="ring-fg" cx="50" cy="50" r="${r}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - frac)).toFixed(1)}"/>
    </svg>
    <div class="ring-text">${left === 0 ? '0:00' : fmtTime(left)}</div>
    ${label ? `<div class="ring-label">${esc(label)}</div>` : ''}
  </div>`;
}

export function timerPill(state, now) {
  const t = state.timer;
  if (!t) return '';
  const left = timerLeft(t, now);
  const cls = left === 0 ? 'is-done' : left <= 10000 ? 'is-low' : '';
  return `<div class="pill-timer ${cls}">⏱ ${fmtTime(left)}${t.run ? '' : ' ⏸'}</div>`;
}

export function timesUp(state, now) {
  const t = state.timer;
  return !!t && timerLeft(t, now) === 0;
}

export function sortedScores(state) {
  return (state.players || [])
    .map((p) => ({ name: p, pts: state.scores?.[p] || 0 }))
    .sort((a, b) => b.pts - a.pts || a.name.localeCompare(b.name));
}

export function scoreList(state, { max = 8, title = 'Score' } = {}) {
  const rows = sortedScores(state).slice(0, max);
  if (!rows.length) return '';
  const top = rows[0].pts;
  return `<div class="scores">
    <div class="scores-title">${esc(title)}</div>
    ${rows
      .map(
        (r) => `<div class="score-row ${r.pts > 0 && r.pts === top ? 'is-top' : ''}">
          <span class="score-name">${esc(r.name)}</span><span class="score-pts">${r.pts}</span></div>`
      )
      .join('')}
  </div>`;
}

export function podium(state) {
  const rows = sortedScores(state);
  const [a, b, c] = rows;
  const col = (r, place, h) =>
    r
      ? `<div class="podium-col place-${place}">
          <div class="podium-name">${esc(r.name)}</div>
          <div class="podium-block" style="height:${h}px"><span class="podium-place">${place}</span><span class="podium-pts">${r.pts}</span></div>
        </div>`
      : '';
  return `<div class="podium">${col(b, 2, 150)}${col(a, 1, 210)}${col(c, 3, 110)}</div>`;
}

export function flash(state, now) {
  const f = state.flash;
  if (!f || now - f.at > (f.ms || 1800)) return '';
  return `<div class="flash flash-${esc(f.kind || 'info')}" data-key="flash-${esc(f.id)}"><div class="flash-inner">${f.html ? f.text : esc(f.text)}</div></div>`;
}

const CONFETTI_COLORS = ['#ffd23f', '#ff6b6b', '#4ecdc4', '#a78bfa', '#5ad1ff', '#ff9f43', '#7bed9f'];
export function confetti(state, now) {
  const p = state.party;
  if (!p || now - p.at > 4200) return '';
  const rnd = seeded(p.id);
  let bits = '';
  for (let i = 0; i < 90; i++) {
    const left = (rnd() * 100).toFixed(1);
    const delay = (rnd() * 0.9).toFixed(2);
    const dur = (2.2 + rnd() * 1.6).toFixed(2);
    const rot = Math.floor(rnd() * 360);
    const color = CONFETTI_COLORS[Math.floor(rnd() * CONFETTI_COLORS.length)];
    const w = 8 + Math.floor(rnd() * 10);
    bits += `<i style="left:${left}%;animation-delay:${delay}s;animation-duration:${dur}s;background:${color};width:${w}px;transform:rotate(${rot}deg)"></i>`;
  }
  return `<div class="confetti" data-key="party-${esc(p.id)}" aria-hidden="true">${bits}</div>`;
}

// Title screen with numbered rules.
export function rules(meta, steps, { note = '' } = {}) {
  return `<div class="intro">
    <div class="intro-emoji">${meta.emoji}</div>
    <h1 class="intro-title">${esc(meta.title)}</h1>
    <ol class="intro-steps">${steps.map((s) => `<li><span>${s}</span></li>`).join('')}</ol>
    ${note ? `<div class="intro-note">${note}</div>` : ''}
  </div>`;
}

export function waiting(meta) {
  return `<div class="intro">
    <div class="intro-emoji">${meta.emoji}</div>
    <h1 class="intro-title">${esc(meta.title)}</h1>
    <p class="intro-wait">Waiting for the teacher…</p>
  </div>`;
}

export const chip = (text, cls = '') => `<span class="chip ${cls}">${text}</span>`;

/* ================= CONSOLE ================= */

const dataAttrs = (data = {}) =>
  Object.entries(data)
    .map(([k, v]) => ` data-${k}="${esc(v)}"`)
    .join('');

export function btn(label, act, { cls = '', data = {}, title = '', disabled = false } = {}) {
  return `<button type="button" class="btn ${cls}" data-act="${esc(act)}"${dataAttrs(data)}${title ? ` title="${esc(title)}"` : ''}${
    disabled ? ' disabled' : ''
  }>${label}</button>`;
}

export function selectBox(bind, options, value, { cls = '' } = {}) {
  return `<select class="input ${cls}" data-bind="${esc(bind)}">${options
    .map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(l)}</option>`)
    .join('')}</select>`;
}

export function numberBox(bind, value, { min = 0, max = 999, step = 1, suffix = '' } = {}) {
  return `<span class="num"><input class="input input-num" type="number" data-bind="${esc(bind)}" data-type="number" value="${esc(
    value
  )}" min="${min}" max="${max}" step="${step}">${suffix ? `<span class="num-suffix">${esc(suffix)}</span>` : ''}</span>`;
}

export function checkBox(bind, checked, label) {
  return `<label class="check"><input type="checkbox" data-bind="${esc(bind)}" data-type="bool"${checked ? ' checked' : ''}> ${label}</label>`;
}

export function field(label, control, hint = '') {
  return `<div class="field"><div class="field-label">${label}</div><div class="field-control">${control}</div>${
    hint ? `<div class="field-hint">${hint}</div>` : ''
  }</div>`;
}

export function panel(title, body, { cls = '', hint = '' } = {}) {
  return `<section class="panel ${cls}">${title ? `<h2 class="panel-title">${title}</h2>` : ''}${
    hint ? `<p class="panel-hint">${hint}</p>` : ''
  }${body}</section>`;
}

// One button per player — e.g. "who guessed it?".
export function playerButtons(players, act, { exclude = [], cls = 'btn-chip', data = {}, mark = {} } = {}) {
  const list = players.filter((p) => !exclude.includes(p));
  if (!list.length) return '<p class="muted">Додай гравців праворуч.</p>';
  return `<div class="btn-row">${list
    .map((p) => btn(`${mark[p] || ''}${esc(p)}`, act, { cls, data: { ...data, p } }))
    .join('')}</div>`;
}

// Phase tracker at the top of a console: shows where in the game you are.
export function steps(list, current) {
  const idx = list.findIndex(([id]) => id === current);
  return `<ol class="steps">${list
    .map(([id, label], i) => `<li class="${i < idx ? 'is-done' : i === idx ? 'is-now' : ''}">${esc(label)}</li>`)
    .join('')}</ol>`;
}

export const say = (text) => `<div class="say"><span class="say-label">Скажи учням</span>${text}</div>`;
