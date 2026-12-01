const EVENTSUB_URL = 'wss://eventsub.wss.twitch.tv/ws';
const EVENTSUB_RETRY_DELAY = 5000;
const EVENTSUB_REFRESH_INTERVAL = 3 * 60 * 60 * 1000;
const REPORT_MAX_PLATES = 2;
const THEME_MAX_PLATES = 4;
const FALLBACK_BEEPS = { raid: 660, follow: 440, bits: 600 };
const DEFAULT_BEEP = 520;

const REPORTS = {
  sub: ['Nanotrasen Update', L('Капитан, на борт принят новый член экипажа.')],
  resub: ['Personnel Update', L('Подтверждена верность сотрудника компании.')],
  gift: ['Supply Update', L('Получена партия контрактов от стороннего благотворителя.')],
  raid: ['Priority Alert', L('ВНИМАНИЕ! К станции приближается чужой флот. Всем занять посты.')],
  bits: ['Budget Update', L('Зафиксировано поступление кредитов.')],
  follow: ['Crew Manifest Update', L('Новый сотрудник внесён в реестр станции.')],
  donation: ['Funding Update', L('На счёт станции поступило частное пожертвование.')]
};

let audioContext;
let lastSoundUrl = '';
let eventSocket = null;
let eventRetryTimer;

const ALERT_KINDS = ['sub', 'resub', 'gift', 'raid', 'bits', 'follow', 'donation'];
const ALERT_STYLES = ['report', 'cyber', 'mini', 'glass', 'retro', 'gothic', 'idcard', 'tippy', 'custom', 'theme'];
// Styles with their own sounds (StarHorizon); the sounds folder then plays only if a file is chosen for the event.
const STYLE_SOUNDS = {
  idcard: { in: 'alerts/idcard/card_drag.ogg', out: 'alerts/idcard/id_insert.ogg' },
  tippy: {}
};

// The style an event uses: its own one (set on the Alerts tab) or the common one.
function alertStyleFor(kind) {
  const own = S[`ast_${kind}`];
  return own && ALERT_STYLES.includes(own) ? own : S.astyle;
}
const ALERT_ICONS = { sub: '★', resub: '↻', gift: '🎁', raid: '⚑', bits: '◆', follow: '♥', donation: '💰' };
const CURRENCY_SIGNS = { RUB: '₽', USD: '$', EUR: '€', UAH: '₴', KZT: '₸', BYN: 'Br', GBP: '£', TRY: '₺', BRL: 'R$' };
const ALERT_TITLES = {
  sub: L('Новая подписка'),
  resub: L('Переподписка'),
  gift: L('Подарочная подписка'),
  raid: L('Рейд'),
  bits: L('Биты'),
  follow: L('Новый фолловер'),
  donation: L('Донат')
};
const ALERT_THANKS = {
  sub: L('Спасибо за подписку!'),
  resub: L('Спасибо, что остаёшься с нами!'),
  gift: L('Спасибо за подарок!'),
  raid: L('Добро пожаловать, рейдеры!'),
  bits: L('Спасибо за поддержку!'),
  follow: L('Добро пожаловать!'),
  donation: L('Спасибо за поддержку!')
};

// user: who did it; detail: short extra info (months, viewers...); text: the full sentence for the classic styles.
function makeAlert(kind, user, detail, sentence, message) {
  const suffix = message ? ` — ${message}` : '';
  return { kind, user, detail: (detail || '') + suffix, text: sentence + suffix };
}

function alertFromNotice(noticeId, tags, message) {
  const name = tags['display-name'] || tags.login || '';

  switch (noticeId) {
    case 'sub':
      return makeAlert('sub', name, '', name + L(' оформил(а) подписку'), message);
    case 'resub': {
      const months = (tags['msg-param-cumulative-months'] || '?') + L(' мес.');
      return makeAlert('resub', name, months, name + L(' продлил(а) подписку · ') + months, message);
    }
    case 'subgift': {
      if (tags['msg-param-community-gift-id']) return null;
      const recipient = tags['msg-param-recipient-display-name'] || '';
      return makeAlert('gift', name, recipient && `→ ${recipient}`, name + L(' подарил(а) подписку ') + recipient, message);
    }
    case 'submysterygift': {
      const count = tags['msg-param-mass-gift-count'] || '';
      return makeAlert('gift', name, `× ${count}`, name + L(' подарил(а) подписок: ') + count, message);
    }
    case 'raid': {
      const raider = tags['msg-param-displayName'] || name;
      const viewers = (tags['msg-param-viewerCount'] || '?') + L(' зрителей');
      return makeAlert('raid', raider, viewers, raider + L(' зашёл(ла) с рейдом · ') + viewers);
    }
    default:
      return null;
  }
}

