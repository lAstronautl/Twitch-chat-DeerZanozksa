const BADGES = {
  broadcaster: ['●', '#ff4d4d'],
  moderator: ['▲', '#3ddc84'],
  vip: ['◆', '#ff7ac6'],
  subscriber: ['★', '#b48cff'],
  founder: ['★', '#ffb347'],
  premium: ['♛', '#5ab4ff'],
  partner: ['✔', '#9b6bff'],
  staff: ['⚙', '#aaa']
};


const BOT_NAMES = /^(nightbot|streamelements|streamlabs|moobot|fossabot|wizebot)$/;
const IRC_URL = 'wss://irc-ws.chat.twitch.tv:443';
const RECONNECT_DELAY = 3000;
const DEMO_INTERVAL = 1400;

const thirdPartyEmotes = new Map();
const loadedEmoteSets = new Set();
let showChannelTag = false;
let socket = null;
let reconnectTimer;
let demoTimer;

const splitList = (value) =>
  value
    .toLowerCase()
    .split(',')
    .map((word) => word.trim())
    .filter(Boolean);

// ';text' → common channel, ':x text' → the channel with key x (see ssChannels() in core.js).
function parseRadioPrefix(text) {
  const channels = ssChannels();
  let match = text.match(/^;\s*/);
  let key = ';';
  if (!match) {
    match = text.match(/^:([\p{L}\p{N}])(?=\s)\s*/u);
    key = match && match[1].toLowerCase();
  }
  if (!match || match[0].length >= text.length) return null;
  if (!channels.some((channel) => channel.key.toLowerCase() === key)) return null;
  return { channel: key, length: match[0].length };
}

// Twitch roles go to fixed channels (if they still exist in the list).
const ROLE_CHANNELS = [
  [/broadcaster/, 'c'],
  [/moderator/, 's'],
  [/vip/, 'n'],
  [/subscriber|founder/, 'u']
];

function roleChannel(badges) {
  const found = ROLE_CHANNELS.find(([pattern]) => pattern.test(badges));
  return found ? found[1] : '';
}

function createEmote(url, alt) {
  const image = createEl('img', 'e');
  image.alt = alt;
  image.src = url;
  return image;
}

function twitchEmoteRanges(emotes, shift) {
  const ranges = [];
  if (!emotes) return ranges;
  for (const group of emotes.split('/')) {
    const [emoteId, spans] = group.split(':');
    if (!spans) continue;
    for (const span of spans.split(',')) {
      const [from, to] = span.split('-');
      ranges.push([Number(from) - shift, Number(to) - shift, emoteId]);
    }
  }
  return ranges.sort((a, b) => a[0] - b[0]);
}

// Message text as plain pieces: { t: 'text' } or { e: emoteUrl, alt: 'Kappa' } (Twitch emotes by position,
// 7TV/BTTV/FFZ by word). Plain data, so it can also be sent to other windows (Tippy).
function messageSegments(text, emotes, shift = 0) {
  const chars = Array.from(text);
  const segments = [];
  const pushText = (piece) => {
    for (const word of piece.split(/(\s+)/)) {
      const url = thirdPartyEmotes.get(word);
      if (url) segments.push({ e: url, alt: word });
      else if (word) segments.push({ t: word });
    }
  };
  let cursor = 0;
  for (const [from, to, emoteId] of twitchEmoteRanges(emotes, shift)) {
    if (from < cursor || to >= chars.length) continue;
    if (from > cursor) pushText(chars.slice(cursor, from).join(''));
    segments.push({ e: `https://static-cdn.jtvnw.net/emoticons/v2/${emoteId}/default/dark/2.0`, alt: chars.slice(from, to + 1).join('') });
    cursor = to + 1;
  }
  if (cursor < chars.length) pushText(chars.slice(cursor).join(''));
  return segments;
}

function appendSegments(body, segments) {
  for (const segment of segments) {
    if (segment.e) body.append(createEmote(segment.e, segment.alt || ''));
    else if (segment.t) body.append(segment.t);
  }
}

function appendMessageBody(body, text, emotes, shift) {
  appendSegments(body, messageSegments(text, emotes, shift));
}

