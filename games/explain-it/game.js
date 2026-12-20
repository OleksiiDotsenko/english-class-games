// Explain It! — one player explains words in English (no translation), the others guess in the chat.
import { esc, shuffle } from '../../assets/core.js';
import * as u from '../../assets/ui.js';
import { byId } from '../registry.js';
import { PACKS } from './packs.js';

const meta = byId('explain-it');

const PHASES = [
  ['setup', 'Налаштування'],
  ['ready', 'Хто пояснює'],
  ['turn', 'Хід'],
  ['review', 'Розбір'],
  ['final', 'Фінал'],
];

function pool(packId) {
  const packs = packId === 'mix' ? PACKS : PACKS.filter((p) => p.id === packId);
  return (packs.length ? packs : PACKS).flatMap((p) => p.words.map((_, i) => `${p.id}:${i}`));
}

function wordByKey(key) {
  const [pid, i] = key.split(':');
  const w = PACKS.find((p) => p.id === pid)?.words[Number(i)];
  return w ? { key, w: w.w, taboo: w.taboo, def: w.def } : null;
}

function draw(s) {
  const hand = [];
  let guard = 0;
  while (hand.length < s.settings.perTurn && guard++ < 500) {
    if (!s.deck.length) s.deck = shuffle(pool(s.settings.packId));
    const key = s.deck.shift();
    if (hand.some((x) => x.key === key)) continue;
    const w = wordByKey(key);
    if (w) hand.push({ ...w, st: 'todo', by: null });
  }
  s.words = hand;
  s.idx = 0;
}

function nextExplainer(s) {
  if (!s.players.length) return null;
  const i = s.players.indexOf(s.explainer);
  return s.players[(i + 1) % s.players.length];
}

function endTurn(s, ctx, why) {
  s.phase = 'review';
  ctx.stopTimer();
  const got = s.words.filter((w) => w.st === 'ok').length;
  ctx.flash(why === 'time' ? '⏰ Time’s up!' : `${got} / ${s.words.length} ✓`, 'small', 1600);
}

function advance(s, ctx) {
  let ni = s.words.findIndex((w, i) => i > s.idx && w.st === 'todo');
  if (ni === -1) ni = s.words.findIndex((w) => w.st === 'todo');
  if (ni === -1) endTurn(s, ctx, 'done');
  else s.idx = ni;
}

