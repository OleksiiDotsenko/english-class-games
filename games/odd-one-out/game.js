// Odd One Out — everyone but one player knows the secret word. Ask questions, find the odd one out.
import { esc, pick } from '../../assets/core.js';
import * as u from '../../assets/ui.js';
import { byId } from '../registry.js';
import { PACKS } from './packs.js';

const meta = byId('odd-one-out');

const PHASES = [
  ['setup', 'Налаштування'],
  ['roles', 'Ролі'],
  ['ask', 'Питання'],
  ['vote', 'Голосування'],
  ['reveal', 'Розкриття'],
  ['result', 'Підсумок'],
];

const packOf = (id) => PACKS.find((p) => p.id === id) || PACKS[0];
const secretOf = (s) => packOf(s.settings.packId).words[s.secret] || null;

function newRound(s) {
  const pack = packOf(s.settings.packId);
  const options = pack.words.map((_, i) => i).filter((i) => i !== s.secret);
  s.secret = pick(options.length ? options : pack.words.map((_, i) => i));
  const others = s.players.filter((p) => p !== s.odd);
  s.odd = pick(others.length ? others : s.players);
  s.round += 1;
  s.sent = {};
  s.pair = null;
  s.accused = null;
  s.shown = false;
  s.guess = null;
  s.outcome = null;
  s.phase = 'roles';
}

function nextPair(s) {
  const ps = s.players;
  if (ps.length < 2) return;
  const a = s.pair && ps.includes(s.pair.b) ? s.pair.b : pick(ps);
  let others = ps.filter((p) => p !== a && p !== s.pair?.a);
  if (!others.length) others = ps.filter((p) => p !== a);
  s.pair = { a, b: pick(others), n: (s.pair?.n || 0) + 1 };
}

function roleText(s, p) {
  const pack = packOf(s.settings.packId);
  const w = secretOf(s);
  if (p === s.odd) {
    return `🕵️ Odd One Out · round ${s.round}\nYou are THE ODD ONE OUT!\nTopic: ${pack.title}\nYou don't know the secret word. Listen carefully, ask clever questions — and don't get caught!`;
  }
  return `🤫 Odd One Out · round ${s.round}\nSecret word: ${w.w.toUpperCase()} ${w.e}\nTopic: ${pack.title}\nOne player doesn't know the word. Answer honestly, but don't make it too easy!`;
}

function roleCard(s, p) {
  const pack = packOf(s.settings.packId);
  const w = secretOf(s);
  const base = { g: `Odd One Out · round ${s.round}`, c: meta.color };
  if (p === s.odd) {
    return { ...base, e: '🕵️', h: 'You are', t: 'the odd one out', b: [`Topic: ${pack.title}`, "You don't know the secret word.", "Listen, ask clever questions and don't get caught!"] };
  }
  return { ...base, e: w.e, h: 'Secret word', t: w.w, b: [`Topic: ${pack.title}`, "One player doesn't know the word.", "Answer honestly — but don't make it too easy!"] };
}

function grid(pack, { secret = null, guess = null } = {}) {
  return `<div class="wgrid">${pack.words
    .map((w, i) => {
      const cls = i === secret ? 'is-secret' : i === guess ? 'is-wrong' : '';
      return `<div class="wcell ${cls}"><span class="wemoji">${w.e}</span><span>${esc(w.w)}</span></div>`;
    })
    .join('')}</div>`;
}

