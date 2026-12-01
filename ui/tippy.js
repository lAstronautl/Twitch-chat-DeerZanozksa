// Tippy, the clown from StarHorizon / Space Station 14 (Content.Client/Tips/TippyUIController.cs):
// waddles in from the right edge (centred vertically), says a viewer's message in a paper bubble, waddles out.
// Viewers call it with a chat command; tips are shown one at a time, in order.

const TIPPY_PADDING = 50; // px between Tippy and the screen edge while it speaks
const TIPPY_ROTATION = 10; // degrees of the waddle tilt
const TIPPY_SLIDE_TIME = 3; // seconds to walk in / out
const TIPPY_WADDLE_INTERVAL = 0.5; // seconds per step
const TIPPY_QUEUE_LIMIT = 10;
const TIPPY_STEP_GAIN = 0.45; // the game plays steps 7 dB quieter
const TIPPY_ART = 'tippy/';

const tippyWordCount = (text) => String(text).trim().split(/\s+/).filter(Boolean).length;
// same formula as the game: 3 s + one second per three words (capped so a wall of text cannot block the queue)
const tippySpeakTime = (text) => Math.min(30, 3 + tippyWordCount(text) / 3);

/* ---------- the chat command (runs only in the app's chat overlay window) ---------- */

const tippyCooldowns = { last: 0, users: new Map() };

function tippyRole(tags) {
  const badges = tags.badges || '';
  if (/broadcaster/.test(badges)) return 'bc';
  if (tags.mod === '1' || /moderator/.test(badges)) return 'mod';
  if (/vip/.test(badges)) return 'vip';
  if (/subscriber|founder/.test(badges)) return 'sub';
  return 'all';
}

// Length of the matched command (e.g. "!типпи"), or 0 when the message is not a Tippy command.
function tippyCommandLength(text) {
  const lower = text.toLowerCase();
  for (const command of splitList(S.tp_cmd || '')) {
    if (lower === command || lower.startsWith(`${command} `)) return Array.from(command).length;
  }
  return 0;
}

function handleTippyCommand(login, name, text, tags) {
  if (!OVERLAY || !api.tippy) return;
  const commandLength = tippyCommandLength(text);
  if (!commandLength) return;

  const role = tippyRole(tags);
  if (!(S.tp_r_all || S[`tp_r_${role}`])) return;

  // the streamer and moderators are never held back by the pauses
  const now = Date.now();
  if (role !== 'bc' && role !== 'mod') {
    if (now - tippyCooldowns.last < S.tp_cd * 1000) return;
    if (now - (tippyCooldowns.users.get(login) || 0) < S.tp_ucd * 1000) return;
  }

  const chars = Array.from(text);
  let start = commandLength;
  while (start < chars.length && /\s/.test(chars[start])) start += 1;
  let body = chars.slice(start);
  if (!body.length) return;
  const cut = body.length > S.tp_max;
  if (cut) body = body.slice(0, S.tp_max);
  const message = body.join('');

  tippyCooldowns.last = now;
  tippyCooldowns.users.set(login, now);
  const segments = messageSegments(message, tags.emotes, start);
  if (cut) segments.push({ t: '…' });
  api.tippy({ user: name, text: message, segments });
}

/* ---------- the stage: Tippy walking on screen ---------- */

class TippyStage {
  constructor(root, { sound = true, scale = 1, volume = null, nick = null } = {}) {
    this.root = root;
    this.sound = sound;
    this.scale = scale;
    // where volume / name display come from: the Tippy tab by default, the alert settings for alert Tippy
    this.volume = volume || (() => (S.tp_snd ? S.tp_vol / 100 : 0));
    this.showNick = nick || (() => S.tp_nick);
    this.queue = [];
    this.state = 'hidden';
    this.frame = 0;

    this.actor = createEl('div', 'tp-actor');
    this.bubble = createEl('div', 'tp-bubble');
    this.nick = createEl('div', 'tp-nick');
    this.text = createEl('div', 'tp-text');
    this.bubble.append(this.nick, this.text);
    this.sprite = createEl('img', 'tp-sprite');
    this.sprite.alt = '';
    this.sprite.draggable = false;
    this.actor.append(this.bubble, this.sprite);
    this.actor.hidden = true;
    this.root.append(this.actor);

    this.steps = [1, 2].map((index) => `${TIPPY_ART}clownstep${index}.ogg`);
    this.tick = this.tick.bind(this);
  }