function bitsAlert(user, bits) {
  const amount = bits + L(' бит');
  return makeAlert('bits', user, amount, `${user} · ${amount}`);
}

function followAlert(user) {
  return makeAlert('follow', user, '', user + L(' теперь с нами'));
}

function formatMoney(amount, currency) {
  const value = Number(amount);
  const text = Number.isFinite(value) ? value.toLocaleString(S.lang === 'en' ? 'en-US' : 'ru-RU', { maximumFractionDigits: 2 }) : String(amount);
  const code = String(currency || '').toUpperCase();
  return CURRENCY_SIGNS[code] ? `${text} ${CURRENCY_SIGNS[code]}` : `${text} ${code}`.trim();
}

function donationAlert(user, amount, currency, message) {
  const money = formatMoney(amount, currency);
  const alert = makeAlert('donation', user, money, `${user}${L(' задонатил(а) ')}${money}`, message);
  alert.icon = CURRENCY_SIGNS[String(currency || '').toUpperCase()] || ALERT_ICONS.donation;
  return alert;
}

function sampleAlert(kind, user = L('Тестовый зритель')) {
  const samples = {
    sub: () => makeAlert('sub', user, '', user + L(' оформил(а) подписку')),
    resub: () => makeAlert('resub', user, '12' + L(' мес.'), user + L(' продлил(а) подписку · ') + '12' + L(' мес.')),
    gift: () => makeAlert('gift', user, '× 5', user + L(' подарил(а) подписок: ') + '5'),
    raid: () => makeAlert('raid', user, '42' + L(' зрителей'), user + L(' зашёл(ла) с рейдом · ') + '42' + L(' зрителей')),
    bits: () => bitsAlert(user, 500),
    follow: () => followAlert(user),
    donation: () => donationAlert(user, 500, 'RUB', L('Спасибо за стрим!'))
  };
  return (samples[kind] || samples.sub)();
}

function dispatchAlert(alert) {
  if (!alert) return;
  api.alert(alert).then((handledElsewhere) => {
    if (!handledElsewhere) playAlertSound(alert.kind);
  });
}

function beep(frequency) {
  try {
    audioContext = audioContext || new AudioContext();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.frequency.value = frequency;
    gain.gain.value = 0.06;
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + 0.12);
  } catch {}
}

// Per-alert sound choice (S.as_<kind>): '' random file from the sounds folder, 'beep' short signal,
// 'none' silence, otherwise a file name from the folder (a missing file falls back to random).
const SOUND_RANDOM = '';
const SOUND_BEEP = 'beep';
const SOUND_NONE = 'none';
const SOUND_DIR = 'dir:'; // 'dir:<absolute folder>' — random file from that folder

async function soundUrlsFor(kind) {
  const chosen = S[`as_${kind}`] || SOUND_RANDOM;
  if (chosen === SOUND_NONE) return null;
  if (chosen === SOUND_BEEP) return [];
  if (chosen.startsWith(SOUND_DIR)) {
    try {
      return (await api.soundDirFiles(chosen.slice(SOUND_DIR.length))).map((item) => item.url);
    } catch {
      return [];
    }
  }
  try {
    const files = await api.alertFiles();
    const file = files.find((item) => item.rel === chosen);
    return file ? [file.url] : files.map((item) => item.url);
  } catch {
    return [];
  }
}

function playStyleSound(style, moment) {
  const file = STYLE_SOUNDS[style] && STYLE_SOUNDS[style][moment];
  if (!file || !S.asnd || S.avol <= 0) return;
  const audio = new Audio(file);
  audio.volume = S.avol / 100;
  audio.play().catch(() => {});
}

async function playAlertSound(kind, force = false, style = alertStyleFor(kind)) {
  if (!S.asnd && !force) return;
  // a style with its own sound replaces the default "random from the folder"; an explicit choice still plays
  if (!force && style in STYLE_SOUNDS && !(S[`as_${kind}`] || '')) return;
  const urls = await soundUrlsFor(kind);
  if (!urls) return;
  if (!urls.length) {
    beep(FALLBACK_BEEPS[kind] || DEFAULT_BEEP);
    return;
  }
  let url = urls[Math.floor(Math.random() * urls.length)];
  if (urls.length > 1 && url === lastSoundUrl) url = urls[(urls.indexOf(url) + 1) % urls.length];
  lastSoundUrl = url;
  const audio = new Audio(url);
  audio.volume = S.avol / 100;
  audio.play().catch(() => {});
}

