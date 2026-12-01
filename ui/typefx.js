// Typewriter effect with key-click sound for the retro scheme ("Retro terminal" chat theme and the "Retro" alert style).
// Ported from the AnroxComputer site (terminal-fx.js / console/sound.js): the rest of the text stays in place but
// invisible, so the plate keeps its final size while it is typed; a block caret follows the text; every frame
// that prints something plays a short synthesised click (band-passed noise, never more than ~22 a second).

const TYPE_TICK_GAP = 0.045; // seconds between clicks at most
const TYPE_TICK_GAIN = 0.27; // at 100% volume; the site's console uses 0.16 at its default level
const TYPE_MAX_MS = 6000; // a very long message never takes longer than this
const TYPE_SKIP = 'canvas, .fx-caret, .fx-hidden';

let typeAudio = null;
let typeTickBuffer = null;
let typeLastTick = 0;

function typeSoundAllowed() {
  return S.tfxSnd && S.tfxVol > 0 && (!OBS || S.tfxObs);
}

function typeTick() {
  if (!typeSoundAllowed()) return;
  try {
    typeAudio = typeAudio || new (window.AudioContext || window.webkitAudioContext)();
    if (typeAudio.state === 'suspended') typeAudio.resume();
    if (typeAudio.state !== 'running') return;
    const now = typeAudio.currentTime;
    if (now - typeLastTick < TYPE_TICK_GAP) return;
    typeLastTick = now;

    if (!typeTickBuffer) {
      const length = Math.floor(typeAudio.sampleRate * 0.012);
      typeTickBuffer = typeAudio.createBuffer(1, length, typeAudio.sampleRate);
      const data = typeTickBuffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2;
    }
    const source = typeAudio.createBufferSource();
    source.buffer = typeTickBuffer;
    source.playbackRate.value = 0.85 + Math.random() * 0.4;
    const filter = typeAudio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800 + Math.random() * 900;
    const gain = typeAudio.createGain();
    gain.gain.value = TYPE_TICK_GAIN * (S.tfxVol / 100);
    source.connect(filter).connect(gain).connect(typeAudio.destination);
    source.start(now);
  } catch {}
}

// Text nodes and images (emotes) in reading order; an image counts as one character.
function collectTypeUnits(root) {
  const units = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      if (node.matches(TYPE_SKIP)) continue;
      if (node.tagName === 'IMG') units.push({ image: node, length: 1 });
      continue;
    }
    if (!node.nodeValue || node.parentElement.closest(TYPE_SKIP)) continue;
    units.push({ node, length: Array.from(node.nodeValue).length });
  }
  return units;
}

// Types the element's text in place. Returns nothing; stops by itself if the element leaves the page.
function typeOut(element) {
  if (!S.tfx) return;
  const units = collectTypeUnits(element);
  const total = units.reduce((sum, unit) => sum + unit.length, 0);
  if (!total) return;

  for (const unit of units) {
    if (unit.image) {
      unit.image.style.visibility = 'hidden';
      continue;
    }
    unit.chars = Array.from(unit.node.nodeValue);
    unit.shown = document.createTextNode('');
    unit.hidden = createEl('span', 'fx-hidden');
    unit.hidden.textContent = unit.node.nodeValue;
    unit.node.replaceWith(unit.shown, unit.hidden);
  }

  const caret = createEl('span', 'fx-caret', '█');
  const perChar = Math.min(1000 / Math.max(1, S.tfxSpeed), TYPE_MAX_MS / total);
  const started = performance.now();
  let typed = 0;

  const finish = () => {
    for (const unit of units) {
      if (unit.image) unit.image.style.visibility = '';
      else if (unit.shown.isConnected) {
        unit.shown.replaceWith(unit.node);
        unit.hidden.remove();
      }
    }
    caret.remove();
  };

  const step = () => {
    if (!element.isConnected) return;
    const target = Math.min(total, Math.floor((performance.now() - started) / perChar) + 1);
    if (target > typed) {
      typed = target;
      let left = typed;
      let caretAfter = null;
      for (const unit of units) {
        const take = Math.min(unit.length, Math.max(0, left));
        left -= unit.length;
        if (unit.image) {
          unit.image.style.visibility = take ? '' : 'hidden';
          if (take) caretAfter = unit.image;
        } else {
          unit.shown.nodeValue = unit.chars.slice(0, take).join('');
          unit.hidden.textContent = unit.chars.slice(take).join('');
          if (take) caretAfter = unit.shown;
        }
      }
      if (caretAfter) caretAfter.after(caret);
      typeTick();
    }
    if (typed >= total) {
      // keep the caret blinking for a moment, like a terminal waiting for input
      setTimeout(finish, 450);
      return;
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// The retro scheme: the "Retro terminal" chat theme, and the "Retro" alert style (or "chat theme" style in that theme).
const retroChat = () => S.theme === 'term';
const retroAlert = (style = S.astyle) => style === 'retro' || (style === 'theme' && S.theme === 'term');
