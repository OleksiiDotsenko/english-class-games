// The shared screen: shows whatever the console sends. Students see only this window.
import * as core from './core.js';
import * as ui from './ui.js';
import { byId } from '../games/registry.js';

const stage = document.getElementById('stage');
const gid = new URLSearchParams(location.search).get('g');
const meta = byId(gid);

if (!meta) {
  stage.innerHTML = '<div class="intro"><h1 class="intro-title">Game not found</h1></div>';
  throw new Error('Unknown game');
}

// The window title is what the teacher picks in Zoom → Share.
document.title = `🖥 ЕКРАН — ${meta.title}`;
document.documentElement.style.setProperty('--accent', meta.color);

const mod = (await import(`../games/${gid}/game.js`)).default;
let state = core.loadState(gid);
if (state && (state.v !== mod.version || state.game !== gid)) state = null;

const channel = core.openChannel(gid, (m) => {
  if (!m || m.type !== 'state' || !m.state || m.state.game !== gid) return;
  if (state && m.state.rev < state.rev) return;
  state = m.state;
  draw();
});

function draw() {
  const now = Date.now();
  let inner;
  try {
    inner = state ? mod.screen(state, now) : ui.waiting(meta);
  } catch (err) {
    console.error(err);
    inner = ui.waiting(meta);
  }
  core.patch(
    stage,
    `<div class="s-root">${inner}${state ? ui.flash(state, now) + ui.confetti(state, now) : ''}
      <div class="s-brand">${meta.emoji} ${core.esc(meta.title)}</div></div>`
  );
}

// Fixed 1280×720 stage, scaled to the window — the layout looks the same at any size.
function fit() {
  const s = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
  stage.style.transform = `translate(-50%, -50%) scale(${s})`;
}

window.addEventListener('resize', fit);
fit();
draw();
channel.post({ type: 'hello' });
setInterval(() => channel.post({ type: 'ping' }), 2000);
setInterval(draw, 200);