function createReportPlate(alert) {
  const [subtitle, intro] = REPORTS[alert.kind] || REPORTS.sub;
  const plate = createEl('div', 'rep');
  const body = createEl('div', 'rb', `${intro} `);
  body.append(createEl('b', '', alert.text));
  plate.append(createEl('div', 'rh', 'Central Command Report'), createEl('div', 'rs', subtitle), body);
  if (alert.kind === 'raid') plate.append(createEl('div', 'tag', L('ПРИОРИТЕТ')));
  return plate;
}

function createStyledPlate(alert, style) {
  const plate = createEl('div', 'ap');
  plate.dataset.as = style;
  const kind = ALERT_KINDS.includes(alert.kind) ? alert.kind : 'sub';
  if (style !== 'custom' || S.ab_icon) plate.append(createEl('div', 'ap-ico', alert.icon || ALERT_ICONS[kind]));
  plate.append(createEl('div', 'ap-title', S[`at_${kind}`] || ALERT_TITLES[kind]));
  plate.append(createEl('div', 'ap-user', alert.user || alert.text));
  const detail = alert.user ? alert.detail : '';
  if (detail) plate.append(createEl('div', 'ap-detail', detail));
  plate.append(createEl('div', 'ap-sub', S[`ad_${kind}`] || ALERT_THANKS[kind]));
  return plate;
}

const alertTitle = (kind) => S[`at_${kind}`] || ALERT_TITLES[kind] || ALERT_TITLES.sub;
const alertThanks = (kind) => S[`ad_${kind}`] || ALERT_THANKS[kind] || ALERT_THANKS.sub;

// "Assistant ID card": a big card drawn after the SS14 passenger ID sprite, with the viewer's name on it.
function createIdCardPlate(alert) {
  const kind = ALERT_KINDS.includes(alert.kind) ? alert.kind : 'sub';
  const plate = createEl('div', 'ap idc');
  plate.dataset.as = 'idcard';
  const badge = createEl('div', 'idc-badge', 'A');
  const fields = createEl('div', 'idc-fields');
  fields.append(
    createEl('div', 'idc-org', 'NANOTRASEN · ID'),
    createEl('div', 'idc-name', alert.user || alert.text),
    createEl('div', 'idc-job', `${L('Должность')}: ${L('Ассистент')}`),
    createEl('div', 'idc-event', [alertTitle(kind), alert.user ? alert.detail : ''].filter(Boolean).join(' · '))
  );
  const chip = createEl('div', 'idc-chip');
  const sprite = createEl('img', 'idc-sprite');
  sprite.src = 'alerts/idcard/card.png';
  sprite.alt = '';
  const number = createEl('div', 'idc-no', `№ ${String(Math.abs(hashText(alert.user || alert.text)) % 1000000).padStart(6, '0')}`);
  plate.append(badge, fields, chip, sprite, number);
  return plate;
}

function hashText(text) {
  let hash = 0;
  for (const char of String(text)) hash = (hash * 31 + char.codePointAt(0)) | 0;
  return hash;
}

// Tippy as an alert: the speech bubble text.
function tippyAlertTip(alert) {
  const kind = ALERT_KINDS.includes(alert.kind) ? alert.kind : 'sub';
  const lines = [alert.user || alert.text, alert.user ? alert.detail : '', alertThanks(kind)].filter(Boolean);
  const text = lines.join('\n');
  return { user: alertTitle(kind), text, segments: [{ t: text }], speakTime: Math.max(3, S.alife) };
}

// Still picture of Tippy for previews and the style card.
function createTippyPreviewPlate(alert) {
  const tip = tippyAlertTip(alert);
  const plate = createEl('div', 'ap tpa');
  plate.dataset.as = 'tippy';
  const bubble = createEl('div', 'tp-bubble');
  bubble.append(createEl('div', 'tp-nick', tip.user), createEl('div', 'tp-text', tip.text));
  const sprite = createEl('img', 'tp-sprite');
  sprite.src = 'tippy/down.png';
  sprite.alt = '';
  plate.append(bubble, sprite);
  return plate;
}

let alertTippyStage = null;

function tippyAlertStage() {
  if (!alertTippyStage) {
    const root = createEl('div', 'tp-stage');
    document.body.append(root);
    alertTippyStage = new TippyStage(root, { volume: () => (S.asnd ? S.avol / 100 : 0), nick: () => true });
  }
  return alertTippyStage;
}

// Per-event main colour (raid red, donation yellow…): one value drives the report, retro and other styles.
function eventColor(kind) {
  if (!S.evcol) return '';
  const color = S[`ec_${kind}`];
  return /^#[0-9a-f]{6}$/i.test(color || '') ? color : '';
}

