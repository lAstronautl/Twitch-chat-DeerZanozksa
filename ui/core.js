// themes with light bubbles: nicknames are darkened there instead of lightened
const LIGHT_THEMES = ['cute', 'sakura', 'clouds', 'kitty', 'candy'];

const DEFAULTS = {
  lang: 'ru',
  channel: '',
  demo: false, // sample messages in the chat window instead of a channel
  // VRChat chatbox (OSC): chat lines and alerts above the avatar
  vrc_on: false,
  vrc_chat: true,
  vrc_alerts: true,
  vrc_fmt: '{nick}: {text}',
  vrc_role: 'all', // lowest role whose messages go to the chatbox: all | sub | vip | mod
  vrc_cmd: true, // skip chat commands (messages starting with "!")
  vrc_lines: 3,
  vrc_int: 2,
  vrc_sfx: false,
  vrc_host: '127.0.0.1',
  vrc_port: 9000,
  theme: 'transparent',
  cv: 'classic',
  layout: 'inline', // inline: «nick: text»; stacked: nick tab on top, text below
  fs: 22,
  max: 30,
  life: 0,
  align: 'bottom',
  pb: 10,
  bd: false,
  pbo: 86,
  idle: 0,
  font: '',
  ts: false,
  nc: true,
  hideCmd: true,
  hideBots: true,
  ignore: '',
  hl: '',
  only: false,
  tc: '#ffffff',
  bg: '#14101e',
  bgo: 70,
  ac: '#ff4fd8',
  rad: 10,
  css: '',
  gfps: 15,
  gsrc: 'window',
  gwin: '',
  gblur: 8,
  glens: 6,
  gtint: 35,
  auto: false,
  astyle: 'report',
  asnd: true,
  avol: 60,
  alife: 8,
  cid: '',
  alertsOn: false,
  as_sub: '',
  as_resub: '',
  as_gift: '',
  as_raid: '',
  as_bits: '',
  as_follow: '',
  ignoreNames: '',
  ncol: '',
  bw: 0,
  trayStart: false,
  glitch: 'always',
  upAuto: true,
  upSkip: '',
  lastSeenVersion: '',
  tp_on: true,
  tp_char: 'clown',
  tp_cmd: '!типпи, !tippy',
  tp_r_all: true,
  tp_r_sub: true,
  tp_r_vip: true,
  tp_r_mod: true,
  tp_r_bc: true,
  tp_cd: 60,
  tp_ucd: 60,
  tpDefaults: 2,
  tpc_on: true,
  tpc_cmd: '!кастомтиппи, !ctippy',
  tpc_r_all: true,
  tpc_r_sub: true,
  tpc_r_vip: true,
  tpc_r_mod: true,
  tpc_r_bc: true,
  tpc_cd: 60,
  tpc_ucd: 60,
  tpc_size: 160,
  tpc_ban: '',
  tp_max: 200,
  tp_nick: true,
  tp_snd: true,
  tp_vol: 60,
  rcol: '#39ff14',
  repcol: '#ff3a3a',
  evcol: true,
  ast_sub: '', ast_resub: '', ast_gift: '', ast_raid: '', ast_bits: '', ast_follow: '', ast_donation: '',
  ec_sub: '#4d8bff',
  ec_resub: '#00e5ff',
  ec_gift: '#ff4fd8',
  ec_raid: '#ff3a3a',
  ec_bits: '#b48cff',
  ec_follow: '#39ff14',
  ec_donation: '#ffd000',
  tfx: true,
  tfxSpeed: 70,
  tfxSnd: true,
  tfxVol: 60,
  tfxObs: false,
  as_donation: '',
  at_donation: '',
  ad_donation: '',
  da_min: 0,
  da_chat: true,
  ss_radio: true,
  ss_channels: '',
  ss_cheat: '',
  ss_roles: true,
  ab_bg: '#1a1030',
  ab_bgo: 92,
  ab_bd: '#a970ff',
  ab_tc: '#ffffff',
  ab_uc: '#c9a7ff',
  ab_rad: 14,
  ab_bw: 2,
  ab_font: '',
  ab_icon: true,
  acss: '',
  at_sub: '', at_resub: '', at_gift: '', at_raid: '', at_bits: '', at_follow: '',
  ad_sub: '', ad_resub: '', ad_gift: '', ad_raid: '', ad_bits: '', ad_follow: ''
};

