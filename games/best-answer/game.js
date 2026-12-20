// Best Answer — everyone writes an answer to the same prompt, sends it on "SEND!", then votes for the best one.
import { esc, shuffle, uid } from '../../assets/core.js';
import * as u from '../../assets/ui.js';
import { byId } from '../registry.js';
import { PACKS } from './packs.js';

const meta = byId('best-answer');
const packOf = (id) => PACKS.find((p) => p.id === id) || PACKS[0];

const PHASES = [
  ['setup', 'Налаштування'],
  ['write', 'Пишуть'],
  ['send', 'SEND'],
  ['vote', 'Голосують'],
  ['score', 'Бали'],
  ['final', 'Фінал'],
];

const SPOT = {
  best: { label: '⭐ Great answer', cls: 'card-accent' },
  fix: { label: '🔍 Find the mistake', cls: '' },
  fixed: { label: '✅ Correct version', cls: 'card-accent' },
};

function nextRound(s, ctx) {
  s.round += 1;
  const pack = packOf(s.settings.packId);
  if (!s.queue.length) s.queue = shuffle(pack.prompts.map((_, i) => i));
  s.promptIdx = s.queue.shift();
  s.phase = 'write';
  s.winner = null;
  s.spotlight = null;
  ctx.startTimer(s.settings.writeSec);
  ctx.flash(`Round ${s.round}`, 'small', 1200);
}

const currentPrompt = (s) => packOf(s.settings.packId).prompts[s.promptIdx] || null;