function createAlertPlate(alert, style = alertStyleFor(alert.kind)) {
  let plate;
  if (style === 'idcard') {
    plate = createIdCardPlate(alert);
  } else if (style === 'tippy') {
    plate = createTippyPreviewPlate(alert);
  } else if (style === 'theme') {
    plate = createEl('div', 'msg ev');
    plate.append(createEl('span', 't', alert.text));
  } else if (style === 'report' || !ALERT_STYLES.includes(style)) {
    plate = createReportPlate(alert);
  } else {
    plate = createStyledPlate(alert, style);
  }
  plate.dataset.k = alert.kind;
  const color = ['custom', 'theme', 'tippy'].includes(style) ? '' : eventColor(alert.kind);
  if (color) {
    plate.style.setProperty('--repc', color);
    plate.style.setProperty('--rc', color);
    plate.style.setProperty('--k', color);
  }
  return plate;
}

function showAlert(alert) {
  const style = alertStyleFor(alert.kind);
  if (style === 'tippy') {
    tippyAlertStage().enqueue(tippyAlertTip(alert));
    playAlertSound(alert.kind, false, style);
    return;
  }
  const plate = createAlertPlate(alert, style);
  chat.append(plate);
  trimChat(style === 'theme' ? THEME_MAX_PLATES : REPORT_MAX_PLATES);
  // The alerts window is top-anchored: drop the oldest plates so the newest one stays visible.
  // offsetTop/offsetHeight ignore the entrance animation's transform, unlike getBoundingClientRect.
  const fits = () => {
    const last = chat.lastElementChild;
    return last.offsetTop + last.offsetHeight <= chat.clientHeight - parseFloat(getComputedStyle(chat).paddingBottom || 0);
  };
  while (chat.children.length > 1 && !fits()) chat.firstChild.remove();
  fadeOut(plate, S.alife);
  if (retroAlert(style)) typeOut(plate);
  playStyleSound(style, 'in');
  if (STYLE_SOUNDS[style] && STYLE_SOUNDS[style].out) {
    setTimeout(() => {
      if (plate.isConnected) playStyleSound(style, 'out');
    }, S.alife * 1000);
  }
  playAlertSound(alert.kind, false, style);
}

let eventGeneration = 0;

function reportFollowState(state, text = '') {
  if (api.followState) api.followState({ state, text });
}

function dropEventSocket(socket) {
  if (!socket) return;
  socket.onclose = null;
  socket.onmessage = null;
  socket.close();
}

function handleEventMessage(socket, generation, event) {
  let message;
  try {
    message = JSON.parse(event.data);
  } catch {
    return;
  }
  const type = message.metadata && message.metadata.message_type;
  if (type === 'session_welcome') {
    // After a session_reconnect the subscriptions move to the new socket by themselves.
    if (socket !== eventSocket) {
      const previous = eventSocket;
      eventSocket = socket;
      dropEventSocket(previous);
      return;
    }
    const channel = (S.channel.split(/[,\s]+/).find(Boolean) || '').replace(/^#/, '');
    api.esSub(message.payload.session.id, channel).then((result) => {
      if (generation !== eventGeneration) return;
      if (result && result.ok) reportFollowState('ok', result.channel || '');
      else reportFollowState('error', (result && result.msg) || 'error');
    });
  } else if (type === 'session_reconnect') {
    const url = message.payload && message.payload.session && message.payload.session.reconnect_url;
    if (url) openEventSocket(url, generation);
    else startEventSub();
  } else if (type === 'notification' && message.metadata.subscription_type === 'channel.follow') {
    // same path as subs and raids: alerts window and OBS, or just the sound when neither is open
    dispatchAlert(followAlert(message.payload.event.user_name || L('Кто-то')));
  }
}

function openEventSocket(url, generation) {
  const socket = new WebSocket(url);
  if (!eventSocket) eventSocket = socket;
  socket.onmessage = (event) => {
    if (generation === eventGeneration) handleEventMessage(socket, generation, event);
  };
  socket.onclose = () => {
    if (generation !== eventGeneration || socket !== eventSocket) return;
    eventSocket = null;
    reportFollowState('connecting', L('Соединение потеряно, переподключаюсь…'));
    eventRetryTimer = setTimeout(startEventSub, EVENTSUB_RETRY_DELAY);
  };
}

async function startEventSub() {
  const generation = ++eventGeneration;
  clearTimeout(eventRetryTimer);
  dropEventSocket(eventSocket);
  eventSocket = null;
  let signedIn = null;
  try {
    signedIn = await api.authToken();
  } catch {}
  // A newer call (sign-in change, refresh timer) has taken over while we waited.
  if (generation !== eventGeneration) return;
  if (!signedIn) {
    reportFollowState('off');
    return;
  }
  reportFollowState('connecting');
  openEventSocket(window.EVENTSUB_URL || EVENTSUB_URL, generation);
}
