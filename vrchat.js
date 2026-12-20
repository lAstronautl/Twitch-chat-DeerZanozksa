// VRChat chatbox over OSC: Twitch chat lines and alerts appear in the chatbox above the avatar.
// VRChat listens on UDP 127.0.0.1:9000 (Action Menu → Options → OSC → Enabled).
// The chatbox holds one text of up to 144 characters and 9 lines, and VRChat mutes chatboxes that update too often,
// so updates are throttled: each one shows the newest chat lines that fit, an alert is shown alone for a while.
const dgram = require('dgram');

const CHATBOX_LIMIT = 144;
const CHATBOX_LINES = 9;
const MIN_INTERVAL = 1500; // ms, below this VRChat starts dropping chatbox updates
const ALERT_HOLD = 6000; // ms an alert stays alone in the chatbox

// OSC strings: UTF-8, null-terminated, padded to a multiple of 4 bytes.
function oscString(text) {
  const bytes = Buffer.from(`${text}\0`, 'utf8');
  const padded = Buffer.alloc(Math.ceil(bytes.length / 4) * 4);
  bytes.copy(padded);
  return padded;
}

// /chatbox/input s T|F T|F — text, send immediately (skip the keyboard), play the notification sound.
function chatboxPacket(text, notify) {
  return Buffer.concat([oscString('/chatbox/input'), oscString(`,sT${notify ? 'T' : 'F'}`), oscString(text)]);
}

// Cut to the chatbox limit by characters (not UTF-16 units, so emoji are not split).
function clip(text, limit = CHATBOX_LIMIT) {
  const chars = Array.from(String(text).replace(/\s+/g, ' ').trim());
  return chars.length <= limit ? chars.join('') : `${chars.slice(0, limit - 1).join('')}…`;
}

// Newest lines that fit the chatbox, oldest first.
function composeLines(lines, maxLines) {
  const picked = [];
  let length = 0;
  for (let index = lines.length - 1; index >= 0 && picked.length < Math.min(maxLines, CHATBOX_LINES); index -= 1) {
    const line = clip(lines[index]);
    const extra = Array.from(line).length + (picked.length ? 1 : 0); // +1 for the line break
    if (picked.length && length + extra > CHATBOX_LIMIT) break;
    picked.unshift(line);
    length += extra;
  }
  return picked.join('\n');
}

function createVrcBridge({ log, getConfig }) {
  let socket = null;
  let lines = [];
  let alertText = '';
  let alertUntil = 0;
  let lastSent = '';
  let lastSentAt = 0;
  let timer = null;
  let state = { ok: true, text: '', sentAt: 0, error: '' };
  let onState = () => {};

  const settings = () => {
    const config = getConfig() || {};
    return {
      on: Boolean(config.vrc_on),
      host: String(config.vrc_host || '127.0.0.1').trim() || '127.0.0.1',
      port: Math.min(65535, Math.max(1, Number(config.vrc_port) || 9000)),
      lines: Math.min(CHATBOX_LINES, Math.max(1, Number(config.vrc_lines) || 3)),
      interval: Math.max(MIN_INTERVAL, (Number(config.vrc_int) || 2) * 1000),
      notify: Boolean(config.vrc_sfx)
    };
  };

  function ensureSocket() {
    if (socket) return socket;
    socket = dgram.createSocket('udp4');
    socket.on('error', (error) => {
      log(error);
      setState({ ok: false, error: String(error.message || error) });
      try {
        socket.close();
      } catch {}
      socket = null;
    });
    socket.unref();
    return socket;
  }

  function setState(patch) {
    state = { ...state, ...patch };
    onState(state);
  }

  function send(text, notify = false) {
    const { host, port } = settings();
    const packet = chatboxPacket(text, notify);
    ensureSocket().send(packet, port, host, (error) => {
      if (error) {
        log(error);
        setState({ ok: false, error: String(error.message || error) });
      } else {
        setState({ ok: true, error: '', text, sentAt: Date.now() });
      }
    });
    lastSent = text;
    lastSentAt = Date.now();
  }

  function currentText() {
    const now = Date.now();
    if (alertText && now < alertUntil) return alertText;
    alertText = '';
    return composeLines(lines, settings().lines);
  }

  // Sends the current text now if the throttle allows, otherwise once it does.
  function schedule(notify = false) {
    const config = settings();
    if (!config.on) return;
    clearTimeout(timer);
    const wait = Math.max(0, lastSentAt + config.interval - Date.now());
    timer = setTimeout(() => {
      timer = null;
      const text = currentText();
      if (text && text !== lastSent) send(text, notify && config.notify);
      // when an alert expires, show the chat again
      if (alertText) {
        clearTimeout(timer);
        timer = setTimeout(() => schedule(), Math.max(0, alertUntil - Date.now()) + 50);
      }
    }, wait);
  }

  return {
    // entry: { type: 'chat' | 'alert', text }
    push(entry) {
      if (!settings().on || !entry || !entry.text) return;
      if (entry.type === 'alert') {
        alertText = clip(entry.text);
        alertUntil = Date.now() + ALERT_HOLD;
        // an alert does not wait behind the chat throttle more than needed
        schedule(true);
        return;
      }
      lines.push(clip(entry.text));
      if (lines.length > 30) lines = lines.slice(-30);
      schedule(false);
    },
    test(text) {
      send(clip(text), settings().notify);
    },
    // switched off: clear the chatbox once so the last line does not hang there
    reset() {
      clearTimeout(timer);
      timer = null;
      lines = [];
      alertText = '';
      if (lastSent) send('');
      lastSent = '';
    },
    state: () => state,
    onState(callback) {
      onState = callback;
    }
  };
}

module.exports = { createVrcBridge, chatboxPacket, clip, composeLines, oscString, CHATBOX_LIMIT };
