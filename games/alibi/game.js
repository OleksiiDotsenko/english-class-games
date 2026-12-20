// Alibi — mafia with alibis. At night the thieves "freeze" a player through private messages;
// by day everyone explains where they were and what they were doing, then the group votes.
// Frozen and voted-out players don't leave: they become ghost detectives and keep asking questions.
import { esc, shuffle, pick } from '../../assets/core.js';
import * as u from '../../assets/ui.js';
import { byId } from '../registry.js';
import { ITEMS, PLACES, TIMES, ALIBI_FRAMES, ASK_FRAMES } from './packs.js';

const meta = byId('alibi');

const PHASES = [
  ['setup', 'Налаштування'],
  ['roles', 'Ролі'],
  ['night', 'Ніч'],
  ['morning', 'Ранок'],
  ['alibi', 'Алібі'],
  ['discuss', 'Обговорення'],
  ['vote', 'Голосування'],
  ['verdict', 'Вердикт'],
  ['end', 'Кінець'],
];

const ROLE = {
  thief: { ua: 'злодій', icon: '🦹', en: 'thief' },
  detective: { ua: 'детектив', icon: '🔍', en: 'detective' },
  citizen: { ua: 'мешканець', icon: '🙂', en: 'citizen' },
};

const everyone = (s) => Object.keys(s.roles);
const active = (s) => everyone(s).filter((p) => !s.out[p]);
const ghosts = (s) => everyone(s).filter((p) => s.out[p]);
const thievesLeft = (s) => active(s).filter((p) => s.roles[p] === 'thief');
const othersLeft = (s) => active(s).filter((p) => s.roles[p] !== 'thief');
const detectiveActive = (s) => active(s).find((p) => s.roles[p] === 'detective') || null;
const fill = (text, s) => text.replace('{time}', s.crime?.time || '9:15 pm');

function winnerOf(s) {
  if (!thievesLeft(s).length) return 'citizens';
  if (thievesLeft(s).length >= othersLeft(s).length) return 'thieves';
  return null;
}

function deal(s) {
  const ps = shuffle(s.players);
  const thieves = ps.length >= 7 ? 2 : 1;
  const detective = s.settings.detective && ps.length >= 5;
  s.roles = {};
  ps.forEach((p, i) => {
    s.roles[p] = i < thieves ? 'thief' : detective && i === thieves ? 'detective' : 'citizen';
  });
  s.out = {};
  s.sent = {};
  s.day = 0;
  s.crime = null;
  s.frozen = null;
  s.check = null;
  s.speakers = [];
  s.spIdx = -1;
  s.accused = null;
  s.shown = false;
  s.win = null;
  s.log = [];
  s.phase = 'roles';
}

function partnersOf(s, p) {
  return everyone(s).filter((x) => x !== p && s.roles[x] === 'thief');
}

function roleLines(s, p) {
  const r = s.roles[p];
  if (r === 'thief') {
    const mates = partnersOf(s, p);
    return [
      ...(mates.length ? [`Your partner: ${mates.join(', ')}`] : []),
      'At night: send the teacher ONE name privately. That player will be frozen ❄️.',
      'In the day: invent a good alibi — and don’t get caught!',
    ];
  }
  if (r === 'detective') {
    return [
      'At night: send the teacher ONE name privately. The teacher will tell you if that player is a thief.',
      'In the day: help the citizens — but be careful, the thieves want to freeze you!',
    ];
  }
  return ['Listen to every alibi, ask questions and find the thieves!', 'At night: just wait quietly.'];
}

const roleText = (s, p) => `${ROLE[s.roles[p]].icon} Alibi — you are a ${ROLE[s.roles[p]].en.toUpperCase()}!\n${roleLines(s, p).join('\n')}`;

const roleCard = (s, p) => ({
  g: 'Alibi',
  e: ROLE[s.roles[p]].icon,
  h: 'Your secret role',
  t: ROLE[s.roles[p]].en,
  b: roleLines(s, p),
  c: meta.color,
});

const crimeLine = (c) => (c ? `Last night at ${c.time}, somebody stole ${c.item} from ${c.place}!` : '');

function rolesTable(s) {
  return `<ul class="list">${everyone(s)
    .map((p) => {
      const r = ROLE[s.roles[p]];
      const st = s.out[p] === 'frozen' ? '<span class="tag">❄️ заморожений</span>' : s.out[p] === 'voted' ? '<span class="tag">🗳 вигнали</span>' : '';
      return `<li><span class="grow"><b>${esc(p)}</b> <span class="tag ${s.roles[p] === 'thief' ? 'tag-bad' : s.roles[p] === 'detective' ? 'tag-accent' : ''}">${r.icon} ${r.ua}</span>${st}</span></li>`;
    })
    .join('')}</ul>`;
}