// SS13 radio channels. key: what the viewer types after ':' (';' is the common channel); editable on the SS13 tab.
const SS13_DEFAULT_CHANNELS = [
  { key: ';', name: 'Common', color: '#1ecc43', desc: 'Общий канал' },
  { key: 'c', name: 'Command', color: '#fcdf03', desc: 'Командование' },
  { key: 's', name: 'Security', color: '#dd3535', desc: 'Служба безопасности' },
  { key: 'n', name: 'Science', color: '#c68cfa', desc: 'Научный отдел' },
  { key: 'u', name: 'Cargo', color: '#b88646', desc: 'Снабжение' },
  { key: 'e', name: 'Engineering', color: '#ff8b00', desc: 'Инженерия' },
  { key: 'm', name: 'Medical', color: '#57b8f0', desc: 'Медотсек' },
  { key: 'v', name: 'Service', color: '#6ca729', desc: 'Сервис' },
  { key: 'y', name: 'Central Command', color: '#a9aec4', desc: 'Центральное командование' },
  { key: 't', name: 'Syndicate', color: '#d0524d', desc: 'Синдикат' },
  { key: 'q', name: 'Interdyne', color: '#e06fb0', desc: 'Interdyne' }
];
const SS13_KEY = /^(;|[\p{L}\p{N}])$/u;
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

function ssChannels() {
  if (!S.ss_channels) return SS13_DEFAULT_CHANNELS;
  try {
    const list = JSON.parse(S.ss_channels);
    if (Array.isArray(list)) {
      return list.filter((item) => item && SS13_KEY.test(String(item.key)) && String(item.name || '').trim() && HEX_COLOR.test(item.color));
    }
  } catch {}
  return SS13_DEFAULT_CHANNELS;
}

const cssString = (text) => `"${String(text).replace(/[\\"]/g, '\\$&').replace(/[\n\r]/g, ' ')}"`;

// Generated CSS: one prefix rule per channel; the common one is the default for messages without a channel.
function ss13Css() {
  return ssChannels()
    .map(({ key, name, color }) => {
      const selector = key === ';' ? '[data-theme=ss13] .msg::before' : `[data-theme=ss13] .msg[data-r=${cssString(key.toLowerCase())}]::before`;
      return `${selector}{content:${cssString(`[${name.trim()}] `)};color:${color}}`;
    })
    .join('\n');
}

const params = new URLSearchParams(location.search);
const OBS = params.get('obs');
const CTL = params.has('ctl');
const OVERLAY = params.has('app');
const ALERTS = params.has('alerts') || OBS === 'alerts';
const TIPPY = params.has('tippy') || OBS === 'tippy';
const FADE_OUT_MS = 700;

function createObsApi() {
  const request = new XMLHttpRequest();
  request.open('GET', '/cfg', false);
  request.send();
  const events = new EventSource(`/events?k=${OBS}`);
  const listen = (name, callback) => events.addEventListener(name, (event) => callback(JSON.parse(event.data)));
  const getJson = (url) => fetch(url).then((response) => response.json());
  return {
    cfg: JSON.parse(request.responseText || '{}'),
    save() {},
    onCmd() {},
    alert: () => Promise.resolve(true),
    onCfg: (callback) => listen('cfg', callback),
    onAlert: (callback) => listen('alert', callback),
    onTippy: (callback) => listen('tippy', callback),
    onTippyControl: (callback) => listen('tippyctl', callback),
    alertFiles: () => getJson('/api/alertfiles'),
    soundDirFiles: (dir) => getJson(`/api/dirfiles?d=${encodeURIComponent(dir)}`)
  };
}

if (OBS) window.api = createObsApi();

const S = Object.fromEntries(
  Object.entries(DEFAULTS).map(([key, value]) => [key, key in api.cfg ? api.cfg[key] : value])
);
const L = (text) => (S.lang === 'en' && EN[text]) || text;
document.documentElement.lang = S.lang;

const bodyClasses = document.body.classList;
if (OVERLAY || ((ALERTS || TIPPY) && !OBS)) bodyClasses.add('app');
if (TIPPY) bodyClasses.add('tippy-mode');
if (CTL) bodyClasses.add('ctl');
if (ALERTS) bodyClasses.add('alr');
if (OBS) bodyClasses.add('obs');

const $ = (id) => document.getElementById(id);
const chat = $('chat') || document.createElement('div');
if ($('drag')) $('drag').title = L('Перетащить окно');

const save = () => api.save(JSON.stringify(S));

// state: ok | warn | off | demo | '' (plain message)
function setStatus(text, state = '') {
  if (CTL) {
    if (typeof controlStatus === 'function') controlStatus(text, state);
  } else if (api.status) {
    api.status({ text, state });
  }
}

function createEl(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function trimChat(limit) {
  while (chat.children.length > limit) chat.firstChild.remove();
}

function fadeOut(item, seconds) {
  setTimeout(() => {
    item.classList.add('out');
    setTimeout(() => item.remove(), FADE_OUT_MS);
  }, seconds * 1000);
}

let idleTimer;

function showChat() {
  chat.style.opacity = 1;
  clearTimeout(idleTimer);
  if (S.idle > 0) {
    idleTimer = setTimeout(() => {
      chat.style.opacity = 0;
    }, S.idle * 1000);
  }
}

function hexToRgb(hex) {
  return [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16)).join(',');
}