function appendBadges(item, badges) {
  for (const badge of badges.split(',')) {
    const symbol = BADGES[badge.split('/')[0]];
    if (!symbol) continue;
    const node = createEl('span', 'b', symbol[0]);
    node.style.color = symbol[1];
    item.append(node);
  }
}

function addMessage({ name, login, color, emotes, text, action = false, id, tags = {}, channel }) {
  let radio = null;
  if (S.theme === 'ss13' && S.ss_radio && !action) {
    radio = parseRadioPrefix(text);
    if (radio) text = text.slice(radio.length);
  }
  const lower = text.toLowerCase();
  if (S.hideCmd && text[0] === '!') return;
  if (S.hideBots && BOT_NAMES.test(login)) return;

  const mention = (S.channel.split(/[,\s]+/)[0] || '').toLowerCase().replace(/^#/, '');
  const highlighted = splitList(S.hl).some((word) => lower.includes(word));
  if (S.only && !highlighted && !(mention && lower.includes(mention))) return;
  if (splitList(S.ignoreNames).some((nick) => nick.replace(/^@/, '') === login)) return;
  if (splitList(S.ignore).some((word) => word === login || lower.includes(word))) return;

  const item = buildMessage({ name, login, color, emotes, text, action, id, tags, channel, highlighted, radio });
  forwardChatToVrc(name, text, tags);
  chat.append(item);
  if (retroChat()) typeOut(item);
  syncGlass(item);
  ensureGlass();
  showChat();
  trimChat(S.max);
  if (S.life > 0) fadeOut(item, S.life);
}

// Builds a chat line without filters; also used by the control window preview.
function buildMessage({ name, login, color, emotes, text, action = false, id, tags = {}, channel, highlighted = false, radio = null, time }) {
  const badges = tags.badges || '';
  const item = createEl('div', `msg${action ? ' act' : ''}${highlighted ? ' hl' : ''}`);
  item.dataset.c = color || '';
  if (id) item.dataset.id = id;
  if (login) item.dataset.login = login;
  if (channel) item.dataset.ch = channel.toLowerCase();
  if (!action) {
    if (radio) item.dataset.r = radio.channel === ';' ? '' : radio.channel;
    else item.dataset.r = S.ss_roles ? roleChannel(badges) : '';
    const last = text.trim().slice(-1);
    if (last === '?' || last === '!') item.dataset.v = last;
  }

  // head: time, channel, badges and nick. Inline view: part of the line; "nick on top" view: a tab above the bubble.
  const head = createEl('span', 'mh');
  if (S.ts) head.append(createEl('span', 'ts', time || new Date().toTimeString().slice(0, 5)));
  if (channel && showChannelTag) head.append(createEl('span', 'ts', `#${channel}`));
  appendBadges(head, badges);
  head.append(createEl('span', 'n', name));
  if (tags['reply-parent-display-name']) {
    item.append(createEl('div', 'rp', `↳ ${tags['reply-parent-display-name']}: ${tags['reply-parent-msg-body'] || ''}`));
  }

  const body = createEl('span', 't');
  appendMessageBody(body, text, emotes, radio ? radio.length : 0);
  item.append(head, createEl('span', 'sep', action ? ' ' : ': '), body);
  colorNick(item);
  return item;
}

function addEventPlate(systemMessage, userMessage) {
  const item = createEl('div', 'msg ev');
  item.append(createEl('span', 't', systemMessage + (userMessage ? ` — ${userMessage}` : '')));
  chat.append(item);
  if (retroChat()) typeOut(item);
  syncGlass(item);
  ensureGlass();
  showChat();
  trimChat(S.max);
  if (S.life > 0) fadeOut(item, S.life);
}

async function fetchJson(url) {
  try {
    return await (await fetch(url)).json();
  } catch {
    return null;
  }
}

function loadEmotes(roomId) {
  const addSevenTv = (list) => {
    for (const emote of list || []) {
      if (emote.data && emote.data.host) thirdPartyEmotes.set(emote.name, `https:${emote.data.host.url}/2x.webp`);
    }
  };
  const addBetterTv = (list) => {
    for (const emote of list || []) {
      thirdPartyEmotes.set(emote.code, `https://cdn.betterttv.net/emote/${emote.id}/2x.webp`);
    }
  };

  if (!loadedEmoteSets.has('global')) {
    loadedEmoteSets.add('global');
    fetchJson('https://7tv.io/v3/emote-sets/global').then((data) => data && addSevenTv(data.emotes));
    fetchJson('https://api.betterttv.net/3/cached/emotes/global').then((data) => Array.isArray(data) && addBetterTv(data));
  }
  if (!roomId || loadedEmoteSets.has(roomId)) return;
  loadedEmoteSets.add(roomId);

  fetchJson(`https://7tv.io/v3/users/twitch/${roomId}`).then((data) => data && data.emote_set && addSevenTv(data.emote_set.emotes));
  fetchJson(`https://api.betterttv.net/3/cached/users/twitch/${roomId}`).then(
    (data) => data && addBetterTv([...(data.channelEmotes || []), ...(data.sharedEmotes || [])])
  );
  fetchJson(`https://api.frankerfacez.com/v1/room/id/${roomId}`).then((data) => {
    if (!data || !data.sets) return;
    for (const set of Object.values(data.sets)) {
      for (const emote of set.emoticons || []) {
        const url = emote.urls[2] || emote.urls[1];
        if (url) thirdPartyEmotes.set(emote.name, `https:${url}`);
      }
    }
  });
}

const TAG_ESCAPES = { s: ' ', ':': ';', '\\': '\\', r: '\r', n: '\n' };

function unescapeTag(value) {
  return value.replace(/\\(.?)/g, (_match, char) => (char in TAG_ESCAPES ? TAG_ESCAPES[char] : char));
}

function parseTags(rawLine) {
  const tags = {};
  if (rawLine[0] !== '@') return { tags, line: rawLine };
  const end = rawLine.indexOf(' ');
  for (const pair of rawLine.slice(1, end).split(';')) {
    const equals = pair.indexOf('=');
    if (equals < 0) {
      tags[pair] = '';
      continue;
    }
    tags[pair.slice(0, equals)] = unescapeTag(pair.slice(equals + 1));
  }
  return { tags, line: rawLine.slice(end + 1) };
}

function handleLine(rawLine) {
  if (rawLine.startsWith('PING')) {
    socket.send('PONG :tmi.twitch.tv');
    return;
  }
  const { tags, line } = parseTags(rawLine);

  const clear = line.match(/^:\S+ CLEARCHAT #(\S+)(?: :(\S+))?/);
  if (clear) {
    clearChatMessages(clear[1].toLowerCase(), clear[2] && clear[2].toLowerCase());
    return;
  }
  if (/^:\S+ CLEARMSG/.test(line)) {
    const target = chat.querySelector(`[data-id="${CSS.escape(tags['target-msg-id'] || '')}"]`);
    if (target) target.remove();
    return;
  }

  const notice = line.match(/ USERNOTICE #\S+(?: :(.*))?$/);
  if (notice) {
    if (tags['system-msg']) addEventPlate(tags['system-msg'], notice[1]);
    dispatchAlert(alertFromNotice(tags['msg-id'], tags, notice[1]));
    return;
  }

  const message = line.match(/^:(\w+)!\S+ PRIVMSG #(\S+) :(.*)$/);
  if (!message) return;
  const [, login, channel, rawText] = message;
  loadEmotes(tags['room-id']);
  if (Number(tags.bits) > 0) {
    dispatchAlert(bitsAlert(tags['display-name'] || login, tags.bits));
  }

  let text = rawText;
  let action = false;
  if (text.startsWith('\x01ACTION ')) {
    text = text.slice(8).replace(/\x01$/, '');
    action = true;
  }
  if (!action) handleTippyCommand(login.toLowerCase(), tags['display-name'] || login, text, tags);
  addMessage({
    name: tags['display-name'] || login,
    login: login.toLowerCase(),
    color: tags.color,
    emotes: tags.emotes,
    text,
    action,
    id: tags.id,
    tags,
    channel
  });
}

function clearChatMessages(channel, login) {
  if (!login && !showChannelTag) {
    chat.innerHTML = '';
    return;
  }
  for (const item of [...chat.querySelectorAll('.msg')]) {
    if (item.dataset.ch && item.dataset.ch !== channel) continue;
    if (login ? item.dataset.login === login : item.dataset.ch === channel) item.remove();
  }
}

function closeSocket() {
  clearTimeout(reconnectTimer);
  if (!socket) return;
  socket.onclose = null;
  socket.close();
  socket = null;
}

function connect(keepMessages = false) {
  closeSocket();
  clearInterval(demoTimer);
  const channels = S.channel
    .toLowerCase()
    .split(/[,\s]+/)
    .map((name) => name.replace(/^#/, ''))
    .filter(Boolean)
    .map((name) => `#${name}`)
    .join(',');
  showChannelTag = channels.includes(',');
  loadEmotes();
  if (!channels) {
    setStatus(L('Введите название канала'), 'off');
    return;
  }
  if (!keepMessages) chat.innerHTML = '';

  setStatus(L('Подключение…'), 'warn');
  socket = new WebSocket(IRC_URL);
  socket.onopen = () => {
    socket.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
    socket.send('PASS SCHMOOPIIE');
    socket.send(`NICK justinfan${10000 + Math.floor(Math.random() * 80000)}`);
    socket.send(`JOIN ${channels}`);
    setStatus(L('Подключено: ') + channels, 'ok');
  };
  socket.onmessage = (event) => {
    for (const line of event.data.split('\r\n')) {
      if (line) handleLine(line);
    }
  };
  socket.onclose = () => {
    setStatus(L('Соединение потеряно, переподключаюсь…'), 'warn');
    reconnectTimer = setTimeout(() => connect(true), RECONNECT_DELAY);
  };
}

function disconnect() {
  closeSocket();
  clearInterval(demoTimer);
  setStatus(L('Отключено'), 'off');
}

function startDemo() {
  const samples = [
    ['Lunaa', '#ff7ac6', L('Kappa всем привет!')],
    ['neon_fox', '#00e5ff', L('этот стрим — огонь, гг')],
    ['mochi', '#b48cff', L('а можно ещё раз тот момент? Kappa')],
    ['ghost_in_wire', '#ff3df2', L('/me глитчит в чате')],
    ['sunny', '#ffb347', L('привет из Новосибирска :)')],
    ['V', '#7dff9c', L('длинное сообщение чтобы проверить перенос строк и как выглядит тема на больших фразах')]
  ];
  closeSocket();
  clearInterval(demoTimer);
  chat.innerHTML = '';
  let index = 0;
  const next = () => {
    const [name, color, text] = samples[index++ % samples.length];
    const emote = text.indexOf('Kappa');
    addMessage({
      name,
      login: name.toLowerCase(),
      color,
      emotes: emote < 0 ? '' : `25:${emote}-${emote + 4}`,
      text
    });
  };
  next();
  demoTimer = setInterval(next, DEMO_INTERVAL);
  setStatus(L('Демо-режим'), 'demo');
}

// Demo switched off: back to the channel, or an empty chat waiting for one.
function stopDemo() {
  clearInterval(demoTimer);
  chat.innerHTML = '';
  if (S.channel) connect();
  else setStatus(L('Введите название канала'), 'off');
}

/* ---------- VRChat chatbox ---------- */

const VRC_ROLE_ORDER = ['all', 'sub', 'vip', 'mod', 'bc'];

// Real channel messages only (not the demo), from the app's chat window, which runs the whole time.
function forwardChatToVrc(name, text, tags = {}) {
  if (!OVERLAY || !S.vrc_on || !S.vrc_chat || S.demo || !api.vrcPush) return;
  if (S.vrc_cmd && text.trim()[0] === '!') return;
  const role = VRC_ROLE_ORDER.indexOf(tippyRole(tags));
  if (role < Math.max(0, VRC_ROLE_ORDER.indexOf(S.vrc_role))) return;
  const line = String(S.vrc_fmt || '{nick}: {text}')
    .replace(/\{nick\}/g, name)
    .replace(/\{text\}/g, text.trim());
  api.vrcPush({ type: 'chat', text: line });
}

function forwardAlertToVrc(alert) {
  if (!OVERLAY || !S.vrc_on || !S.vrc_alerts || !api.vrcPush || !alert) return;
  api.vrcPush({ type: 'alert', text: `★ ${alert.text || alert.user || ''}` });
}