  enqueue(tip) {
    if (!tip || !(tip.text || (tip.segments && tip.segments.length))) return;
    if (this.queue.length >= TIPPY_QUEUE_LIMIT) return;
    this.queue.push(tip);
    if (this.state === 'hidden') this.next();
  }

  next() {
    const tip = this.queue.shift();
    if (!tip) {
      this.state = 'hidden';
      this.actor.hidden = true;
      return;
    }
    this.nick.textContent = tip.user || '';
    this.nick.hidden = !(this.showNick() && tip.user);
    this.text.textContent = '';
    if (tip.segments && tip.segments.length) appendSegments(this.text, tip.segments);
    else this.text.textContent = tip.text || '';
    this.speakTime = tip.speakTime || tippySpeakTime(tip.text || this.text.textContent);
    this.enter('revealing');
    this.actor.hidden = false;
    this.last = performance.now();
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(this.tick);
  }

  enter(state) {
    this.state = state;
    this.lastStep = -1;
    if (state === 'revealing') {
      this.remaining = TIPPY_SLIDE_TIME;
      this.rotation = 0;
      this.setSprite('left');
      this.bubble.hidden = true;
    } else if (state === 'speaking') {
      this.remaining = this.speakTime;
      this.rotation = 0;
      this.setSprite('down');
      this.bubble.hidden = false;
    } else if (state === 'hiding') {
      this.remaining = TIPPY_SLIDE_TIME;
      this.setSprite('right');
      this.bubble.hidden = true;
    }
  }

  setSprite(name) {
    const src = `${TIPPY_ART}${name}.png`;
    if (!this.sprite.src.endsWith(src)) this.sprite.src = src;
  }

  tick(now) {
    const delta = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.remaining -= delta;
    if (this.remaining <= 0) {
      if (this.state === 'revealing') this.enter('speaking');
      else if (this.state === 'speaking') this.enter('hiding');
      else {
        this.next();
        return;
      }
    }
    this.place();
    this.frame = requestAnimationFrame(this.tick);
  }

  place() {
    const width = this.root.clientWidth;
    const height = this.root.clientHeight;
    const actorWidth = this.actor.offsetWidth * this.scale;
    const actorHeight = this.actor.offsetHeight * this.scale;
    let offset = 1;
    if (this.state === 'revealing') offset = Math.min(1, Math.max(0, 1 - this.remaining / TIPPY_SLIDE_TIME));
    if (this.state === 'hiding') offset = Math.min(1, Math.max(0, this.remaining / TIPPY_SLIDE_TIME));

    let x = width - offset * (actorWidth + TIPPY_PADDING);
    if (this.state === 'revealing' || this.state === 'hiding') {
      // walks in steps, tilting left and right with a footstep on each one
      const steps = Math.ceil(TIPPY_SLIDE_TIME / TIPPY_WADDLE_INTERVAL);
      const step = Math.floor(steps * offset);
      x = width - ((actorWidth + TIPPY_PADDING) / steps) * step;
      if (step !== this.lastStep) {
        if (this.lastStep !== -1 || this.state === 'revealing') {
          this.rotation = this.rotation > 0 ? -TIPPY_ROTATION : TIPPY_ROTATION;
          this.footstep();
        }
        this.lastStep = step;
      }
    }
    const y = (height - actorHeight) / 2;
    this.actor.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) scale(${this.scale})`;
    this.sprite.style.transform = `rotate(${this.rotation}deg)`;
  }

  footstep() {
    const volume = this.volume();
    if (!this.sound || volume <= 0) return;
    const audio = new Audio(this.steps[Math.floor(Math.random() * this.steps.length)]);
    audio.volume = Math.min(1, volume * TIPPY_STEP_GAIN);
    audio.preservesPitch = false;
    audio.playbackRate = 0.9 + Math.random() * 0.2; // the game's 0.1 pitch variation
    audio.play().catch(() => {});
  }

  clear() {
    this.queue = [];
    cancelAnimationFrame(this.frame);
    this.state = 'hidden';
    this.actor.hidden = true;
  }
}

function startTippyPage() {
  const root = createEl('div', 'tp-stage');
  document.body.append(root);
  const stage = new TippyStage(root);
  if (api.onTippy) api.onTippy((tip) => stage.enqueue(tip));
  return stage;
}