const wordLines = (s) =>
  s.words.map((w, i) => `${i + 1}. ${w.w.toUpperCase()}${s.settings.taboo ? ` — don't say: ${w.taboo.join(', ')}` : ''}`);

const dmText = (s) =>
  `🎤 Explain It! Your words — don't show anyone:\n${wordLines(s).join('\n')}\n\nExplain in English, one by one. No translation, no spelling, don't say the word!`;

const STATUS = {
  ok: (w) => `<span class="tag tag-ok">✓ ${esc(w.by)}</span>`,
  skip: () => '<span class="tag">⏭ пропущено</span>',
  taboo: () => '<span class="tag tag-bad">🚫 табу</span>',
  todo: () => '',
};

export default {
  version: 1,

  init() {
    return {
      settings: { packId: PACKS[0].id, perTurn: 5, turnSec: 60, taboo: true },
      phase: 'setup',
      deck: [],
      words: [],
      idx: 0,
      turnNo: 0,
      explainer: null,
    };
  },

  onSetting(s, key) {
    if (key === 'packId') s.deck = [];
  },

  onTimerEnd(s, ctx) {
    if (s.phase === 'turn') endTurn(s, ctx, 'time');
  },

  actions: {
    start(s, d, ctx) {
      if (s.players.length < 2) {
        ctx.toast('Потрібно щонайменше 2 гравці — додай імена праворуч');
        return false;
      }
      s.turnNo = 1;
      s.explainer = s.players[0];
      draw(s);
      s.phase = 'ready';
    },
    pickExplainer(s, d) {
      s.explainer = d.p;
    },
    redraw(s) {
      draw(s);
    },
    copyWords(s, d, ctx) {
      ctx.copy(dmText(s), 'слова для приватного повідомлення');
      return false;
    },
    copyLink(s, d, ctx) {
      ctx.copy(
        ctx.cardUrl({ g: 'Explain It!', e: '🎤', h: 'You are the explainer', t: 'Your words', b: wordLines(s), c: meta.color }),
        'посилання-картка'
      );
      return false;
    },
    go(s, d, ctx) {
      s.phase = 'turn';
      s.idx = 0;
      ctx.startTimer(s.settings.turnSec);
      ctx.flash('GO! 🎤', 'small', 1000);
      ctx.sfx.ding();
    },
    got(s, d, ctx) {
      const w = s.words[s.idx];
      if (!w || w.st !== 'todo') return false;
      w.st = 'ok';
      w.by = d.p;
      ctx.addScore(d.p, 1);
      ctx.addScore(s.explainer, 1);
      ctx.flash(`✅ ${w.w}`, 'yes', 1300);
      ctx.sfx.ding();
      advance(s, ctx);
    },
    skip(s, d, ctx) {
      const w = s.words[s.idx];
      if (!w || w.st !== 'todo') return false;
      w.st = 'skip';
      ctx.sfx.pop();
      advance(s, ctx);
    },
    taboo(s, d, ctx) {
      const w = s.words[s.idx];
      if (!w || w.st !== 'todo') return false;
      w.st = 'taboo';
      ctx.flash('🚫 TABOO!', 'no', 1300);
      ctx.sfx.buzz();
      advance(s, ctx);
    },
    endTurn(s, d, ctx) {
      endTurn(s, ctx, 'done');
    },
    nextTurn(s) {
      s.turnNo += 1;
      s.explainer = nextExplainer(s);
      draw(s);
      s.phase = 'ready';
    },
    finish(s, d, ctx) {
      s.phase = 'final';
      ctx.stopTimer();
      ctx.party();
      ctx.sfx.fanfare();
    },
    again(s) {
      s.phase = 'setup';
      s.turnNo = 0;
      s.words = [];
      s.explainer = null;
      for (const p of Object.keys(s.scores)) s.scores[p] = 0;
    },
  },

  console(s, ctx) {
    let body = '';
    const packOptions = [['mix', 'Усі набори разом'], ...PACKS.map((p) => [p.id, `${p.title} — ${p.tag}`])];

    if (s.phase === 'setup') {
      const shown = s.settings.packId === 'mix' ? PACKS : PACKS.filter((p) => p.id === s.settings.packId);
      body += u.panel(
        'Налаштування',
        `${u.field('Набір слів', u.selectBox('set.packId', packOptions, s.settings.packId))}
         ${u.field('Слів за хід', u.numberBox('set.perTurn', s.settings.perTurn, { min: 3, max: 8 }))}
         ${u.field('Час на хід', u.numberBox('set.turnSec', s.settings.turnSec, { min: 30, max: 180, step: 15, suffix: 'с' }))}
         ${u.field('Табу-слова', u.checkBox('set.taboo', s.settings.taboo, 'пояснювач не може казати 2 підказкові слова'))}
         <div class="btn-row">${u.btn('▶ Почати гру', 'start', { cls: 'btn-primary btn-big' })}</div>`
      );
      body += u.panel(
        'Слова в наборі',
        shown
          .map(
            (p) => `<p class="small muted" style="margin-top:8px"><b>${esc(p.title)}</b> · ${esc(p.tag)}</p>
              <p>${p.words.map((w) => esc(w.w)).join(' · ')}</p>`
          )
          .join(''),
        { hint: 'Пояснювач отримує слова в приватне повідомлення. Решта вгадує в чаті.' }
      );
    }

    if (s.phase === 'ready') {
      body += u.panel(
        `Хід ${s.turnNo}: хто пояснює?`,
        u.playerButtons(s.players, 'pickExplainer', {
          mark: Object.fromEntries(s.players.map((p) => [p, p === s.explainer ? '🎤 ' : ''])),
        })
      );
      body += u.panel(
        `Слова для ${esc(s.explainer || '…')}`,
        `<ol class="small" style="margin:0;padding-left:20px">${s.words
          .map((w) => `<li><b>${esc(w.w)}</b>${s.settings.taboo ? ` <span class="muted">— табу: ${esc(w.taboo.join(', '))}</span>` : ''}</li>`)
          .join('')}</ol>
         <div class="btn-row">
           ${u.btn('📋 Копіювати для приватного', 'copyWords', { cls: 'btn-accent' })}
           ${u.btn('🔗 Посилання-картка', 'copyLink')}
           ${u.btn('🔄 Інші слова', 'redraw', { cls: 'btn-ghost' })}
         </div>`,
        { cls: 'panel-secret', hint: 'Скопіюй і встав у приватне повідомлення в Zoom саме цьому учню.' }
      );
      body += u.say(`<b>${esc(s.explainer || '')}</b>, check your private messages! Explain the words one by one. Everybody else — type your guesses in the chat.`);
      body += `<div class="btn-row">${u.btn('▶ Старт!', 'go', { cls: 'btn-primary btn-big' })}</div>`;
    }

    if (s.phase === 'turn') {
      const w = s.words[s.idx];
      body += u.panel(
        `Слово ${s.idx + 1} з ${s.words.length} · пояснює ${esc(s.explainer)}`,
        w
          ? `<div class="secret">${esc(w.w)}</div>
             ${s.settings.taboo ? `<p class="muted">Табу: <b>${esc(w.taboo.join(', '))}</b></p>` : ''}
             <p class="small muted" style="margin-top:4px">Підказка для тебе: ${esc(w.def)}</p>`
          : '',
        { cls: 'panel-key' }
      );
      body += u.panel(
        'Хто вгадав? (+1 йому і +1 пояснювачу)',
        `${u.playerButtons(s.players, 'got', { exclude: [s.explainer], cls: 'btn-chip btn-ok' })}
         <div class="btn-row">
           ${u.btn('⏭ Пропустити', 'skip')}
           ${s.settings.taboo ? u.btn('🚫 Сказав табу', 'taboo', { cls: 'btn-bad' }) : ''}
           ${u.btn('⏹ Завершити хід', 'endTurn', { cls: 'btn-ghost' })}
         </div>`
      );
      body += u.panel(
        'Слова цього ходу',
        `<ul class="list">${s.words
          .map((x, i) => `<li><span class="grow">${i === s.idx ? '👉 ' : ''}<b>${esc(x.w)}</b></span>${STATUS[x.st](x)}</li>`)
          .join('')}</ul>`
      );
    }

    if (s.phase === 'review') {
      const got = s.words.filter((w) => w.st === 'ok').length;
      body += u.panel(
        `Хід ${s.turnNo}: вгадали ${got} з ${s.words.length}`,
        `<ul class="list">${s.words
          .map((x) => `<li><span class="grow"><b>${esc(x.w)}</b> <span class="muted small">— ${esc(x.def)}</span></span>${STATUS[x.st](x)}</li>`)
          .join('')}</ul>`,
        { hint: 'На екрані зараз усі слова з визначеннями — можна коротко розібрати пропущені.' }
      );
      body += `<div class="btn-row">
        ${u.btn(`Наступний пояснює: ${esc(nextExplainer(s) || '…')} →`, 'nextTurn', { cls: 'btn-primary btn-big' })}
        ${u.btn('🏁 Фінал', 'finish', { cls: 'btn-ghost' })}
      </div>`;
    }

    if (s.phase === 'final') {
      body += u.panel('Гру завершено', `<p>На екрані — п’єдестал.</p><div class="btn-row">${u.btn('↺ Зіграти ще раз', 'again', { cls: 'btn-primary' })}</div>`);
    }

    return u.steps(PHASES, s.phase) + body;
  },

  screen(s, now) {
    if (s.phase === 'setup') {
      return u.rules(meta, [
        'One player gets secret words and explains them <b>in English</b>.',
        'Don’t say the word, don’t translate it, don’t spell it.',
        'Everybody else types guesses in the chat. Be quick!',
        'First correct guess: <b>+1 for you</b> and <b>+1 for the explainer</b>.',
      ]);
    }

    if (s.phase === 'ready') {
      return `<div class="s-center">
        <div class="big-icon">🎤</div>
        <div class="s-label">Turn ${s.turnNo}</div>
        <div class="s-title xl"><span class="name">${esc(s.explainer || '')}</span></div>
        <div class="s-sub">📩 Check your private messages!</div>
        <div class="s-footer" style="justify-content:center">${u.chip('🚫 No translation')}${u.chip('🚫 No spelling')}${u.chip('💬 Guess in the chat')}</div>
      </div>`;
    }

    if (s.phase === 'turn') {
      const progress = s.words
        .map((w, i) => {
          if (w.st === 'ok') return u.chip(`✅ ${esc(w.w)} <span style="opacity:.75">· ${esc(w.by)}</span>`, 'chip-ok');
          if (w.st === 'skip') return u.chip('⏭ skipped', 'chip-dim');
          if (w.st === 'taboo') return u.chip('🚫 taboo', 'chip-bad');
          return i === s.idx ? u.chip('❓ guess it!', 'chip-accent') : u.chip('•', 'chip-dim');
        })
        .join('');
      return `<div class="s-top"><span class="s-label">Turn ${s.turnNo}</span><span class="grow"></span>${u.chip('🚫 No translation · No spelling')}</div>
        <div class="s-body"><div class="s-main">
          <div class="s-title"><span class="name">${esc(s.explainer)}</span> is explaining…</div>
          <div class="s-sub" style="margin:18px 0 24px">💬 Type your guess in the chat!</div>
          <div class="s-footer" style="gap:12px">${progress}</div>
        </div><div class="s-side">${u.timerRing(s, now)}${s.showScores ? u.scoreList(s, { max: 6 }) : ''}</div></div>`;
    }

    if (s.phase === 'review') {
      const got = s.words.filter((w) => w.st === 'ok').length;
      return `<div class="s-top"><span class="s-label">Turn ${s.turnNo} · ${esc(s.explainer)}</span><span class="grow"></span>${u.chip(
        `✅ ${got} / ${s.words.length}`,
        'chip-accent'
      )}</div>
        <div class="s-body"><div class="s-main">
          <div class="wgrid" style="grid-template-columns:repeat(2,1fr)">${s.words
            .map(
              (w) => `<div class="wcell ${w.st === 'ok' ? 'is-hit' : 'is-miss'}"><div><b>${esc(w.w)}</b>${
                w.st === 'ok' ? ` <span style="font-size:18px">· ${esc(w.by)}</span>` : ''
              }<small>${esc(w.def)}</small></div></div>`
            )
            .join('')}</div>
        </div><div class="s-side">${s.showScores ? u.scoreList(s, { max: 8 }) : ''}</div></div>`;
    }

    if (s.phase === 'final') {
      return `<div class="s-center"><div class="s-title">🏁 Final results</div>${u.podium(s)}</div>`;
    }

    return u.waiting(meta);
  },
};