export default {
  version: 1,

  init() {
    return {
      settings: { packId: PACKS[0].id, askSec: 300, voteSec: 45 },
      phase: 'setup',
      round: 0,
      secret: null,
      odd: null,
      sent: {},
      pair: null,
      accused: null,
      shown: false,
      guess: null,
      outcome: null,
    };
  },

  onTimerEnd(s, ctx) {
    if (s.phase === 'ask') ctx.flash('⏰ Time to vote!', 'small', 1800);
  },

  actions: {
    start(s, d, ctx) {
      if (s.players.length < 3) {
        ctx.toast('Потрібно щонайменше 3 гравці — додай імена праворуч');
        return false;
      }
      s.round = 0;
      newRound(s);
    },
    copyRole(s, d, ctx) {
      ctx.copy(roleText(s, d.p), `роль для ${d.p}`);
      s.sent[d.p] = true;
    },
    linkRole(s, d, ctx) {
      ctx.copy(ctx.cardUrl(roleCard(s, d.p)), `посилання для ${d.p}`);
      s.sent[d.p] = true;
    },
    reroll(s) {
      s.round -= 1;
      newRound(s);
    },
    ask(s, d, ctx) {
      s.phase = 'ask';
      nextPair(s);
      ctx.startTimer(s.settings.askSec);
      ctx.sfx.ding();
    },
    nextPair(s, d, ctx) {
      nextPair(s);
      ctx.sfx.pop();
    },
    setAsker(s, d) {
      const others = s.players.filter((p) => p !== d.p);
      s.pair = { a: d.p, b: pick(others), n: (s.pair?.n || 0) + 1 };
    },
    vote(s, d, ctx) {
      s.phase = 'vote';
      ctx.startTimer(s.settings.voteSec);
    },
    accuse(s, d, ctx) {
      s.accused = d.p;
      s.phase = 'reveal';
      s.shown = false;
      ctx.stopTimer();
      ctx.sfx.drum();
    },
    show(s, d, ctx) {
      s.shown = true;
      if (s.accused === s.odd) {
        ctx.sfx.ding();
      } else {
        s.outcome = 'escaped';
        ctx.addScore(s.odd, 3);
        ctx.sfx.buzz();
      }
    },
    guessWord(s, d, ctx) {
      const i = Number(d.i);
      s.guess = i;
      if (i === s.secret) {
        s.outcome = 'guessed';
        ctx.addScore(s.odd, 2);
        ctx.sfx.fanfare();
      } else {
        s.outcome = 'caught';
        for (const p of s.players) if (p !== s.odd) ctx.addScore(p, 1);
        ctx.party();
        ctx.sfx.fanfare();
      }
      s.phase = 'result';
    },
    toResult(s) {
      s.phase = 'result';
    },
    next(s) {
      newRound(s);
    },
    finish(s, d, ctx) {
      s.phase = 'final';
      ctx.stopTimer();
      ctx.party();
      ctx.sfx.fanfare();
    },
    again(s) {
      s.phase = 'setup';
      s.round = 0;
      for (const p of Object.keys(s.scores)) s.scores[p] = 0;
    },
  },

  console(s) {
    const pack = packOf(s.settings.packId);
    const w = secretOf(s);
    let body = '';

    const secretPanel = () =>
      w
        ? u.panel(
            'Бачиш тільки ти',
            `<p>Таємне слово: <span class="secret">${w.e} ${esc(w.w)}</span></p><p>Чужий: <b>${esc(s.odd)}</b></p>`,
            { cls: 'panel-secret' }
          )
        : '';

    if (s.phase === 'setup') {
      body += u.panel(
        'Налаштування',
        `${u.field('Тема', u.selectBox('set.packId', PACKS.map((p) => [p.id, `${p.title} — ${p.tag}`]), s.settings.packId))}
         ${u.field('Час на запитання', u.numberBox('set.askSec', s.settings.askSec, { min: 60, max: 900, step: 30, suffix: 'с' }))}
         ${u.field('Час на голосування', u.numberBox('set.voteSec', s.settings.voteSec, { min: 15, max: 120, step: 15, suffix: 'с' }))}
         <div class="btn-row">${u.btn('▶ Роздати ролі', 'start', { cls: 'btn-primary btn-big' })}</div>`,
        { hint: 'Усі, крім одного, отримують таємне слово в приватне. «Чужий» знає лише тему. Учні по черзі ставлять одне одному запитання, потім голосують.' }
      );
      body += u.panel(
        `Слова теми «${esc(pack.title)}» — усі видно на екрані`,
        `<p>${pack.words.map((x) => `${x.e} ${esc(x.w)}`).join(' · ')}</p>
         <p class="small muted" style="margin-top:8px">Рамки запитань на екрані: ${pack.frames.map((f) => `<i>${esc(f)}</i>`).join(' · ')}</p>`
      );
    }

    if (s.phase === 'roles') {
      body += secretPanel();
      body += u.panel(
        `Раунд ${s.round}: розішли ролі`,
        `<ul class="list">${s.players
          .map(
            (p) => `<li><span class="grow"><b>${esc(p)}</b> ${
              p === s.odd ? '<span class="tag tag-bad">🕵️ чужий</span>' : '<span class="tag">слово</span>'
            }${s.sent[p] ? '<span class="tag tag-ok">✓ надіслано</span>' : ''}</span>
            ${u.btn('📋 Копіювати', 'copyRole', { cls: 'btn-sm btn-accent', data: { p } })}
            ${u.btn('🔗', 'linkRole', { cls: 'btn-sm', data: { p }, title: 'Посилання-картка' })}</li>`
          )
          .join('')}</ul>
         <div class="btn-row">${u.btn('🔄 Інше слово й інший чужий', 'reroll', { cls: 'btn-ghost btn-sm' })}</div>`,
        { hint: 'Натисни «Копіювати» і встав у приватне повідомлення в Zoom саме цьому учню. Позначка ✓ — щоб не заплутатись.' }
      );
      body += u.say('Check your private messages! Don’t show your word to anyone. 🤫');
      body += `<div class="btn-row">${u.btn('▶ Починаємо запитання', 'ask', { cls: 'btn-primary btn-big' })}</div>`;
    }

    if (s.phase === 'ask') {
      body += u.panel(
        s.pair ? `Питання ${s.pair.n}: <b>${esc(s.pair.a)}</b> питає <b>${esc(s.pair.b)}</b>` : 'Запитання',
        `<div class="btn-row">${u.btn('➡ Наступна пара', 'nextPair', { cls: 'btn-primary btn-big' })}</div>
         <p class="small muted" style="margin-top:12px">Хто питає наступним (якщо хочеш обрати сам):</p>
         ${u.playerButtons(s.players, 'setAsker', { cls: 'btn-chip btn-sm' })}`,
        { hint: 'Той, кого спитали, питає наступним. Кнопка обирає йому співрозмовника випадково.' }
      );
      body += secretPanel();
      body += u.say(`Ask questions about the secret word. Don’t say the word! For example: ${pack.frames.map((f) => `<i>${esc(f)}</i>`).join(' · ')}`);
      body += `<div class="btn-row">${u.btn('🗳 Голосування', 'vote', { cls: 'btn-primary btn-big' })}</div>`;
    }

    if (s.phase === 'vote') {
      body += u.say('Who is the odd one out? Type <b>ONE name</b> in the chat!');
      body += u.panel('Кого обрала більшість?', u.playerButtons(s.players, 'accuse', { cls: 'btn-chip btn-warn' }), {
        hint: 'Порахуй імена в чаті й натисни ім’я. На екрані з’явиться «NAME is… 🥁».',
      });
      body += secretPanel();
    }

    if (s.phase === 'reveal') {
      const caught = s.accused === s.odd;
      if (!s.shown) {
        body += u.panel(
          `Обрали: ${esc(s.accused)}`,
          `<p>${caught ? '🎯 Це справді чужий!' : '❌ Це не чужий.'} Учні поки бачать «${esc(s.accused)} is… 🥁».</p>
           <div class="btn-row">${u.btn('🥁 Відкрити', 'show', { cls: 'btn-primary btn-big' })}</div>`
        );
      } else if (caught) {
        body += u.panel(
          `Спіймали! ${esc(s.odd)} вгадує слово`,
          `<p class="small muted">Натисни слово, яке назве ${esc(s.odd)}. Вгадав — +2 йому, ні — +1 усім іншим.</p>
           <div class="grid-4" style="margin-top:10px">${pack.words
             .map((x, i) => u.btn(`${x.e} ${esc(x.w)}`, 'guessWord', { cls: `btn-sm ${i === s.secret ? 'btn-ok' : ''}`, data: { i } }))
             .join('')}</div>`
        );
      } else {
        body += u.panel(
          `Не вгадали! ${esc(s.odd)} отримує +3`,
          `<div class="btn-row">${u.btn('Далі →', 'toResult', { cls: 'btn-primary btn-big' })}</div>`
        );
      }
    }

    if (s.phase === 'result') {
      const text = {
        guessed: `${esc(s.odd)} вгадав(ла) слово: +2`,
        caught: `Спіймали ${esc(s.odd)}, слово не вгадано: +1 усім іншим`,
        escaped: `${esc(s.odd)} не спіймали: +3`,
      }[s.outcome];
      body += u.panel(
        `Раунд ${s.round}: ${text || ''}`,
        `<p>Слово: <b>${w ? `${w.e} ${esc(w.w)}` : ''}</b></p>
         <div class="btn-row">${u.btn('Наступний раунд →', 'next', { cls: 'btn-primary btn-big' })}${u.btn('🏁 Фінал', 'finish', { cls: 'btn-ghost' })}</div>`
      );
    }

    if (s.phase === 'final') {
      body += u.panel('Гру завершено', `<p>На екрані — п’єдестал.</p><div class="btn-row">${u.btn('↺ Зіграти ще раз', 'again', { cls: 'btn-primary' })}</div>`);
    }

    return u.steps(PHASES, s.phase === 'final' ? 'result' : s.phase) + body;
  },

  screen(s, now) {
    const pack = packOf(s.settings.packId);
    const w = secretOf(s);

    if (s.phase === 'setup') {
      return u.rules(meta, [
        'Everybody gets a <b>secret word</b> in a private message…',
        '…except one player: <b>the odd one out</b> 🕵️',
        'Ask each other questions about the word. <b>Don’t say it!</b>',
        'Find the odd one out. Odd one out: listen and guess the word!',
      ]);
    }

    const top = `<div class="s-top"><span class="s-label">Round ${s.round} · Topic: ${esc(pack.title)}</span><span class="grow"></span>${u.timerPill(s, now)}</div>`;

    if (s.phase === 'roles') {
      return `<div class="s-center">
        <div class="big-icon">📩</div>
        <div class="s-title">Check your private messages!</div>
        <div class="s-sub">Topic: <b class="hl">${esc(pack.title)}</b> · Don’t show your word to anyone 🤫</div>
        <div class="s-footer" style="justify-content:center">${s.players
          .map((p) => u.chip(`${s.sent[p] ? '✓ ' : ''}${esc(p)}`, s.sent[p] ? 'chip-ok' : 'chip-dim'))
          .join('')}</div>
      </div>`;
    }

    if (s.phase === 'ask') {
      return `${top}
        <div class="s-title" style="font-size:50px;margin:6px 0 16px">${
          s.pair
            ? `<span class="name">${esc(s.pair.a)}</span> <span style="opacity:.65">asks</span> <span class="name">${esc(s.pair.b)}</span> ❓`
            : 'Ask questions!'
        }</div>
        ${grid(pack)}
        <div class="s-footer">${pack.frames.map((f) => u.chip(esc(f))).join('')}</div>`;
    }

    if (s.phase === 'vote') {
      return `${top}<div class="s-body"><div class="s-main">
          <div class="s-title">🗳 Who is the odd one out?</div>
          <div class="s-sub" style="margin:16px 0 22px">Type <b class="hl">ONE name</b> in the chat. Not your own!</div>
          <div class="s-footer">${u.chip('I think it’s … because …')}${u.chip('… said something strange.')}${u.chip('… didn’t know …')}</div>
        </div><div class="s-side">${u.timerRing(s, now)}</div></div>`;
    }

    if (s.phase === 'reveal') {
      if (!s.shown) {
        return `<div class="s-center"><div class="big-icon">🥁</div><div class="s-title xl"><span class="name">${esc(s.accused)}</span> is…</div></div>`;
      }
      if (s.accused === s.odd) {
        return `${top}
          <div class="s-title pop" data-key="caught" style="font-size:50px;margin:4px 0 6px">🎯 Caught! <span class="name">${esc(s.odd)}</span> is the odd one out!</div>
          <div class="s-sub" style="margin-bottom:14px">${esc(s.odd)}, you have <b class="hl">one chance</b>: which word is it?</div>
          ${grid(pack)}`;
      }
      return `${top}
        <div class="s-title pop" data-key="escaped" style="font-size:50px;margin:4px 0 6px">❌ No! <span class="name">${esc(s.accused)}</span> knew the word.</div>
        <div class="s-sub" style="margin-bottom:14px">The odd one out was <span class="name">${esc(s.odd)}</span> 🕵️ · +3 points</div>
        ${grid(pack, { secret: s.secret })}`;
    }

    if (s.phase === 'result') {
      const line = {
        guessed: `🕵️ <span class="name">${esc(s.odd)}</span> guessed the word! +2`,
        caught: `🎉 Wrong guess! Everybody else gets +1`,
        escaped: `🕵️ <span class="name">${esc(s.odd)}</span> escaped! +3`,
      }[s.outcome];
      return `${top}<div class="s-body"><div class="s-main">
          <div class="s-title" style="font-size:46px;margin-bottom:6px">${line || ''}</div>
          <div class="s-sub" style="margin-bottom:14px">The secret word was <b class="hl">${w ? `${w.e} ${esc(w.w)}` : ''}</b></div>
          ${grid(pack, { secret: s.secret, guess: s.guess })}
        </div><div class="s-side">${s.showScores ? u.scoreList(s, { max: 8 }) : ''}</div></div>`;
    }

    if (s.phase === 'final') {
      return `<div class="s-center"><div class="s-title">🏁 Final results</div>${u.podium(s)}</div>`;
    }

    return u.waiting(meta);
  },
};
