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
// Characters from StarHorizon: the SS14 clown (Tippy) and the Frontier cat (NFTippy, meows instead of footsteps).
const TIPPY_CHARACTERS = {
  clown: { art: 'tippy/', steps: ['tippy/clownstep1.ogg', 'tippy/clownstep2.ogg'] },
  cat: { art: 'tippy/cat/', steps: ['tippy/cat/cat_meow.ogg'] }
};
const tippyCharacter = (name) => TIPPY_CHARACTERS[name] || TIPPY_CHARACTERS.clown;
const CUSTOM_SOUND_LIMIT = 3000; // a viewer's step sound is cut after 3 s so long files do not pile up
let tippyMediaBase = 'tippy-media/'; // where custom Tippy pictures/sounds are served from (set by startTippyPage)
const tippyMediaUrl = (name) => (name ? `${tippyMediaBase}${encodeURIComponent(name)}` : '');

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
// Length of the matched command (e.g. "!типпи"), or 0 when the message does not start with one of `commands`.
function commandLength(text, commands) {
  const lower = text.toLowerCase();
  for (const command of splitList(commands || '')) {
    if (lower === command || lower.startsWith(`${command} `)) return Array.from(command).length;
  }
  return 0;
}

const tippyCommandLength = (text) => commandLength(text, S.tp_cmd);
const customCooldowns = { last: 0, users: new Map() };
const IMAGE_LINK = /\.(png|gif|webp|jpe?g)(\?|#|$)/i;
const SOUND_LINK = /\.(mp3|ogg|wav|m4a)(\?|#|$)/i;

// Rights and pauses shared by both commands; the streamer and moderators are never paused.
function tippyAllowed(prefix, cooldowns, login, role) {
  if (!(S[`${prefix}_r_all`] || S[`${prefix}_r_${role}`])) return false;
  const now = Date.now();
  if (role === 'bc' || role === 'mod') return true;
  if (now - cooldowns.last < S[`${prefix}_cd`] * 1000) return false;
  return now - (cooldowns.users.get(login) || 0) >= S[`${prefix}_ucd`] * 1000;
}

function tippyBody(text, length, emotes, max) {
  const chars = Array.from(text);
  let start = length;
  while (start < chars.length && /\s/.test(chars[start])) start += 1;
  let body = chars.slice(start);
  const cut = body.length > max;
  if (cut) body = body.slice(0, max);
  const message = body.join('');
  const segments = messageSegments(message, emotes, start);
  if (cut) segments.push({ t: '…' });
  return { message, segments, start };
}

// "!кастомтиппи-стоп / -выкл / -вкл" (and -stop / -off / -on) for the streamer and moderators.
function customTippyModeration(lower, role) {
  const base = splitList(S.tpc_cmd || '')[0];
  if (!base || !lower.startsWith(`${base}-`)) return false;
  if (role !== 'bc' && role !== 'mod') return true;
  const action = lower.slice(base.length + 1).trim();
  if (['стоп', 'stop'].includes(action)) api.tippyControl('stop');
  else if (['выкл', 'off'].includes(action)) {
    S.tpc_on = false;
    save();
    api.tippyControl('stop');
  } else if (['вкл', 'on'].includes(action)) {
    S.tpc_on = true;
    save();
  }
  return true;
}

// Leading links of a custom Tippy message: up to one picture and one sound, in any order.
function customTippyLinks(message) {
  const words = message.split(/(\s+)/);
  let imageUrl = '';
  let soundUrl = '';
  let used = 0;
  for (let index = 0; index < words.length && (!imageUrl || !soundUrl); index += 1) {
    const word = words[index];
    if (!word.trim()) {
      used += word.length;
      continue;
    }
    if (!/^https?:\/\/\S+$/i.test(word)) break;
    if (SOUND_LINK.test(word) && !soundUrl) soundUrl = word;
    else if (!imageUrl && !SOUND_LINK.test(word)) imageUrl = word;
    else if (!soundUrl) soundUrl = word;
    else break;
    used += word.length;
  }
  return { imageUrl, soundUrl, used };
}

function handleTippyCommand(login, name, text, tags) {
  if (!OVERLAY || !api.tippy) return;
  const role = tippyRole(tags);
  const lower = text.toLowerCase();
  if (customTippyModeration(lower, role)) return;

  const customLength = commandLength(text, S.tpc_cmd);
  if (customLength) {
    if (!S.tpc_on || splitList(S.tpc_ban || '').map((item) => item.replace(/^@/, '')).includes(login)) return;
    if (!tippyAllowed('tpc', customCooldowns, login, role)) return;
    const raw = tippyBody(text, customLength, '', 2000).message;
    const links = customTippyLinks(raw);
    if (!links.imageUrl && !links.soundUrl) return;
    const restStart = customLength + (Array.from(text).length - customLength - Array.from(raw).length) + Array.from(raw.slice(0, links.used)).length;
    const { message, segments } = tippyBody(text, restStart, tags.emotes, S.tp_max);
    const now = Date.now();
    customCooldowns.last = now;
    customCooldowns.users.set(login, now);
    api.tippyCustom({ user: name, login, text: message, segments, imageUrl: links.imageUrl, soundUrl: links.soundUrl });
    return;
  }

  const length = tippyCommandLength(text);
  if (!length || !tippyAllowed('tp', tippyCooldowns, login, role)) return;
  const { message, segments } = tippyBody(text, length, tags.emotes, S.tp_max);
  if (!message) return;
  const now = Date.now();
  tippyCooldowns.last = now;
  tippyCooldowns.users.set(login, now);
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

    this.character = tippyCharacter(S.tp_char);
    this.tick = this.tick.bind(this);
  }

  enqueue(tip) {
    if (!tip || !(tip.text || (tip.segments && tip.segments.length) || tip.image || tip.sound)) return;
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
    this.bubbleEmpty = !(tip.text || (tip.segments && tip.segments.length) || (this.showNick() && tip.user));
    // custom Tippy: the viewer's picture replaces the clown in every pose; their sound replaces the footsteps
    // (like the game's FootstepModifier: NFTippy meows on every step)
    this.character = tippyCharacter(tip.character || S.tp_char);
    this.customImage = tippyMediaUrl(tip.image);
    this.customSound = tippyMediaUrl(tip.sound);
    this.sprite.classList.toggle('custom', Boolean(this.customImage));
    this.sprite.style.width = this.customImage ? `${S.tpc_size}px` : '';
    this.sprite.style.height = this.customImage ? `${S.tpc_size}px` : '';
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
      this.bubble.hidden = this.bubbleEmpty;
    } else if (state === 'hiding') {
      this.remaining = TIPPY_SLIDE_TIME;
      this.setSprite('right');
      this.bubble.hidden = true;
    }
  }

  stopCustomSound() {
    clearTimeout(this.customAudioTimer);
    if (this.customAudio) {
      this.customAudio.pause();
      this.customAudio = null;
    }
  }

  setSprite(name) {
    const src = this.customImage || `${this.character.art}${name}.png`;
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
    const steps = this.character.steps;
    const src = this.customSound || steps[Math.floor(Math.random() * steps.length)];
    const audio = new Audio(src);
    audio.volume = Math.min(1, volume * TIPPY_STEP_GAIN);
    audio.preservesPitch = false;
    audio.playbackRate = 0.9 + Math.random() * 0.2; // the game's 0.1 pitch variation
    audio.play().catch(() => {});
    if (this.customSound) {
      // a viewer's file may be long: one step sound at a time, each cut after a few seconds
      this.stopCustomSound();
      this.customAudio = audio;
      this.customAudioTimer = setTimeout(() => this.stopCustomSound(), CUSTOM_SOUND_LIMIT);
    }
  }

  clear() {
    this.stopCustomSound();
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
  // app window: the cache folder as a file URL; OBS: the local server's /tippy-media/
  if (OBS) tippyMediaBase = '/tippy-media/';
  else if (api.tippyMediaBase) api.tippyMediaBase().then((base) => (tippyMediaBase = base));
  if (api.onTippy) api.onTippy((tip) => stage.enqueue(tip));
  if (api.onTippyControl) {
    api.onTippyControl((command) => {
      if (command === 'stop') stage.clear();
    });
  }
  return stage;
}
