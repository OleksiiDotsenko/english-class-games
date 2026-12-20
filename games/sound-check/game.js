// Sound Check — the browser (or a student) says one of two similar words; everyone types 1 or 2 in the chat.
// Speech is made by the console window (speechSynthesis). In Zoom, tick "Share sound" when sharing the screen window.
import { esc, shuffle } from '../../assets/core.js';
import * as u from '../../assets/ui.js';
import { byId } from '../registry.js';
import { SETS } from './packs.js';

const meta = byId('sound-check');

const PHASES = [
  ['setup', 'Налаштування'],
  ['play', 'Гра'],
  ['summary', 'Підсумок'],
];

const setOf = (id) => SETS.find((x) => x.id === id) || SETS[0];

// What the class chooses from, and what is actually said.
function current(s) {
  const set = setOf(s.settings.setId);
  const item = set.items[s.item];
  if (!item) return null;
  if (set.kind === 'ending') return { set, word: item[0], options: set.labels, ans: item[1], target: item[0] };
  return { set, word: null, options: item, ans: s.ans, target: item[s.ans] };
}

/* ---------- speech (console window only) ---------- */

const hasSpeech = () => typeof window !== 'undefined' && 'speechSynthesis' in window;
// macOS ships joke voices (Bubbles, Zarvox…) and very robotic old ones — keep them out of the list.
const NOVELTY = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Junior|Ralph|Fred|Kathy)\b/i;
const englishVoices = () =>
  hasSpeech() ? speechSynthesis.getVoices().filter((v) => /^en([-_]|$)/i.test(v.lang) && !NOVELTY.test(v.name)) : [];
let voicesHooked = false;

function speak(text, settings, rate) {
  if (!hasSpeech()) return false;
  const ut = new SpeechSynthesisUtterance(text);
  const vs = englishVoices();
  const v = vs.find((x) => x.voiceURI === settings.voice) || vs.find((x) => /en[-_]GB/i.test(x.lang)) || vs[0];
  if (v) {
    ut.voice = v;
    ut.lang = v.lang;
  } else ut.lang = 'en-GB';
  ut.rate = rate || Number(settings.rate) || 0.9;
  speechSynthesis.cancel();
  setTimeout(() => speechSynthesis.speak(ut), 60);
  return true;
}

function nextItem(s) {
  const set = setOf(s.settings.setId);
  if (!s.queue.length) s.queue = shuffle(set.items.map((_, i) => i));
  s.round += 1;
  s.item = s.queue.shift();
  s.ans = Math.random() < 0.5 ? 0 : 1;
  s.revealed = false;
  s.said = 0;
  if (s.settings.mode === 'speak' && s.players.length) {
    const i = s.players.indexOf(s.speaker);
    s.speaker = s.players[(i + 1) % s.players.length];
  }
}

const chatHint = (c) => (c.options.length === 3 ? 'Type <b class="hl">1, 2 or 3</b> in the chat!' : 'Type <b class="hl">1 or 2</b> in the chat!');