export default {
  version: 1,

  init() {
    return {
      settings: { packId: PACKS[0].id, rounds: 6, writeSec: 60, voteSec: 30 },
      phase: 'setup',
      queue: [],
      round: 0,
      promptIdx: null,
      winner: null,
      spotlight: null,
    };
  },

  actions: {
    start(s, d, ctx) {
      s.queue = shuffle(packOf(s.settings.packId).prompts.map((_, i) => i));
      s.round = 0;
      nextRound(s, ctx);
    },
    swapPrompt(s) {
      const pack = packOf(s.settings.packId);
      if (!s.queue.length) s.queue = shuffle(pack.prompts.map((_, i) => i).filter((i) => i !== s.promptIdx));
      s.promptIdx = s.queue.shift();
    },
    send(s, d, ctx) {
      s.phase = 'send';
      ctx.stopTimer();
      ctx.flash('SEND! 🚀', 'send', 2200);
      ctx.sfx.ding();
    },
    vote(s, d, ctx) {
      s.phase = 'vote';
      ctx.startTimer(s.settings.voteSec);
    },
    score(s, d, ctx) {
      s.phase = 'score';
      ctx.stopTimer();
    },
    plusVote(s, d, ctx) {
      ctx.addScore(d.p, 1);
      ctx.sfx.pop();
    },
    crown(s, d, ctx) {
      s.winner = { name: d.p, id: uid() };
      s.spotlight = null;
      ctx.addScore(d.p, 2);
      ctx.party();
      ctx.sfx.fanfare();
    },
    spot(s, d, ctx) {
      const text = String(ctx.ui.spot || '').trim();
      if (!text) {
        ctx.toast('Встав або впиши відповідь у поле');
        return false;
      }
      s.spotlight = { text, kind: d.kind, id: uid() };
    },
    spotHide(s) {
      s.spotlight = null;
    },
    next(s, d, ctx) {
      nextRound(s, ctx);
    },
    finish(s, d, ctx) {
      s.phase = 'final';
      ctx.stopTimer();
      s.spotlight = null;
      ctx.party();
      ctx.sfx.fanfare();
    },
    again(s) {
      s.phase = 'setup';
      s.round = 0;
      s.queue = [];
      s.winner = null;
      s.spotlight = null;
      for (const p of Object.keys(s.scores)) s.scores[p] = 0;
    },
  },

  console(s, ctx) {
    const pack = packOf(s.settings.packId);
    const p = currentPrompt(s);
    let body = '';

    if (s.phase === 'setup') {
      body = u.panel(
        'Налаштування',
        `${u.field('Набір завдань', u.selectBox('set.packId', PACKS.map((x) => [x.id, `${x.title} — ${x.tag}`]), s.settings.packId))}
         ${u.field('Раундів', u.numberBox('set.rounds', s.settings.rounds, { min: 1, max: 12 }))}
         ${u.field('Час на відповідь', u.numberBox('set.writeSec', s.settings.writeSec, { min: 15, max: 300, step: 15, suffix: 'с' }))}
         ${u.field('Час на голосування', u.numberBox('set.voteSec', s.settings.voteSec, { min: 10, max: 120, step: 5, suffix: 'с' }))}
         <div class="btn-row">${u.btn('▶ Почати гру', 'start', { cls: 'btn-primary btn-big' })}</div>`
      );
      body += u.panel(
        `Завдання в наборі «${esc(pack.title)}»`,
        `<ul class="list">${pack.prompts.map((x) => `<li><span class="grow">${esc(x.text)}</span><span class="tag">${esc(x.hint)}</span></li>`).join('')}</ul>`,
        { hint: 'Порядок випадковий. Учні бачать завдання й граматичну підказку, приклад відповіді — лише ти.' }
      );
    }

    if (['write', 'send', 'vote', 'score'].includes(s.phase) && p) {
      body += u.panel(
        `Раунд ${s.round} з ${s.settings.rounds}`,
        `<p class="big-text">${esc(p.text)}</p>
         <p class="muted" style="margin-top:6px">Підказка на екрані: <b>${esc(p.hint)}</b> · Приклад: <i>${esc(p.example)}</i></p>`,
        { cls: 'panel-key' }
      );
    }

    if (s.phase === 'write') {
      body += u.say('Write your answer in the chat, but <b>don’t press Enter</b>. Wait for SEND!');
      body += `<div class="btn-row">${u.btn('🔄 Інше завдання', 'swapPrompt', { cls: 'btn-ghost' })}${u.btn('🚀 SEND!', 'send', { cls: 'btn-primary btn-big' })}</div>`;
    }

    if (s.phase === 'send') {
      body += u.say('Now read all the answers. Which one is the best?');
      body += `<div class="btn-row">${u.btn('⭐ Голосування', 'vote', { cls: 'btn-primary btn-big' })}${u.btn('Одразу до балів', 'score', { cls: 'btn-ghost' })}</div>`;
    }

    if (s.phase === 'vote') {
      body += u.say('Type the <b>name</b> of the person with the best answer. Not your own!');
      body += `<div class="btn-row">${u.btn('📊 Рахуємо голоси', 'score', { cls: 'btn-primary btn-big' })}</div>`;
    }

    if (s.phase === 'score') {
      body += u.panel(
        'Бали за раунд',
        `<p class="small muted">Кожен голос — +1:</p>${u.playerButtons(s.players, 'plusVote', { cls: 'btn-chip' })}
         <hr class="hr"><p class="small muted">Або просто обери переможця раунду — +2 і конфеті на екрані:</p>
         ${u.playerButtons(s.players, 'crown', { cls: 'btn-chip btn-warn', mark: Object.fromEntries(s.players.map((x) => [x, '🏆 '])) })}`
      );
      const last = s.round >= s.settings.rounds;
      body += `<div class="btn-row">${
        last
          ? `${u.btn('🏁 Фінал', 'finish', { cls: 'btn-primary btn-big' })}${u.btn('Ще один раунд', 'next', { cls: 'btn-ghost' })}`
          : `${u.btn('Наступний раунд →', 'next', { cls: 'btn-primary btn-big' })}${u.btn('🏁 Завершити гру', 'finish', { cls: 'btn-ghost' })}`
      }</div>`;
    }

    if (['send', 'vote', 'score'].includes(s.phase)) {
      body += u.panel(
        'Показати відповідь на екрані',
        `<textarea class="input" rows="2" data-bind="ui.spot" placeholder="Встав відповідь учня з чату">${esc(ctx.ui.spot || '')}</textarea>
         <div class="btn-row">
           ${u.btn('⭐ Найкраща', 'spot', { cls: 'btn-sm', data: { kind: 'best' } })}
           ${u.btn('🔍 Знайди помилку', 'spot', { cls: 'btn-sm', data: { kind: 'fix' } })}
           ${u.btn('✅ Правильний варіант', 'spot', { cls: 'btn-sm', data: { kind: 'fixed' } })}
           ${s.spotlight ? u.btn('Сховати', 'spotHide', { cls: 'btn-sm btn-ghost' }) : ''}
         </div>`,
        { hint: 'Імена учнів на екран не виводяться — лише текст відповіді.' }
      );
    }

    if (s.phase === 'final') {
      body += u.panel('Гру завершено', `<p>На екрані — п’єдестал.</p><div class="btn-row">${u.btn('↺ Зіграти ще раз', 'again', { cls: 'btn-primary' })}</div>`);
    }

    return u.steps(PHASES, s.phase) + body;
  },

  screen(s, now) {
    const p = currentPrompt(s);
    const side = (withTimer = true) =>
      `<div class="s-side">${withTimer ? u.timerRing(s, now) : ''}${s.showScores ? u.scoreList(s, { max: 6 }) : ''}</div>`;
    const top = () =>
      `<div class="s-top"><span class="s-label">Round ${s.round} / ${s.settings.rounds}</span><span class="grow"></span>${
        p ? u.chip(`✏️ ${esc(p.hint)}`, 'chip-accent') : ''
      }</div>`;
    const spotlight = () =>
      s.spotlight
        ? `<div class="card ${SPOT[s.spotlight.kind]?.cls || ''} pop" data-key="spot-${esc(s.spotlight.id)}">
             <div class="s-label" style="margin-bottom:10px">${SPOT[s.spotlight.kind]?.label || ''}</div>
             <div class="prompt md">${esc(s.spotlight.text)}</div></div>`
        : '';

    if (s.phase === 'setup') {
      return u.rules(meta, [
        'Read the task on the screen.',
        'Write your answer in the chat — but <b>don’t send it yet!</b>',
        'When you see <b>SEND!</b>, everybody sends at the same time.',
        'Read all the answers and vote for the best one.',
      ]);
    }

    if (s.phase === 'write' && p) {
      return `${top()}<div class="s-body"><div class="s-main">
          <div class="card"><div class="prompt">${u.blanks(p.text)}</div></div>
          <div class="s-footer"><span>✍️ Write in the chat — but <b class="hl">don’t send</b> yet!</span></div>
        </div>${side()}</div>`;
    }

    if (s.phase === 'send' && p) {
      return `${top()}<div class="s-body"><div class="s-main">
          ${spotlight() || `<div class="s-center"><div class="s-title">👀 Read all the answers</div><div class="s-sub">Which one is the best?</div></div>`}
          <div class="s-footer"><span>${u.blanks(p.text)}</span></div>
        </div>${side(false)}</div>`;
    }

    if (s.phase === 'vote' && p) {
      return `${top()}<div class="s-body"><div class="s-main">
          ${spotlight() || `<div class="card card-accent"><div class="prompt md">⭐ Vote for the best answer!</div>
            <div class="s-sub" style="margin-top:14px">Type the person’s <b class="hl">NAME</b> in the chat. Not your own!</div></div>`}
          <div class="s-footer"><span>${u.blanks(p.text)}</span></div>
        </div>${side()}</div>`;
    }

    if (s.phase === 'score' && p) {
      const banner = s.winner
        ? `<div class="s-center pop" data-key="win-${esc(s.winner.id)}"><div class="big-icon">🏆</div><div class="s-title"><span class="name">${esc(
            s.winner.name
          )}</span> wins this round!</div></div>`
        : '';
      return `${top()}<div class="s-body"><div class="s-main">
          ${spotlight() || banner || `<div class="s-center"><div class="s-title">📊 Counting the votes…</div></div>`}
        </div>${side(false)}</div>`;
    }

    if (s.phase === 'final') {
      return `<div class="s-center"><div class="s-title">🏁 Final results</div>${u.podium(s)}</div>`;
    }

    return u.waiting(meta);
  },
};