export default {
  version: 1,

  init() {
    return {
      settings: { detective: true, nightSec: 45, alibiSec: 30, discussSec: 120, voteSec: 45 },
      phase: 'setup',
      roles: {},
      out: {},
      sent: {},
      day: 0,
      crime: null,
      frozen: null,
      check: null,
      speakers: [],
      spIdx: -1,
      accused: null,
      shown: false,
      win: null,
      log: [],
    };
  },

  actions: {
    deal(s, d, ctx) {
      if (s.players.length < 4) {
        ctx.toast('Потрібно щонайменше 4 гравці — додай імена праворуч');
        return false;
      }
      deal(s);
    },
    copyRole(s, d, ctx) {
      ctx.copy(roleText(s, d.p), `роль для ${d.p}`);
      s.sent[d.p] = true;
    },
    linkRole(s, d, ctx) {
      ctx.copy(ctx.cardUrl(roleCard(s, d.p)), `посилання для ${d.p}`);
      s.sent[d.p] = true;
    },
    night(s, d, ctx) {
      s.day += 1;
      s.phase = 'night';
      s.frozen = null;
      s.check = null;
      s.accused = null;
      s.shown = false;
      s.crime = { item: pick(ITEMS), place: pick(PLACES), time: pick(TIMES) };
      ctx.startTimer(s.settings.nightSec);
    },
    newCrime(s) {
      s.crime = { item: pick(ITEMS), place: pick(PLACES), time: pick(TIMES) };
    },
    freeze(s, d) {
      s.frozen = s.frozen === d.p ? null : d.p;
    },
    freezeRandom(s) {
      const targets = othersLeft(s);
      s.frozen = targets.length ? pick(targets) : null;
    },
    check(s, d) {
      s.check = { p: d.p, thief: s.roles[d.p] === 'thief' };
    },
    copyCheck(s, d, ctx) {
      if (!s.check) return false;
      ctx.copy(`🔍 ${s.check.p} is ${s.check.thief ? 'a THIEF 🦹' : 'NOT a thief 🙂'}.`, 'відповідь детективу');
      return false;
    },
    morning(s, d, ctx) {
      ctx.stopTimer();
      if (s.frozen) s.out[s.frozen] = 'frozen';
      s.log.push(
        `Ніч ${s.day}: ${s.frozen ? `заморожено ${s.frozen}` : 'нікого не заморожено'}${s.check ? `; детектив перевірив ${s.check.p} (${s.check.thief ? 'злодій' : 'не злодій'})` : ''}`
      );
      s.win = winnerOf(s);
      s.phase = 'morning';
      ctx.sfx.ding();
    },
    alibi(s, d, ctx) {
      s.phase = 'alibi';
      s.speakers = shuffle(active(s));
      s.spIdx = 0;
      ctx.startTimer(s.settings.alibiSec);
    },
    nextSpeaker(s, d, ctx) {
      if (s.spIdx + 1 >= s.speakers.length) return false;
      s.spIdx += 1;
      ctx.startTimer(s.settings.alibiSec);
      ctx.sfx.pop();
    },
    discuss(s, d, ctx) {
      s.phase = 'discuss';
      ctx.startTimer(s.settings.discussSec);
    },
    vote(s, d, ctx) {
      s.phase = 'vote';
      ctx.startTimer(s.settings.voteSec);
    },
    accuse(s, d, ctx) {
      s.accused = d.p;
      s.shown = false;
      s.phase = 'verdict';
      ctx.stopTimer();
      ctx.sfx.drum();
    },
    nobody(s, d, ctx) {
      s.accused = null;
      s.shown = true;
      s.phase = 'verdict';
      s.log.push(`День ${s.day}: нікого не вигнали`);
      s.win = winnerOf(s);
      ctx.stopTimer();
    },
    showVerdict(s, d, ctx) {
      if (s.shown || !s.accused) return false;
      s.shown = true;
      s.out[s.accused] = 'voted';
      const thief = s.roles[s.accused] === 'thief';
      s.log.push(`День ${s.day}: вигнали ${s.accused} (${thief ? 'злодій' : 'не злодій'})`);
      s.win = winnerOf(s);
      if (thief) {
        ctx.party();
        ctx.sfx.fanfare();
      } else ctx.sfx.buzz();
    },
    end(s, d, ctx) {
      if (s.phase === 'end') return false;
      s.win = s.win || winnerOf(s) || 'citizens';
      for (const p of everyone(s)) {
        const isThief = s.roles[p] === 'thief';
        if (s.win === 'thieves' && isThief) ctx.addScore(p, 3);
        if (s.win === 'citizens' && !isThief) ctx.addScore(p, 2);
      }
      s.phase = 'end';
      ctx.stopTimer();
      ctx.party();
      ctx.sfx.fanfare();
    },
    again(s) {
      s.phase = 'setup';
      s.roles = {};
      s.out = {};
      s.log = [];
      s.win = null;
    },
  },

  console(s) {
    let body = '';
    const crime = s.crime
      ? `<p class="small muted">Злочин: ${esc(crimeLine(s.crime))}</p>`
      : '';
    const secretRoles = () => u.panel('Ролі — бачиш тільки ти', rolesTable(s), { cls: 'panel-secret' });
    const log = () => (s.log.length ? u.panel('Хід гри', `<ul class="list">${s.log.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`) : '');

    if (s.phase === 'setup') {
      const n = s.players.length;
      body += u.panel(
        'Налаштування',
        `${u.field('Детектив', u.checkBox('set.detective', s.settings.detective, 'додати роль детектива (якщо гравців 5 або більше)'))}
         ${u.field('Ніч', u.numberBox('set.nightSec', s.settings.nightSec, { min: 15, max: 120, step: 15, suffix: 'с' }))}
         ${u.field('Алібі одного гравця', u.numberBox('set.alibiSec', s.settings.alibiSec, { min: 15, max: 90, step: 5, suffix: 'с' }))}
         ${u.field('Обговорення', u.numberBox('set.discussSec', s.settings.discussSec, { min: 30, max: 300, step: 30, suffix: 'с' }))}
         ${u.field('Голосування', u.numberBox('set.voteSec', s.settings.voteSec, { min: 15, max: 120, step: 15, suffix: 'с' }))}
         <p class="small muted">Гравців: ${n}. Злодіїв: ${n >= 7 ? 2 : 1}${s.settings.detective && n >= 5 ? ', детектив: 1' : ''}. Потрібно щонайменше 4.</p>
         <div class="btn-row">${u.btn('🎭 Роздати ролі', 'deal', { cls: 'btn-primary btn-big' })}</div>`,
        {
          hint: 'Ніч — через приватні повідомлення: злодії пишуть тобі ім’я того, кого «заморозити», детектив — кого перевірити. Заморожені й вигнані не вибувають: вони стають детективами-привидами й далі ставлять запитання.',
        }
      );
    }

    if (s.phase === 'roles') {
      body += u.panel(
        'Розішли ролі',
        `<ul class="list">${everyone(s)
          .map((p) => {
            const r = ROLE[s.roles[p]];
            return `<li><span class="grow"><b>${esc(p)}</b> <span class="tag ${s.roles[p] === 'thief' ? 'tag-bad' : ''}">${r.icon} ${r.ua}</span>${
              s.sent[p] ? '<span class="tag tag-ok">✓ надіслано</span>' : ''
            }</span>${u.btn('📋 Копіювати', 'copyRole', { cls: 'btn-sm btn-accent', data: { p } })}${u.btn('🔗', 'linkRole', {
              cls: 'btn-sm',
              data: { p },
              title: 'Посилання-картка',
            })}</li>`;
          })
          .join('')}</ul>
         <div class="btn-row">${u.btn('🔄 Роздати заново', 'deal', { cls: 'btn-ghost btn-sm' })}</div>`,
        { hint: 'Кожному учню — його роль у приватне повідомлення в Zoom.' }
      );
      body += u.say('Check your private messages! Your role is a secret. 🤫');
      body += `<div class="btn-row">${u.btn('🌙 Ніч 1', 'night', { cls: 'btn-primary btn-big' })}</div>`;
    }

    if (s.phase === 'night') {
      const det = detectiveActive(s);
      body += u.say(
        `Night ${s.day}! Thieves: send me <b>ONE name</b> privately. ${det ? 'Detective: send me ONE name to check. ' : ''}Everybody else — wait quietly. 🤫`
      );
      body += u.panel(
        'Кого заморозили злодії?',
        `${u.playerButtons(othersLeft(s), 'freeze', {
          cls: 'btn-chip',
          mark: Object.fromEntries(othersLeft(s).map((p) => [p, p === s.frozen ? '❄️ ' : ''])),
        })}
         <div class="btn-row">${u.btn('🎲 Випадково', 'freezeRandom', { cls: 'btn-sm btn-ghost' })}</div>
         <p class="small muted" style="margin-top:8px">${s.frozen ? `Обрано: <b>${esc(s.frozen)}</b>. Натисни ще раз, щоб скасувати.` : 'Нікого не обрано — тоді вночі нікого не заморозять.'}</p>`,
        { hint: thievesLeft(s).length > 1 ? `Злодії: ${thievesLeft(s).map(esc).join(', ')} — мають домовитися між собою.` : `Злодій: ${esc(thievesLeft(s)[0] || '')}` }
      );
      if (det) {
        body += u.panel(
          `Кого перевіряє детектив (${esc(det)})?`,
          `${u.playerButtons(active(s).filter((p) => p !== det), 'check', { cls: 'btn-chip' })}
           ${
             s.check
               ? `<p style="margin-top:10px">Відповідь: <b>${esc(s.check.p)} ${s.check.thief ? 'is a THIEF 🦹' : 'is NOT a thief 🙂'}</b></p>
                  <div class="btn-row">${u.btn('📋 Копіювати відповідь детективу', 'copyCheck', { cls: 'btn-accent btn-sm' })}</div>`
               : ''
           }`
        );
      }
      body += u.panel('Ранкові новини', `<p>${esc(crimeLine(s.crime))}</p><div class="btn-row">${u.btn('🎲 Інший злочин', 'newCrime', { cls: 'btn-ghost btn-sm' })}</div>`);
      body += `<div class="btn-row">${u.btn('☀️ Ранок', 'morning', { cls: 'btn-primary btn-big' })}</div>`;
      body += secretRoles();
    }

    if (s.phase === 'morning') {
      body += u.say(
        `Good morning! ${esc(crimeLine(s.crime))} ${s.frozen ? `<b>${esc(s.frozen)}</b> was frozen by the thieves — now you are a ghost detective 👻.` : 'Nobody was frozen last night.'}`
      );
      body += s.win
        ? `<div class="btn-row">${u.btn('🏁 Кінець гри — показати результат', 'end', { cls: 'btn-primary btn-big' })}</div>`
        : `<div class="btn-row">${u.btn('🎙 Алібі', 'alibi', { cls: 'btn-primary btn-big' })}</div>`;
      body += secretRoles() + log();
    }

    if (s.phase === 'alibi') {
      const last = s.spIdx + 1 >= s.speakers.length;
      body += u.panel(
        `Алібі: ${esc(s.speakers[s.spIdx] || '')}`,
        `<ul class="list">${s.speakers
          .map((p, i) => `<li><span class="grow">${i < s.spIdx ? '✓ ' : i === s.spIdx ? '🎙 ' : ''}${esc(p)}</span>${s.roles[p] === 'thief' ? '<span class="tag tag-bad">🦹</span>' : ''}</li>`)
          .join('')}</ul>
         <div class="btn-row">${
           last ? u.btn('💬 Обговорення', 'discuss', { cls: 'btn-primary btn-big' }) : u.btn('Наступний ▶', 'nextSpeaker', { cls: 'btn-primary btn-big' })
         }</div>`,
        { hint: 'Кожен коротко розповідає, де був і що робив у час злочину. Решта слухає й запам’ятовує.' }
      );
      body += u.say(ALIBI_FRAMES.map((f) => `<i>${esc(fill(f, s))}</i>`).join(' · '));
      body += crime;
    }

    if (s.phase === 'discuss') {
      body += u.say(ASK_FRAMES.map((f) => `<i>${esc(fill(f, s))}</i>`).join(' · '));
      body += `<div class="btn-row">${u.btn('🗳 Голосування', 'vote', { cls: 'btn-primary btn-big' })}</div>`;
      body += secretRoles();
    }

    if (s.phase === 'vote') {
      body += u.say('Vote! Type <b>ONE name</b> in the chat. Ghosts can’t vote.');
      body += u.panel(
        'Кого обрала більшість?',
        `${u.playerButtons(active(s), 'accuse', { cls: 'btn-chip btn-warn' })}
         <div class="btn-row">${u.btn('Нічия — нікого не виганяємо', 'nobody', { cls: 'btn-ghost btn-sm' })}</div>`
      );
      body += secretRoles();
    }

    if (s.phase === 'verdict') {
      if (!s.shown) {
        body += u.panel(
          `Обрали: ${esc(s.accused)} — ${s.roles[s.accused] === 'thief' ? '🦹 злодій!' : '🙂 не злодій'}`,
          `<p>Учні поки бачать «${esc(s.accused)} was… 🥁».</p><div class="btn-row">${u.btn('🥁 Відкрити', 'showVerdict', { cls: 'btn-primary btn-big' })}</div>`
        );
      } else {
        body += u.panel(
          s.win ? (s.win === 'citizens' ? 'Усіх злодіїв спіймано!' : 'Злодіїв стільки ж, скільки інших — злодії перемогли') : `День ${s.day} завершено`,
          `<div class="btn-row">${
            s.win
              ? u.btn('🏁 Кінець гри', 'end', { cls: 'btn-primary btn-big' })
              : u.btn(`🌙 Ніч ${s.day + 1}`, 'night', { cls: 'btn-primary btn-big' })
          }</div>`
        );
      }
      body += secretRoles() + log();
    }

    if (s.phase === 'end') {
      body += u.panel(
        s.win === 'thieves' ? '🦹 Перемогли злодії (+3 кожному злодію)' : '🙂 Перемогли мешканці (+2 кожному, хто не злодій)',
        `${rolesTable(s)}<div class="btn-row">${u.btn('↺ Нова гра', 'again', { cls: 'btn-primary' })}</div>`
      );
      body += log();
    }

    return u.steps(PHASES, s.phase) + body;
  },

  screen(s, now) {
    const crimeChip = s.crime ? u.chip(`🕵️ ${esc(s.crime.item)} · ${esc(s.crime.place)} · ${esc(s.crime.time)}`) : '';
    const ghostLine = ghosts(s).length
      ? `<div class="s-hint" style="margin-top:12px">👻 Ghost detectives: <b>${ghosts(s).map(esc).join(', ')}</b> — you can’t vote, but you can ask questions!</div>`
      : '';

    if (s.phase === 'setup') {
      return u.rules(meta, [
        'Everybody gets a secret role: 🦹 <b>thief</b>, 🔍 <b>detective</b> or 🙂 <b>citizen</b>.',
        '🌙 Night: the thieves secretly <b>freeze</b> ❄️ one player.',
        '☀️ Day: something has been stolen! Everybody gives an alibi: <i>“At 9:15 I was …ing …”</i>',
        'Ask questions, find the lies and vote. Frozen players become 👻 <b>ghost detectives</b>.',
      ]);
    }

    if (s.phase === 'roles') {
      return `<div class="s-center">
        <div class="big-icon">🎭</div>
        <div class="s-title">Check your private messages!</div>
        <div class="s-sub">Your role is a secret 🤫</div>
        <div class="s-footer" style="justify-content:center">${everyone(s)
          .map((p) => u.chip(`${s.sent[p] ? '✓ ' : ''}${esc(p)}`, s.sent[p] ? 'chip-ok' : 'chip-dim'))
          .join('')}</div>
      </div>`;
    }

    if (s.phase === 'night') {
      return `<div class="s-center" style="background:radial-gradient(600px 400px at 50% 40%, rgba(80,70,200,.35), transparent 70%)">
        <div class="big-icon">🌙</div>
        <div class="s-title xl">Night ${s.day}</div>
        <div class="s-sub">🦹 Thieves: send the teacher <b class="hl">ONE name</b> privately.</div>
        ${detectiveActive(s) ? '<div class="s-sub">🔍 Detective: send the teacher ONE name to check.</div>' : ''}
        <div class="s-hint">Everybody else: wait quietly… 🤫</div>
        ${u.timerPill(s, now)}
      </div>`;
    }

    if (s.phase === 'morning') {
      return `<div class="s-top"><span class="s-label">☀️ Day ${s.day} · Breaking news</span></div>
        <div class="s-center" style="justify-content:flex-start;padding-top:20px">
          <div class="card card-accent pop" data-key="news-${s.day}" style="max-width:1100px"><div class="prompt md">🚨 ${esc(crimeLine(s.crime))}</div></div>
          <div class="s-title" style="font-size:46px;margin-top:10px">${
            s.frozen ? `❄️ <span class="name">${esc(s.frozen)}</span> was frozen by the thieves!` : '😮 Nobody was frozen last night!'
          }</div>
          ${s.frozen ? `<div class="s-sub">${esc(s.frozen)} is now a 👻 ghost detective: no vote, but you can still ask questions.</div>` : ''}
          ${s.win === 'thieves' ? '<div class="s-title" style="font-size:44px">…and the thieves have taken over the school! 🦹</div>' : ''}
        </div>`;
    }

    if (s.phase === 'alibi') {
      const sp = s.speakers[s.spIdx];
      return `<div class="s-top"><span class="s-label">Day ${s.day} · Alibi ${s.spIdx + 1} / ${s.speakers.length}</span><span class="grow"></span>${crimeChip}</div>
        <div class="s-body"><div class="s-main">
          <div class="s-sub">🎙 Your alibi, please:</div>
          <div class="s-title xl" style="margin:6px 0 18px"><span class="name">${esc(sp || '')}</span></div>
          <div class="s-sub" style="margin-bottom:14px">Where were you at <b class="hl">${esc(s.crime?.time || '')}</b>? What were you doing?</div>
          <div class="s-footer">${ALIBI_FRAMES.map((f) => u.chip(esc(fill(f, s)))).join('')}</div>
        </div><div class="s-side">${u.timerRing(s, now)}</div></div>`;
    }

    if (s.phase === 'discuss') {
      return `<div class="s-top"><span class="s-label">Day ${s.day} · Discussion</span><span class="grow"></span>${crimeChip}</div>
        <div class="s-body"><div class="s-main">
          <div class="s-title">💬 Who is lying?</div>
          <div class="s-footer" style="margin:22px 0 6px">${ASK_FRAMES.map((f) => u.chip(esc(fill(f, s)))).join('')}</div>
          ${ghostLine}
        </div><div class="s-side">${u.timerRing(s, now)}</div></div>`;
    }

    if (s.phase === 'vote') {
      return `<div class="s-top"><span class="s-label">Day ${s.day} · Vote</span><span class="grow"></span>${crimeChip}</div>
        <div class="s-body"><div class="s-main">
          <div class="s-title">🗳 Who is a thief?</div>
          <div class="s-sub" style="margin:14px 0 20px">Type <b class="hl">ONE name</b> in the chat.</div>
          <div class="s-footer">${active(s).map((p) => u.chip(esc(p))).join('')}</div>
          ${ghostLine}
        </div><div class="s-side">${u.timerRing(s, now)}</div></div>`;
    }

    if (s.phase === 'verdict') {
      if (!s.accused) {
        return `<div class="s-center"><div class="big-icon">🤷</div><div class="s-title">Nobody was caught today.</div><div class="s-sub">The thieves are still here… 🦹</div></div>`;
      }
      if (!s.shown) {
        return `<div class="s-center"><div class="big-icon">🥁</div><div class="s-title xl"><span class="name">${esc(s.accused)}</span> was…</div></div>`;
      }
      const thief = s.roles[s.accused] === 'thief';
      return `<div class="s-center">
        <div class="big-icon pop" data-key="v-${s.day}">${thief ? '🦹' : '🙂'}</div>
        <div class="s-title">${thief ? `Yes! <span class="name">${esc(s.accused)}</span> was a THIEF!` : `Oh no! <span class="name">${esc(s.accused)}</span> was NOT a thief.`}</div>
        <div class="s-sub">${esc(s.accused)} is now a 👻 ghost detective.</div>
        <div class="s-footer" style="justify-content:center">${u.chip(`🙂 Players left: ${active(s).length}`)}${u.chip(`🦹 Thieves left: ${thievesLeft(s).length}`, 'chip-bad')}</div>
      </div>`;
    }

    if (s.phase === 'end') {
      const statusOf = (p) => (s.out[p] === 'frozen' ? ' ❄️' : s.out[p] === 'voted' ? ' 🗳' : '');
      return `<div class="s-center">
        <div class="s-title">${s.win === 'thieves' ? '🦹 The thieves win!' : '🏆 The citizens win!'}</div>
        <div class="wgrid" style="width:100%;max-width:1100px;margin-top:10px">${everyone(s)
          .map(
            (p) => `<div class="wcell ${s.roles[p] === 'thief' ? 'is-secret' : ''}"><span class="wemoji">${ROLE[s.roles[p]].icon}</span><div><b>${esc(p)}</b>${statusOf(p)}<small>${
              ROLE[s.roles[p]].en
            }</small></div></div>`
          )
          .join('')}</div>
        ${s.showScores ? `<div style="margin-top:10px">${u.scoreList(s, { max: 3, title: 'Top score' })}</div>` : ''}
      </div>`;
    }

    return u.waiting(meta);
  },
};