export default {
  version: 1,

  init() {
    return {
      settings: { setId: SETS[0].id, mode: 'listen', rounds: 8, rate: 0.9, voice: '' },
      phase: 'setup',
      queue: [],
      round: 0,
      item: null,
      ans: 0,
      revealed: false,
      said: 0,
      speaker: null,
      tally: [],
    };
  },

  onSetting(s, key) {
    if (key === 'setId') s.queue = [];
  },

  actions: {
    testVoice(s, d, ctx) {
      if (!speak('Hello! Can you hear me? Ship or sheep?', s.settings)) ctx.toast('Цей браузер не вміє озвучувати текст — спробуй Chrome');
      return false;
    },
    start(s, d, ctx) {
      if (s.settings.mode === 'speak' && !s.players.length) {
        ctx.toast('Для режиму «Говорить учень» додай імена праворуч');
        return false;
      }
      s.queue = [];
      s.round = 0;
      s.tally = [];
      s.speaker = null;
      nextItem(s);
      s.phase = 'play';
    },
    say(s, d, ctx) {
      const c = current(s);
      if (!c) return false;
      if (!speak(c.target, s.settings, d.slow ? 0.6 : undefined)) {
        ctx.toast('Цей браузер не вміє озвучувати текст — спробуй Chrome');
        return false;
      }
      s.said += 1;
    },
    sayOption(s, d) {
      const c = current(s);
      if (!c) return false;
      speak(c.word || c.options[Number(d.i)], s.settings);
      return false;
    },
    copyTarget(s, d, ctx) {
      const c = current(s);
      if (!c) return false;
      ctx.copy(`🎧 Sound Check: say this ${c.set.kind === 'sentence' ? 'sentence' : 'word'} aloud, clearly:\n"${c.target}"`, `завдання для ${s.speaker}`);
      return false;
    },
    setSpeaker(s, d) {
      s.speaker = d.p;
    },
    reveal(s, d, ctx) {
      s.revealed = true;
      ctx.sfx.ding();
    },
    mark(s, d, ctx) {
      if (d.v) s.tally.push(d.v);
      if (s.round >= s.settings.rounds) {
        s.phase = 'summary';
        const ok = s.tally.filter((x) => x === 'ok').length;
        if (s.tally.length && ok / s.tally.length >= 0.7) ctx.party();
        ctx.sfx.fanfare();
      } else nextItem(s);
    },
    finish(s, d, ctx) {
      s.phase = 'summary';
      ctx.sfx.fanfare();
    },
    again(s) {
      s.phase = 'setup';
      s.round = 0;
      s.tally = [];
    },
  },

  console(s, ctx) {
    if (!voicesHooked && hasSpeech()) {
      voicesHooked = true;
      speechSynthesis.addEventListener?.('voiceschanged', () => ctx.render());
    }
    const set = setOf(s.settings.setId);
    let body = '';

    if (s.phase === 'setup') {
      const vs = englishVoices();
      body += u.panel(
        'Налаштування',
        `${u.field('Набір', u.selectBox('set.setId', SETS.map((x) => [x.id, `${x.title}${x.tag ? ` — ${x.tag}` : ''}`]), s.settings.setId))}
         ${u.field(
           'Хто вимовляє',
           u.selectBox(
             'set.mode',
             [
               ['listen', '🎧 Браузер (тренуємо слух)'],
               ['speak', '🎙 Учень (тренуємо вимову)'],
             ],
             s.settings.mode
           )
         )}
         ${u.field('Раундів', u.numberBox('set.rounds', s.settings.rounds, { min: 3, max: 20 }))}
         ${u.field(
           'Голос',
           vs.length
             ? u.selectBox('set.voice', [['', 'Автоматично (британський, якщо є)'], ...vs.map((v) => [v.voiceURI, `${v.name} (${v.lang})`])], s.settings.voice)
             : '<span class="muted">Голоси завантажуються… Якщо список порожній, спробуй Chrome.</span>'
         )}
         ${u.field('Швидкість', u.numberBox('set.rate', s.settings.rate, { min: 0.5, max: 1.3, step: 0.1 }))}
         <div class="btn-row">${u.btn('🔊 Перевірити голос', 'testVoice', { cls: 'btn-sm' })}${u.btn('▶ Почати', 'start', { cls: 'btn-primary btn-big' })}</div>`,
        { hint: 'Звук іде з цього вікна. У Zoom під час Share постав галочку «Share sound», інакше учні нічого не почують.' }
      );
      body += u.panel(
        `У наборі «${esc(set.title)}»`,
        `<p>${set.items.map((it) => (set.kind === 'ending' ? esc(it[0]) : `${esc(it[0])} / ${esc(it[1])}`)).join(' · ')}</p>
         <p class="small muted" style="margin-top:8px">💡 ${esc(set.tip)}</p>`
      );
    }

    if (s.phase === 'play') {
      const c = current(s);
      if (!c) return u.panel('Помилка', u.btn('↺ Почати заново', 'again'));
      const speakMode = s.settings.mode === 'speak';
      body += u.panel(
        `Раунд ${s.round} з ${s.settings.rounds}`,
        `<p>Правильна відповідь: <span class="secret">${c.ans + 1}</span> — <b>${esc(c.set.kind === 'ending' ? `${c.word} ${c.options[c.ans]}` : c.target)}</b></p>
         ${
           speakMode
             ? `<p class="small muted" style="margin-top:6px">Вимовляє <b>${esc(s.speaker || '')}</b>. Надішли йому/їй завдання в приватне:</p>
                <div class="btn-row">${u.btn('📋 Копіювати для приватного', 'copyTarget', { cls: 'btn-accent' })}</div>
                <p class="small muted" style="margin-top:10px">Інший учень:</p>${u.playerButtons(s.players, 'setSpeaker', { cls: 'btn-chip btn-sm' })}`
             : `<div class="btn-row">${u.btn('🔊 Сказати', 'say', { cls: 'btn-primary btn-big' })}${u.btn('🐢 Повільно', 'say', { cls: 'btn-big', data: { slow: 1 } })}</div>`
         }`,
        { cls: 'panel-key' }
      );
      body += u.say(speakMode ? `<b>${esc(s.speaker || '')}</b>, say the ${c.set.kind === 'sentence' ? 'sentence' : 'word'} from your private message! Everybody else: 1 or 2?` : 'Listen! Which one do you hear? Type the number in the chat.');
      body += !s.revealed
        ? `<div class="btn-row">${u.btn('👀 Показати відповідь', 'reveal', { cls: 'btn-primary btn-big' })}</div>`
        : u.panel(
            'Як впорався клас?',
            `<div class="btn-row">${u.btn('✓ Більшість правильно', 'mark', { cls: 'btn-ok btn-big', data: { v: 'ok' } })}${u.btn('✗ Більшість помилилась', 'mark', {
              cls: 'btn-bad btn-big',
              data: { v: 'bad' },
            })}${u.btn('Далі без оцінки', 'mark', { cls: 'btn-ghost' })}</div>
             <p class="small muted" style="margin-top:10px">Послухати ще раз для порівняння:</p>
             <div class="btn-row">${
               c.word ? u.btn(`🔊 ${esc(c.word)}`, 'sayOption', { cls: 'btn-sm' }) : c.options.map((o, i) => u.btn(`🔊 ${i + 1}. ${esc(o)}`, 'sayOption', { cls: 'btn-sm', data: { i } })).join('')
             }</div>`
          );
      body += `<div class="btn-row">${u.btn('🏁 Завершити', 'finish', { cls: 'btn-ghost btn-sm' })}</div>`;
    }

    if (s.phase === 'summary') {
      const ok = s.tally.filter((x) => x === 'ok').length;
      body += u.panel(
        `Підсумок: ${ok} з ${s.tally.length} раундів більшість відповіла правильно`,
        `<p class="small muted">💡 ${esc(set.tip)}</p><div class="btn-row">${u.btn('↺ Ще раз', 'again', { cls: 'btn-primary' })}</div>`
      );
    }

    return u.steps(PHASES, s.phase) + body;
  },

  screen(s, now) {
    const set = setOf(s.settings.setId);

    if (s.phase === 'setup') {
      return u.rules(meta, [
        'You will see two similar words: <b>1</b> and <b>2</b>.',
        s.settings.mode === 'speak' ? 'One student says one of them.' : 'The computer says one of them. Listen carefully!',
        'Type <b>1</b> or <b>2</b> in the chat.',
        'Then we check — and practise saying both!',
      ]);
    }

    if (s.phase === 'play') {
      const c = current(s);
      if (!c) return u.waiting(meta);
      const n = c.options.length;
      const who =
        s.settings.mode === 'speak'
          ? u.chip(`🎙 <span class="name">${esc(s.speaker || '')}</span> is speaking`, '')
          : `<span class="big-icon pop" data-key="said-${s.said}" style="font-size:44px">🔊</span>`;
      const opts = c.options
        .map((o, i) => {
          const cls = !s.revealed ? '' : i === c.ans ? 'is-right' : 'is-dim';
          const label = c.set.kind === 'ending' ? '' : c.set.labels?.[i] || '';
          return `<div class="opt ${cls}"><div class="opt-num">${i + 1}</div><div class="opt-text ${c.set.kind === 'sentence' ? 'sm' : ''}">${esc(o)}</div>${
            label ? `<div class="opt-label">${esc(label)}</div>` : ''
          }${s.revealed && i === c.ans ? '<div class="opt-label">✓</div>' : ''}</div>`;
        })
        .join('');
      return `<div class="s-top"><span class="s-label">Round ${s.round} / ${s.settings.rounds} · ${esc(set.title)}</span><span class="grow"></span>${who}</div>
        <div class="s-center" style="gap:22px">
          ${c.word ? `<div class="s-title xl">${esc(c.word)}</div>` : ''}
          <div class="opts" style="--n:${n}">${opts}</div>
          ${
            s.revealed
              ? `<div class="card pop" data-key="tip-${s.round}" style="padding:16px 24px;max-width:1100px"><div class="s-sub" style="font-size:26px">💡 ${esc(set.tip)}</div></div>`
              : `<div class="s-sub">${chatHint(c)}</div>`
          }
        </div>`;
    }

    if (s.phase === 'summary') {
      const ok = s.tally.filter((x) => x === 'ok').length;
      const total = s.tally.length;
      const starsN = total ? Math.round((ok / total) * 5) : 0;
      return `<div class="s-center">
        <div class="big-icon">🎧</div>
        <div class="s-title">${total ? `Class result: ${ok} / ${total}` : 'Well done!'}</div>
        ${total ? `<div class="s-title" style="font-size:56px;letter-spacing:6px">${'★'.repeat(starsN)}<span style="opacity:.3">${'★'.repeat(5 - starsN)}</span></div>` : ''}
        <div class="card" style="max-width:1100px;padding:18px 26px"><div class="s-sub" style="font-size:28px">💡 ${esc(set.tip)}</div></div>
      </div>`;
    }

    return u.waiting(meta);
  },
};