function readableColor(hex) {
  const [r, g, b] = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let hue = 0;
  let saturation = 0;
  let lightness = (max + min) / 2;
  if (delta) {
    saturation = delta / (1 - Math.abs(2 * lightness - 1));
    if (max === r) hue = ((g - b) / delta + 6) % 6;
    else if (max === g) hue = (b - r) / delta + 2;
    else hue = (r - g) / delta + 4;
    hue *= 60;
  }
  lightness = LIGHT_THEMES.includes(S.theme) ? Math.min(lightness, 0.5) : Math.max(lightness, 0.62);
  const percent = (value) => Math.round(value * 100);
  return `hsl(${Math.round(hue)},${percent(Math.max(saturation, 0.6))}%,${percent(lightness)}%)`;
}

function colorNick(item) {
  const nick = item.querySelector('.n');
  if (!nick) return;
  const color = S.nc && item.dataset.c ? readableColor(item.dataset.c) : S.ncol;
  if (S.theme === 'cyber') {
    nick.style.background = color;
    nick.style.color = '';
  } else {
    nick.style.color = color;
    nick.style.background = '';
  }
}

// "Press Start 2P, monospace" → "'Press Start 2P', monospace": names with spaces or digits must be quoted in CSS.
const GENERIC_FONTS = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-[a-z-]+|emoji|math|fangsong)$/i;
function cssFontList(value) {
  return String(value || '')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name) => (/^['"]/.test(name) || GENERIC_FONTS.test(name) ? name : `'${name.replace(/['\\]/g, '')}'`))
    .join(', ');
}

function setThemeVars(css, isControl) {
  css.setProperty('--fs', `${S.fs}px`);
  css.setProperty('--pb', `${S.pb}px`);
  css.setProperty('--pa', S.pbo / 100);
  css.setProperty('--gt', S.gtint / 100);
  css.setProperty('--gb', `${S.gblur}px`);
  css.setProperty('--tc', S.tc);
  css.setProperty('--rad', `${S.rad}px`);
  css.setProperty('--bw', `${S.bw}px`);
  css.setProperty('--rc', /^#[0-9a-f]{6}$/i.test(S.rcol) ? S.rcol : '#39ff14');
  css.setProperty('--repc', /^#[0-9a-f]{6}$/i.test(S.repcol) ? S.repcol : '#ff3a3a');
  css.setProperty('--bgc', `rgba(${hexToRgb(S.bg)},${S.bgo / 100})`);
  // In the control window the theme cards need the custom accent whatever theme is selected.
  if (S.theme === 'custom' || isControl) css.setProperty('--ac', S.ac);
  else css.removeProperty('--ac');
  if (S.font) css.setProperty('--font', cssFontList(S.font));
  else css.removeProperty('--font');
  css.setProperty('--ab-bg', `rgba(${hexToRgb(S.ab_bg)},${S.ab_bgo / 100})`);
  css.setProperty('--ab-bd', S.ab_bd);
  css.setProperty('--ab-tc', S.ab_tc);
  css.setProperty('--ab-uc', S.ab_uc);
  css.setProperty('--ab-rad', `${S.ab_rad}px`);
  css.setProperty('--ab-bw', `${S.ab_bw}px`);
  if (S.ab_font) css.setProperty('--ab-font', cssFontList(S.ab_font));
  else css.removeProperty('--ab-font');
}

function apply() {
  const root = document.documentElement;
  // OBS Browser Source cannot see the screen behind it, so Liquid Glass is drawn as the regular glass there.
  const theme = OBS && S.theme === 'glass2' ? 'glass' : S.theme;
  const themeRoots = CTL ? [...document.querySelectorAll('[data-live-theme]')] : [root];
  for (const node of themeRoots) {
    node.dataset.theme = theme;
    node.dataset.cv = S.cv;
    node.dataset.layout = S.layout;
    node.dataset.glitch = S.glitch;
    setThemeVars(node.style, false);
  }
  if (CTL) setThemeVars(root.style, true);
  bodyClasses.toggle('top', S.align === 'top');
  bodyClasses.toggle('bd', S.bd);
  let ssStyle = $('ss13css');
  if (!ssStyle) {
    ssStyle = document.createElement('style');
    ssStyle.id = 'ss13css';
    $('usercss').before(ssStyle);
  }
  ssStyle.textContent = ss13Css();
  $('usercss').textContent = S.css + '\n' + S.acss;

  for (const item of chat.children) {
    colorNick(item);
    syncGlass(item);
  }
  updateGlass();
  if (!CTL) showChat();
  if (CTL) renderControl();
  trimChat(S.max);
}
