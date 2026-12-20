// Mystery Stories — a strange story on the screen; students ask yes/no questions until they find out what happened.
import { esc, pick } from '../../assets/core.js';
import * as u from '../../assets/ui.js';
import { byId } from '../registry.js';
import { PUZZLES } from './packs.js';

const meta = byId('mystery-stories');

const ANSWERS = {
  yes: { btn: '✅ YES', flash: 'YES ✅', kind: 'yes', cls: 'btn-ok' },
  no: { btn: '❌ NO', flash: 'NO ❌', kind: 'no', cls: 'btn-bad' },
  maybe: { btn: '🤷 NOT IMPORTANT', flash: 'Not important 🤷', kind: 'maybe', cls: '' },
  almost: { btn: '🔥 ALMOST!', flash: 'ALMOST! 🔥', kind: 'almost', cls: 'btn-warn' },
};

const LEVELS = { 1: 'Легкі', 2: 'Середні', 3: 'Складні' };
const stars = (n) => '★'.repeat(n) + '☆'.repeat(Math.max(0, 3 - n));
const puzzleOf = (id) => PUZZLES.find((p) => p.id === id) || null;
const asked = (s) => Object.values(s.ask).reduce((a, b) => a + b, 0);

function begin(s, id) {
  s.pid = id;
  s.ask = { yes: 0, no: 0, maybe: 0, almost: 0 };
  s.last = [];
  s.found = [];
  s.hints = 0;
  s.solver = null;
  s.phase = 'play';
}

function markPlayed(s) {
  if (s.pid && !s.played.includes(s.pid)) s.played.push(s.pid);
}

export default {
  version: 1,

  init() {
    return {
      phase: 'pick',
      pid: null,
      ask: { yes: 0, no: 0, maybe: 0, almost: 0 },
      last: [],
      found: [],
      hints: 0,
      solver: null,
      played: [],
    };
  },

  actions: {
    play(s, d) {
      begin(s, d.id);
    },
    random(s) {
      const fresh = PUZZLES.filter((p) => !s.played.includes(p.id));
      begin(s, pick(fresh.length ? fresh : PUZZLES).id);
    },
    answer(s, d, ctx) {
      const a = ANSWERS[d.a];
      if (!a) return false;
      s.ask[d.a] += 1;
      s.last.push(d.a);
      ctx.flash(a.flash, a.kind, 1300);
      if (d.a === 'yes') ctx.sfx.ding();
      else if (d.a === 'no') ctx.sfx.buzz();
      else ctx.sfx.pop();
    },
    undo(s) {
      const a = s.last.pop();
      if (!a) return false;
      s.ask[a] = Math.max(0, s.ask[a] - 1);
      s.flash = null;
    },
    fact(s, d, ctx) {
      const i = Number(d.i);
      if (s.found.includes(i)) s.found = s.found.filter((x) => x !== i);
      else {
        s.found.push(i);
        ctx.sfx.ding();
      }
    },
    hint(s, d, ctx) {
      const p = puzzleOf(s.pid);
      if (!p || s.hints >= p.hints.length) return false;
      s.hints += 1;
      ctx.flash('💡 Hint!', 'small', 1100);
    },
    solve(s, d, ctx) {
      s.solver = d.p;
      ctx.addScore(d.p, 2);
      s.phase = 'solved';
      markPlayed(s);
      ctx.stopTimer();
      ctx.party();
      ctx.sfx.fanfare();
    },
    reveal(s, d, ctx) {
      s.solver = null;
      s.phase = 'solved';
      markPlayed(s);
      ctx.stopTimer();
    },
    back(s, d, ctx) {
      s.phase = 'pick';
      ctx.stopTimer();
    },
    clearPlayed(s) {
      s.played = [];
    },
  },

  console(s) {
    if (s.phase === 'pick') {
      const groups = [1, 2, 3]
        .map((lv) => {
          const list = PUZZLES.filter((p) => p.level === lv);
          if (!list.length) return '';
          return u.panel(
            `${stars(lv)} ${LEVELS[lv]}`,
            `<ul class="list">${list
              .map(
                (p) => `<li><span style="font-size:24px">${p.icon}</span>
                  <span class="grow"><b>${esc(p.title)}</b><span class="tag">${esc(p.grammar)}</span>${
                    s.played.includes(p.id) ? '<span class="tag tag-ok">зіграно</span>' : ''
                  }<br><span class="small muted">${esc(p.story)}</span></span>
                  ${u.btn('Грати', 'play', { cls: 'btn-sm btn-accent', data: { id: p.id } })}</li>`
              )
              .join('')}</ul>`
          );
        })
        .join('');
      return `${u.panel(
        'Обери історію',
        `<p>Учні бачать лише історію. Розгадку, факти й підказки бачиш тільки ти.</p>
         <div class="btn-row">${u.btn('🎲 Випадкова історія', 'random', { cls: 'btn-primary' })}${
           s.played.length ? u.btn(`Скинути позначки «зіграно» (${s.played.length})`, 'clearPlayed', { cls: 'btn-ghost btn-sm' }) : ''
         }</div>`
      )}${groups}`;
    }

    const p = puzzleOf(s.pid);
    if (!p) return u.panel('Історію не знайдено', u.btn('← До списку', 'back'));

    const top = `<div class="btn-row" style="margin:0 0 12px">${u.btn('← Інша історія', 'back', { cls: 'btn-ghost btn-sm' })}</div>`;

    if (s.phase === 'solved') {
      return `${top}${u.panel(
        s.solver ? `Розгадав(ла) ${esc(s.solver)} · ${asked(s)} запитань` : `Розгадку показано · ${asked(s)} запитань`,
        `<p class="big-text">${esc(p.solution)}</p>
         <div class="btn-row">${u.btn('🎲 Наступна історія', 'random', { cls: 'btn-primary btn-big' })}${u.btn('До списку', 'back', { cls: 'btn-ghost' })}</div>`,
        { cls: 'panel-key' }
      )}`;
    }

    return `${top}
      ${u.panel(`${p.icon} ${esc(p.title)} <span class="tag">${stars(p.level)}</span><span class="tag">${esc(p.grammar)}</span>`, `<p class="big-text">${esc(p.story)}</p>`)}
      ${u.panel('Розгадка — бачиш тільки ти', `<p>${esc(p.solution)}</p>`, { cls: 'panel-secret' })}
      ${u.panel(
        `Відповідай на запитання · поставили ${asked(s)}`,
        `<div class="grid-4">${Object.entries(ANSWERS)
          .map(([k, a]) => u.btn(a.btn, 'answer', { cls: `answer-btn ${a.cls}`, data: { a: k } }))
          .join('')}</div>
         <div class="btn-row">${u.btn('↶ Скасувати останню', 'undo', { cls: 'btn-ghost btn-sm', disabled: !s.last.length })}
           <span class="small muted">✅ ${s.ask.yes} · ❌ ${s.ask.no} · 🤷 ${s.ask.maybe} · 🔥 ${s.ask.almost}</span></div>`,
        { hint: 'Кожна кнопка на мить показує відповідь великими літерами на екрані.' }
      )}
      ${u.panel(
        'Ключові факти',
        `<ul class="list">${p.facts
          .map(
            (f, i) => `<li><span class="grow">${esc(f)}</span>${
              s.found.includes(i)
                ? u.btn('✔ на екрані', 'fact', { cls: 'btn-sm btn-ok', data: { i } })
                : u.btn('Знайшли!', 'fact', { cls: 'btn-sm', data: { i } })
            }</li>`
          )
          .join('')}</ul>`,
        { hint: 'Коли учні з’ясували факт, натисни «Знайшли!» — він з’явиться на екрані.' }
      )}
      ${u.panel(
        'Підказки',
        `${p.hints.map((h, i) => `<p>${i < s.hints ? '💡' : '🔒'} ${esc(h)}</p>`).join('')}
         <div class="btn-row">${u.btn(`💡 Показати підказку ${Math.min(s.hints + 1, p.hints.length)}`, 'hint', {
           cls: 'btn-sm',
           disabled: s.hints >= p.hints.length,
         })}</div>
         <p class="small muted" style="margin-top:10px">Приклади запитань, якщо учні не знають, з чого почати: ${p.questions
           .map((q) => `<i>${esc(q)}</i>`)
           .join(' · ')}</p>`
      )}
      ${u.panel(
        'Хтось розгадав?',
        `${u.playerButtons(s.players, 'solve', { cls: 'btn-chip btn-warn', mark: Object.fromEntries(s.players.map((x) => [x, '🏆 '])) })}
         <p class="small muted" style="margin-top:8px">+2 бали тому, хто розгадав, і розгадка на екрані.</p>
         <div class="btn-row">${u.btn('Показати розгадку без переможця', 'reveal', { cls: 'btn-ghost btn-sm' })}</div>`
      )}`;
  },

  screen(s, now) {
    if (s.phase === 'pick') {
      return u.rules(meta, [
        'Read the strange story.',
        'Ask the teacher <b>yes/no questions</b>: <i>Is she…? Has he…? Did they…?</i>',
        'The teacher answers: <b>YES</b>, <b>NO</b> or <b>NOT IMPORTANT</b>.',
        'Find out what really happened!',
      ]);
    }

    const p = puzzleOf(s.pid);
    if (!p) return u.waiting(meta);

    if (s.phase === 'solved') {
      return `<div class="s-center">
        <div class="big-icon">${p.icon}</div>
        <div class="s-label">${s.solver ? `🏆 Solved by <span class="name">${esc(s.solver)}</span>` : '🔎 The answer'} · ${asked(s)} questions</div>
        <div class="card card-accent pop" data-key="sol-${esc(p.id)}" style="max-width:1080px;text-align:left"><div class="story" style="font-size:34px">${esc(
          p.solution
        )}</div></div>
      </div>`;
    }

    const facts = s.found.length
      ? `<div class="s-label" style="margin-bottom:8px">✔ What we know</div><ul class="facts">${s.found
          .slice()
          .sort((a, b) => a - b)
          .map((i) => `<li data-key="fact-${i}">${esc(p.facts[i])}</li>`)
          .join('')}</ul>`
      : '<div class="s-hint">🔎 Ask questions to find out what happened!</div>';
    const hints = s.hints
      ? `<div class="s-label" style="margin-bottom:8px">💡 Hints</div>${p.hints
          .slice(0, s.hints)
          .map((h, i) => `<div class="chip" style="font-size:22px;margin:0 0 8px;white-space:normal" data-key="hint-${i}">💡 ${esc(h)}</div>`)
          .join('')}`
      : '';

    return `<div class="s-top">
        <span style="font-size:44px">${p.icon}</span>
        <span class="s-label">${esc(p.title)} · ${stars(p.level)}</span>
        <span class="grow"></span>
        ${u.timerPill(s, now)}
        <div style="text-align:center"><div class="counter">${asked(s)}</div><div class="counter-label">questions</div></div>
      </div>
      <div class="card" style="margin-top:12px"><div class="story">${esc(p.story)}</div></div>
      <div style="display:grid;grid-template-columns:1.3fr 1fr;gap:22px;margin-top:18px;flex:1;min-height:0">
        <div>${facts}</div><div>${hints}</div>
      </div>
      <div class="s-footer"><span>❓ Ask YES/NO questions: <b class="hl">Is…? Was…? Has…? Did…? Can…?</b></span></div>`;
  },
};
