// Control window: tabs with settings on the left and live previews on the right.

const svg = (body) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

const ICONS = {
  main: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>'),
  chat: svg('<path d="M4 4h16v12H9l-5 4z"/><path d="M8 9h8M8 12h5"/>'),
  look: svg('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
  alerts: svg('<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>'),
  tippy: svg('<circle cx="12" cy="8" r="4"/><path d="M8 7c-2-1-3-3-1-4M16 7c2-1 3-3 1-4"/><path d="M6 21c0-4 3-7 6-7s6 3 6 7"/>'),
  ss13: svg('<path d="M5 12a7 7 0 0 1 14 0"/><path d="M8.5 12a3.5 3.5 0 0 1 7 0"/><circle cx="12" cy="12" r="1"/><path d="M12 13v8M9 21h6"/>'),
  obs: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/>'),
  vrchat: svg('<path d="M3 9a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v5a3 3 0 0 1-3 3h-3l-2-2h-2l-2 2H6a3 3 0 0 1-3-3z"/><circle cx="8.5" cy="11.5" r="1.5"/><circle cx="15.5" cy="11.5" r="1.5"/>'),
  settings: svg('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
  twitch: svg('<path d="M4 3h16v11l-5 5h-4l-3 3H6v-3H4z"/><path d="M10 8v4M15 8v4"/>'),
  download: svg('<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>'),
  upload: svg('<path d="M12 21V9M7 14l5-5 5 5M4 3h16"/>'),
  copy: svg('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>'),
  play: svg('<path d="M7 4l13 8-13 8z"/>'),
  info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>')
};

const TABS = [
  ['main', L('Основное')],
  ['chat', L('Чат')],
  ['look', L('Внешний вид')],
  ['alerts', L('Оповещения')],
  ['tippy', L('Типпи')],
  ['ss13', 'SS13'],
  ['obs', 'OBS'],
  ['vrchat', 'VRChat'],
  ['settings', L('Настройки')]
];

const ALERT_EVENTS = [
  ['sub', L('Подписка')],
  ['resub', L('Переподписка')],
  ['gift', L('Подарочная подписка')],
  ['raid', L('Рейд')],
  ['bits', L('Биты')],
  ['follow', L('Новый фолловер')],
  ['donation', L('Донат (DonationAlerts)')]
];

const ALERT_STYLE_NAMES = {
  report: L('Отчёт SS13'),
  cyber: L('Киберпанк'),
  mini: L('Минимализм'),
  glass: L('Стекло'),
  retro: L('Ретро'),
  gothic: L('Готика'),
  idcard: L('Карта ассистента'),
  tippy: L('Типпи'),
  custom: L('Свой'),
  theme: L('Как тема чата')
};

const FONTS = ['Inter', 'Press Start 2P', 'Segoe UI', 'Quicksand', 'Rajdhani', 'Share Tech Mono', 'Cinzel', 'Verdana', 'Georgia', 'Consolas', 'Comic Sans MS'];

const THEME_KEYS = ['cv', 'layout', 'pbo', 'fs', 'font', 'tc', 'bg', 'bgo', 'ac', 'rad', 'bw', 'ncol', 'css', 'gfps', 'gblur', 'glens', 'gtint'];
const ALERT_STYLE_KEYS = ['ab_bg', 'ab_bgo', 'ab_bd', 'ab_tc', 'ab_uc', 'ab_rad', 'ab_bw', 'ab_font', 'ab_icon', 'acss'];

const PREVIEW_MESSAGES = [
  ['CyberNeko', '#a970ff', 'broadcaster/1', 'Привет всем! 👋', '12:45'],
  ['DarkKnight', '#3ddc84', 'moderator/1', 'Как настроение?', '12:45'],
  ['LunaMagic', '#ff7ac6', 'vip/1', 'Сегодня будет топовый стрим! 💜', '12:46'],
  ['PixelLord', '#5ab4ff', 'subscriber/6', 'Удачи на стриме! Kappa', '12:46'],
  ['NeonVibe', '#ff4d4d', 'subscriber/1', 'топ контент как всегда 🔥', '12:47']
];

// 'all' = the common style; otherwise one event (sub, raid…) whose own style the grid sets
let selectedEvent = 'all';
const SAME_AS_ALL = '__same';
const eventKind = () => (selectedEvent === 'all' ? 'sub' : selectedEvent);
let connection = { text: '', state: 'off' };
let appInfo = { version: '', port: 0 };
let authLogin = null;
let toastTimer;
let daAuth = { state: 'off', clientId: '' };
let daConn = { state: 'off', text: '' };

const esc = (value) =>
  String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---------- field builders (every setting input carries data-k="<key>") ----------

const card = (title, body, extra = '') => `<section class="card" ${extra}>${title ? `<h3>${title}</h3>` : ''}${body}</section>`;

const check = (key, label) =>
  `<label class="check"><input type="checkbox" data-k="${key}"><span>${label}</span></label>`;

const toggle = (key, label) =>
  `<label class="row"><span>${label}</span><input type="checkbox" class="switch" data-k="${key}"></label>`;

const slider = (key, label, min, max, unit = '') =>
  `<div class="row slider"><span>${label}</span><input type="range" data-k="${key}" min="${min}" max="${max}">` +
  `<input type="number" data-k="${key}" min="${min}" max="${max}"><em>${unit}</em></div>`;

const select = (key, label, options) =>
  `<label class="field"><span>${label}</span><select data-k="${key}">${Object.entries(options)
    .map(([value, text]) => `<option value="${esc(value)}">${text}</option>`)
    .join('')}</select></label>`;

const textField = (key, label, placeholder = '', list = '') =>
  `<label class="field"><span>${label}</span><input type="text" data-k="${key}" placeholder="${esc(placeholder)}"${
    list ? ` list="${list}"` : ''
  }></label>`;

const colorField = (key, label, clearable = false) =>
  `<div class="row color"><span>${label}</span>${
    clearable ? `<button class="mini-btn" data-clear="${key}" title="${L('Как в теме')}">×</button>` : ''
  }<input type="color" data-k="${key}"></div>`;

const chips = (key, label, placeholder) =>
  `<div class="field"><span>${label}</span><div class="chips" data-chips="${key}"><input type="text" placeholder="${esc(
    placeholder
  )}"></div></div>`;

const previewCard = () =>
  card(
    L('Предпросмотр чата'),
    `<div class="pvwrap"><div class="pvchat" data-live-theme></div></div>`,
    'data-grow'
  );

// ---------- pages ----------

const RETRO_COLORS = [
  ['#39ff14', 'Зелёный'],
  ['#ffb000', 'Янтарный'],
  ['#00e5ff', 'Голубой'],
  ['#4d8bff', 'Синий'],
  ['#e8e8e8', 'Белый'],
  ['#ff4fd8', 'Розовый'],
  ['#ff3b3b', 'Красный']
];

const REPORT_COLORS = [
  ['#ff3a3a', 'Красный'],
  ['#ffb000', 'Янтарный'],
  ['#39ff14', 'Зелёный'],
  ['#00e5ff', 'Голубой'],
  ['#4d8bff', 'Синий'],
  ['#b48cff', 'Фиолетовый'],
  ['#e8e8e8', 'Белый']
];

const swatches = (key, colors) =>
  `<div class="swatches">${colors
    .map(([color, name]) => `<button class="swatch" data-swatch="${key}" data-color="${color}" title="${L(name)}" style="--sw:${color}"></button>`)
    .join('')}</div>`;

const eventColorsCard = () =>
  `<div data-show-style-not="custom theme">${card(
    L('Цвет по событию'),
    toggle('evcol', L('Свой цвет у каждого события')) +
      `<div class="evcolors">${ALERT_EVENTS.map(
        ([kind, title]) =>
          `<label class="row"><i class="evi" data-ek="${kind}">${ALERT_ICONS[kind]}</i><span>${title}</span><input type="color" data-k="ec_${kind}"></label>`
      ).join('')}</div>
      <p class="hint">${L('Меняет основной цвет плашки: рамку, свечение и текст. Когда выключено, «Отчёт SS13» и «Ретро» берут цвет из своих карточек ниже.')}</p>`
  )}</div>`;

const reportCard = () =>
  `<div data-show-style="report">${card(
    L('Цвет отчёта SS13'),
    colorField('repcol', L('Основной цвет')) +
      swatches('repcol', REPORT_COLORS) +
      `<p class="hint">${L('Рамка, свечение, текст отчёта и уголки. Заголовок «Central Command Report» остаётся светлым.')}</p>`
  )}</div>`;

// Shared by the "Retro terminal" theme and the "Retro" alert style; the same data-k inputs stay in sync.
const retroCard = (wrapper) =>
  `<div ${wrapper}>${card(
    L('Ретро-схема'),
    colorField('rcol', L('Цвет')) + swatches('rcol', RETRO_COLORS) +
      toggle('tfx', L('Эффект печати (как в консоли AnroxComputer)')) +
      slider('tfxSpeed', L('Скорость печати'), 15, 200, L('симв/с')) +
      toggle('tfxSnd', L('Звук клавиш')) +
      slider('tfxVol', L('Громкость клавиш'), 0, 100, '%') +
      check('tfxObs', L('Звук клавиш и в OBS-источниках')) +
      `<p class="hint">${L('Печатаются только новые сообщения и оповещения. Без галочки выше звук клавиш играет только в программе, чтобы в OBS он не дублировался.')}</p>
      <button class="btn ghost wide" data-retro-demo>${L('Показать демо в оверлее')}</button>`
  )}</div>`;

function mainPage() {
  return `<div class="cols">
    <div class="col">
      ${card(
        L('Подключение к Twitch'),
        textField('channel', L('Канал(ы) Twitch (несколько — через запятую)'), 'yourchannel') +
          `<div class="conn"><span class="dot" data-status-dot></span><span data-status-text></span>
          <span class="sp"></span>
          <button class="btn" id="btn-connect"></button></div>` +
          toggle('demo', L('Демо-режим (примеры сообщений вместо канала)'))
      )}
      ${card(
        L('Язык и тема'),
        select('lang', 'Язык / Language', { ru: 'Русский', en: 'English' }) + select('theme', L('Тема'), THEME_OPTIONS())
      )}
      ${card(L('Запуск'), check('auto', L('Запускать вместе с Windows')) + check('trayStart', L('Запускать свёрнутым в трей')))}
      ${card(
        L('Основные настройки чата'),
        slider('max', L('Максимум сообщений'), 5, 100) + slider('life', L('Время показа сообщения (0 — всегда)'), 0, 120, L('сек.'))
      )}
      ${card(
        L('Окно оверлея'),
        `<div class="row"><span>${L('Размер окна (ширина x высота)')}</span><input type="text" id="wh" class="short"></div>
        <div class="btns">
          <button class="btn ghost" id="btn-fit">${L('Вписать в экран')}</button>
          <button class="btn ghost" id="btn-lock"></button>
          <button class="btn ghost" id="btn-sounds">${L('Папка звуков')}</button>
        </div>` +
          slider('pb', L('Отступ снизу (над панелью задач)'), 0, 200, 'px') +
          check('bd', L('Показать границы окна (для настройки)'))
      )}
    </div>
    <div class="col">${previewCard()}</div>
  </div>`;
}

function chatPage() {
  return `<div class="cols">
    <div class="col">
      ${card(
        L('Отображение сообщений'),
        check('ts', L('Показывать время сообщений')) +
          check('nc', L('Цвета ников из Twitch')) +
          select('align', L('Порядок сообщений'), { bottom: L('Снизу вверх'), top: L('Сверху вниз') })
      )}
      ${card(L('Скрытие'), check('hideCmd', L('Скрывать !команды')) + check('hideBots', L('Скрывать ботов')))}
      ${card(
        L('Фильтрация'),
        chips('ignoreNames', L('Игнорируемые ники'), L('Введите ник и нажмите Enter')) +
          chips('ignore', L('Игнорируемые слова'), L('Введите слово и нажмите Enter')) +
          chips('hl', L('Подсвечиваемые слова'), L('Введите слово и нажмите Enter'))
      )}
      ${card(
        L('Упоминания и тишина'),
        toggle('only', L('Показывать только упоминания и подсвеченные')) +
          slider('idle', L('Прятать чат при тишине (0 — нет)'), 0, 120, L('сек.'))
      )}
    </div>
    <div class="col">${previewCard()}</div>
  </div>`;
}

function lookPage() {
  return `<div class="cols look">
    <div class="col">
      ${card(L('Выбор темы'), '<div class="tgrid" id="tgrid"></div>')}
      ${card(
        L('Настройка темы'),
        `<div class="grid2">
          <div>
            ${textField('font', L('Шрифт (пусто — как в теме)'), L('как в теме'), 'fontlist')}
            ${slider('fs', L('Размер шрифта'), 12, 48, 'px')}
            ${colorField('tc', L('Цвет текста'))}
            ${colorField('ncol', L('Цвет ников'), true)}
            ${colorField('bg', L('Цвет фона'))}
            ${slider('bgo', L('Прозрачность фона'), 0, 100, '%')}
          </div>
          <div>
            ${select('layout', L('Вид сообщения'), { inline: L('В строку: ник и текст'), stacked: L('Ник сверху, текст снизу') })}
            ${colorField('ac', L('Акцентный цвет'))}
            ${slider('rad', L('Радиус углов'), 0, 30, 'px')}
            ${slider('bw', L('Толщина рамки'), 0, 6, 'px')}
            <div class="row"><span>${L('CSS темы')}</span><button class="btn ghost" data-css-editor="css">${L('Открыть редактор')}</button></div>
            <div data-show="cyber">${select('cv', L('Киберпанк: вариант'), {
              classic: L('Классика (жёлтый)'),
              edge: L('Эджраннеры (розово-голубой)'),
              phone: L('Меню телефона (тёмный)')
            })}</div>
            <div data-show="cyber">${select('glitch', L('Глитч'), {
              always: L('Постоянно'),
              enter: L('Только при появлении сообщения'),
              off: L('Выключен')
            })}</div>
            <div data-show="cyber ss13">${slider('pbo', L('Непрозрачность плашек'), 20, 100, '%')}</div>
            <div data-show="glass glass2">${slider('gtint', L('Тонировка стекла'), 0, 80, '%')}</div>
            <div data-show="glass2">
              ${select('gsrc', L('Liquid Glass: фон берётся из'), {
                window: L('Окна игры (без отражения себя)'),
                screen: L('Всего экрана (может отражать сам себя)')
              })}
              <div id="gwin-box">
                <div class="row"><span>${L('Окно')}</span><select id="gwin-select"></select>
                  <button class="mini-btn" id="gwin-refresh" title="${L('Обновить список')}">↻</button></div>
                <img id="gwin-thumb" alt="">
                <p class="hint">${L('Стекло снимает только это окно, поэтому не видит само себя, а OBS видит чат как обычно. Игра должна быть на весь экран или «в окне без рамки» на том же мониторе, что и чат.')}</p>
              </div>
              <p class="hint" id="gwin-screen-hint">${L('Весь экран включает и сам чат: стекло будет слегка отражать свои плашки. Усиление цвета в этом режиме отключено, чтобы картинка не «переливалась».')}</p>
              ${slider('gfps', L('Liquid Glass: кадров/с'), 5, 30)}
              ${slider('gblur', L('Liquid Glass: размытие'), 0, 30, 'px')}
              ${slider('glens', L('Liquid Glass: линза'), 0, 15, '%')}
            </div>
          </div>
        </div>
        <p class="hint" data-show-not="custom">${L('Цвет текста и фона, акцент, радиус и рамка действуют в теме «Своя».')}
          <a href="#" id="go-custom">${L('Включить «Свою»')}</a></p>
        <p class="hint">${L('Цвет ников используется, когда «Цвета ников из Twitch» выключены или у зрителя нет цвета.')}</p>
        <button class="btn wide ghost" id="btn-reset-theme">${L('Сбросить настройки темы')}</button>
        <datalist id="fontlist">${FONTS.map((font) => `<option value="${font}">`).join('')}</datalist>`
      )}
      ${retroCard('data-show="term"')}
    </div>
    <div class="col">${previewCard()}</div>
  </div>`;
}

function alertsPage() {
  return `<div class="cols alerts">
    <div class="col">
      ${card(
        L('События Twitch'),
        `<div class="evlist"><button data-ev="all"><i class="evi">✱</i>${L('Все оповещения')}</button>${ALERT_EVENTS.map(
          ([kind, title]) =>
            `<button data-ev="${kind}"><i class="evi" data-ek="${kind}">${ALERT_ICONS[kind]}</i>${title}</button>`
        ).join('')}</div>`
      )}
      ${card(
        L('Общие настройки'),
        `<label class="row"><span>${L('Окно оповещений')}</span><input type="checkbox" class="switch" id="sw-alerts"></label>` +
          slider('alife', L('Длительность показа'), 3, 30, L('сек.')) +
          `<button class="btn wide" id="btn-test">${L('Тест выбранного события')}</button>`
      )}
      ${card(
        L('Фолловеры (вход через Twitch)'),
        textField('cid', L('Twitch Client ID'), 'abc123…') +
          `<div class="btns"><button class="btn" id="login">${L('Войти через Twitch')}</button>
          <button class="btn ghost" id="logout">${L('Выйти')}</button></div><p class="hint" id="ast"></p>
          <div class="da-st"><span class="dot off" id="fl-dot"></span><span id="fl-text"></span></div>
          <p class="hint">${L('Фолловеры приходят с канала из поля «Канал» на вкладке «Основное». Войти нужно аккаунтом этого канала или его модератора.')}</p>`
      )}
      ${card(
        'DonationAlerts',
        `<div class="da-st"><span class="dot off" id="da-dot"></span><span id="da-text"></span></div>
        <div id="da-setup">
          <ol class="steps hint">
            <li>${L('Откройте')} <a href="#" id="da-apps">donationalerts.com/application/clients</a> ${L('и создайте приложение.')}</li>
            <li>${L('В поле Redirect URL вставьте адрес ниже.')}</li>
            <li>${L('Скопируйте сюда Client ID и Client Secret и нажмите «Подключить».')}</li>
          </ol>
          <div class="field"><span>Redirect URL</span><div class="row tight"><input type="text" id="da-redirect" readonly>
            <button class="mini-btn" data-copy="da-redirect" title="${L('Копировать')}">${ICONS.copy}</button></div></div>
          <label class="field"><span>Client ID</span><input type="text" id="da-cid" autocomplete="off"></label>
          <label class="field"><span>Client Secret</span><input type="password" id="da-secret" autocomplete="off"></label>
        </div>
        <div class="btns"><button class="btn" id="da-connect">${L('Подключить')}</button>
          <button class="btn ghost" id="da-logout">${L('Отключить')}</button></div>` +
          slider('da_min', L('Мин. сумма для оповещения'), 0, 10000) +
          `<p class="hint">${L('Сравнивается с суммой в валюте доната, 0 — показывать все.')}</p>` +
          check('da_chat', L('Показывать донаты в чате'))
      )}
    </div>
    <div class="col">
      ${card(L('Предпросмотр оповещения'), '<div class="apv" id="apv" data-live-theme></div>')}
      ${card(L('Стиль оповещения'), '<p class="hint" id="sgrid-hint"></p><div class="sgrid" id="sgrid"></div>')}
      ${eventColorsCard()}
      ${retroCard('data-show-style="retro"')}
      ${reportCard()}
      <div id="ev-text"></div>
      ${card(
        L('Свой стиль оповещения'),
        `<div class="grid2">
          <div>
            ${colorField('ab_bg', L('Цвет фона'))}
            ${slider('ab_bgo', L('Непрозрачность фона'), 0, 100, '%')}
            ${colorField('ab_bd', L('Цвет рамки и иконки'))}
            ${slider('ab_bw', L('Толщина рамки'), 0, 8, 'px')}
            ${slider('ab_rad', L('Радиус углов'), 0, 40, 'px')}
          </div>
          <div>
            ${colorField('ab_tc', L('Цвет текста'))}
            ${colorField('ab_uc', L('Цвет ника'))}
            ${textField('ab_font', L('Шрифт'), 'Segoe UI', 'fontlist')}
            ${check('ab_icon', L('Показывать иконку'))}
            <div class="row"><span>${L('CSS оповещений')}</span><button class="btn ghost" data-css-editor="acss">${L('Открыть редактор')}</button></div>
          </div>
        </div>`,
        'data-show-style="custom"'
      )}
      ${card(
        L('Звуки оповещений'),
        toggle('asnd', L('Включить звук')) +
          slider('avol', L('Громкость'), 0, 100, '%') +
          `<div id="snd-table"></div>
          <div class="btns">
            <button class="btn ghost" id="snd-folder">${L('Открыть папку звуков')}</button>
            <button class="btn ghost" id="snd-refresh">↻ ${L('Обновить список')}</button>
          </div>
          <p class="hint" id="snd-hint"></p>`
      )}
    </div>
  </div>`;
}

const SS13_ROLES = [
  ['Стример', 'c'],
  ['Модератор', 's'],
  ['VIP', 'n'],
  ['Подписчик', 'u']
];

const SS13_SAMPLES = [
  ['Captain', '#fcdf03', 'broadcaster/1', 'Экипаж, сегодня без сингулярности!'],
  ['Officer', '#dd3535', 'moderator/1', ':s Подозреваю клоуна. Задержать?'],
  ['Engineer', '#ff8b00', '', ':e Двигатель запущен'],
  ['Doctor', '#57b8f0', '', ':m Кто-нибудь видел криокапсулу?'],
  ['Assistant', '#1ecc43', '', '; дайте доступ в мостик'],
  ['Clown', '#ff7ac6', '', '\x01ACTION сигналит в гудок\x01']
];

// "I: [AnCo] - #ff9f1c", "i - AnCo - ff9f1c", ":i AnCo #ff9f1c" …
const SS13_QUICK = /^\s*:?\s*([\p{L}\p{N}]|;)\s*[:\-–—]?\s*\[?\s*([^\]\n]+?)\s*\]?\s*[-–—]?\s*(#?[0-9a-f]{6})\s*$/iu;

const ssPrefix = (key) => (key === ';' ? ';' : `:${key}`);

// The list as stored, invalid rows included, so a half-typed row does not jump around while it is edited.
function rawSsChannels() {
  if (S.ss_channels) {
    try {
      const list = JSON.parse(S.ss_channels);
      if (Array.isArray(list)) return list.map((item) => ({ key: '', name: '', color: '#ffffff', desc: '', ...item }));
    } catch {}
  }
  return SS13_DEFAULT_CHANNELS.map((item) => ({ ...item, desc: L(item.desc) }));
}

function storeSsChannels(list, rerender = false) {
  S.ss_channels = JSON.stringify(list);
  save();
  apply();
  if (rerender) renderSsChannels();
  else markSsDuplicates(list);
}

function ss13Text() {
  const parts = ssChannels().map(({ key, name }) => `${ssPrefix(key)} ${name.trim()}`);
  return L('Радио SS13 в чате: начните сообщение с префикса — ') + parts.join(', ') + '.';
}

function ss13Page() {
  return `<div class="cols">
    <div class="col">
      <section class="card" data-show-not-ss13><p class="hint" style="margin:0">${L('Команды работают в теме «Space Station 13».')}
        <a href="#" id="go-ss13">${L('Включить тему SS13')}</a></p></section>
      ${card(
        L('Рации'),
        `<p class="hint">${L('Зритель пишет команду в начале сообщения (например «:s привет»), и сообщение уходит в эту рацию. Сама команда в чате не показывается.')}</p>
        <div class="chhead"><span>${L('Команда')}</span><span>${L('Название')}</span><span>${L('Цвет')}</span><span>${L('Описание')}</span></div>
        <div id="ss-list"></div>
        <p class="hint" id="ss-dup" hidden>${L('Две рации с одной командой: сработает только первая.')}</p>
        <div class="btns">
          <button class="btn" id="ss-add">+ ${L('Добавить рацию')}</button>
          <button class="btn ghost" id="ss-reset">${L('Стандартные рации')}</button>
        </div>
        <div class="field"><span>${L('Быстро добавить строкой')}</span>
          <div class="row tight"><input type="text" id="ss-quick" placeholder="I: [AnCo] - #ff9f1c">
          <button class="btn ghost" id="ss-quick-add">${L('Добавить')}</button></div></div>
        <p class="hint">${L('Формат: команда: [название] - цвет HEX. Можно несколько через запятую. Если команда уже есть, рация обновится.')}</p>`
      )}
      ${card(L('Автоматически'), '<div class="sstable" id="ss-roles"></div>')}
      ${card(
        L('Настройки'),
        toggle('ss_radio', L('Радиокоманды в чате (; :c :s …)')) + toggle('ss_roles', L('Каналы по ролям (стример, модератор, VIP, саб)'))
      )}
      ${card(
        L('Шпаргалка для зрителей'),
        `<textarea id="ss-cheat" rows="5" spellcheck="false"></textarea>
        <div class="btns">
          <button class="btn ghost" data-copy="ss-cheat">${ICONS.copy}${L('Копировать')}</button>
          <button class="btn ghost" id="ss-cheat-auto">${L('Собрать из списка раций')}</button>
        </div>
        <p class="hint" id="ss-cheat-state"></p>
        <p class="hint">${L('Вставьте в описание стрима, панель канала или команду бота (!радио).')}</p>`
      )}
    </div>
    <div class="col">
      ${card(
        L('Попробовать'),
        `<input type="text" id="ss-try" placeholder="${esc(L(':s Нарушитель в техтоннелях!'))}">
        <div class="pvwrap ss"><div class="pvchat" id="ss-preview" data-theme="ss13"></div></div>`,
        'data-grow'
      )}
    </div>
  </div>`;
}

function renderSsChannels() {
  const box = $('ss-list');
  if (!box) return;
  const list = rawSsChannels();
  box.innerHTML = list
    .map(
      (channel, index) => `<div class="chrow" data-ch="${index}">
        <label class="chkey"><b>${channel.key === ';' ? '' : ':'}</b><input type="text" data-ch-field="key" maxlength="2" value="${esc(channel.key)}"></label>
        <input type="text" data-ch-field="name" value="${esc(channel.name)}" style="color:${HEX_COLOR.test(channel.color) ? channel.color : '#fff'}">
        <input type="color" data-ch-field="color" value="${HEX_COLOR.test(channel.color) ? channel.color : '#ffffff'}">
        <input type="text" data-ch-field="desc" value="${esc(channel.desc || '')}" placeholder="${L('описание')}">
        <button class="mini-btn" data-ch-del="${index}" title="${L('Удалить')}">×</button>
      </div>`
    )
    .join('');
  markSsDuplicates(list);
}

function markSsDuplicates(list) {
  const seen = new Map();
  let duplicate = false;
  list.forEach((channel, index) => {
    const key = String(channel.key).toLowerCase();
    const input = document.querySelector(`.chrow[data-ch="${index}"] [data-ch-field=key]`);
    const clash = Boolean(key) && seen.has(key);
    if (!seen.has(key)) seen.set(key, index);
    duplicate ||= clash;
    if (input) input.classList.toggle('bad', clash || !SS13_KEY.test(String(channel.key)));
  });
  if ($('ss-dup')) $('ss-dup').hidden = !duplicate;
}

function editSsChannel(target) {
  const row = target.closest('.chrow');
  const list = rawSsChannels();
  const channel = list[Number(row.dataset.ch)];
  if (!channel) return;
  let value = target.value;
  if (target.dataset.chField === 'key') {
    value = value.replace(/^:/, '').trim().slice(0, 1).toLowerCase();
    if (target.value !== value && document.activeElement === target) target.value = value;
    row.querySelector('.chkey b').textContent = value === ';' ? '' : ':';
  }
  channel[target.dataset.chField] = value;
  if (target.dataset.chField === 'color') row.querySelector('[data-ch-field=name]').style.color = value;
  storeSsChannels(list);
}

function nextFreeKey(list) {
  const used = new Set(list.map((channel) => String(channel.key).toLowerCase()));
  return [...'abdfghijklopqrwxz0123456789'].find((key) => !used.has(key)) || '';
}

function addSsChannels(text) {
  const list = rawSsChannels();
  const added = [];
  const failed = [];
  for (const part of text.split(/[,\n]+/).map((item) => item.trim()).filter(Boolean)) {
    const match = part.match(SS13_QUICK);
    if (!match) {
      failed.push(part);
      continue;
    }
    const key = match[1].toLowerCase();
    const color = `#${match[3].replace('#', '').toLowerCase()}`;
    const existing = list.find((channel) => String(channel.key).toLowerCase() === key);
    if (existing) Object.assign(existing, { name: match[2], color });
    else list.push({ key, name: match[2], color, desc: '' });
    added.push(`${ssPrefix(key)} [${match[2]}]`);
  }
  if (added.length) storeSsChannels(list, true);
  if (failed.length) notify(L('Не понял: ') + failed.join(', ') + L('. Пример: I: [AnCo] - #ff9f1c'));
  else if (added.length) notify(L('Добавлено: ') + added.join(', '));
  return !failed.length;
}

function renderSsRoles() {
  const box = $('ss-roles');
  if (!box) return;
  const channels = ssChannels();
  box.innerHTML =
    SS13_ROLES.map(([role, key]) => {
      const channel = channels.find((item) => item.key.toLowerCase() === key);
      const target = channel
        ? `<b style="color:${channel.color}">[${esc(channel.name)}]</b>`
        : `<span class="hint">${L('рация')} :${key} ${L('удалена — общий канал')}</span>`;
      return `<div class="ssrow wide"><span>${L(role)}</span>${target}<span class="hint">${L('без команды')}</span></div>`;
    }).join('') +
    `<div class="ssrow wide"><span>${L('Сообщение на «?»')}</span><b>${L('спрашивает')}</b></div>
    <div class="ssrow wide"><span>${L('Сообщение на «!»')}</span><b>${L('восклицает')}</b></div>
    <div class="ssrow wide"><span><kbd>/me</kbd></span><b>* ${L('действие')}</b></div>`;
}

function renderSsCheat() {
  const area = $('ss-cheat');
  if (!area) return;
  if (document.activeElement !== area) area.value = S.ss_cheat || ss13Text();
  $('ss-cheat-state').textContent = S.ss_cheat
    ? L('Текст изменён вручную. Новые рации в него сами не попадут — нажмите «Собрать из списка раций».')
    : L('Текст собирается из списка раций автоматически. Можно отредактировать его вручную.');
}

function renderSs13() {
  const box = $('ss-preview');
  if (!box) return;
  box.dataset.cv = S.cv;
  box.dataset.layout = S.layout;
  const typed = $('ss-try').value.trim();
  const samples = [...SS13_SAMPLES.map(([name, color, badges, text]) => [name, color, badges, L(text)])];
  if (typed) samples.push([L('Вы'), '#ffffff', '', typed]);
  const saved = S.theme;
  S.theme = 'ss13';
  box.replaceChildren(
    ...samples.map(([name, color, badges, raw]) => {
      let text = raw;
      let action = false;
      if (text.startsWith('\x01ACTION ')) {
        text = text.slice(8).replace(/\x01$/, '');
        action = true;
      } else if (/^\/me\s/i.test(text)) {
        text = text.slice(4);
        action = true;
      }
      const radio = !action && S.ss_radio ? parseRadioPrefix(text) : null;
      if (radio) text = text.slice(radio.length);
      return buildMessage({ name, login: name.toLowerCase(), color, text, action, radio, tags: { badges }, time: '12:45' });
    })
  );
  S.theme = saved;
  for (const node of document.querySelectorAll('[data-show-not-ss13]')) node.hidden = S.theme === 'ss13';
  renderSsRoles();
  renderSsCheat();
}

const TIPPY_SAMPLE = 'Привет! Похоже, вы пытаетесь провести стрим. Вам помочь?';
let tippyPreview = null;

function tippyPage() {
  const roles = [
    ['tp_r_all', L('Все зрители')],
    ['tp_r_sub', L('Подписчики')],
    ['tp_r_vip', 'VIP'],
    ['tp_r_mod', L('Модераторы')],
    ['tp_r_bc', L('Стример')]
  ];
  return `<div class="cols">
    <div class="col">
      ${card(
        L('Типпи'),
        `<p class="hint">${L('Клоун Типпи из StarHorizon: зритель пишет в чат команду с текстом, Типпи вразвалочку выходит из-за края экрана и говорит это в облачке, как в игре. Несколько сообщений идут по очереди.')}</p>
        <label class="row"><span>${L('Окно Типпи поверх экрана')}</span><input type="checkbox" class="switch" id="sw-tippy"></label>
        <p class="hint">${L('Окно на весь монитор с чатом, клики проходят сквозь него. Для зрителей стрима добавьте источник «Типпи» со вкладки OBS.')}</p>
        <label class="field"><span>${L('Текст для теста')}</span><input type="text" id="tp-test-text" placeholder="${esc(L(TIPPY_SAMPLE))}"></label>
        <button class="btn wide" id="tp-test">${L('Показать тест на экране и в OBS')}</button>`
      )}
      ${card(
        L('Команда в чате'),
        textField('tp_cmd', L('Команда (несколько — через запятую)'), '!типпи, !tippy') +
          `<p class="hint">${L('Пример: «!типпи всем привет» — Типпи скажет «всем привет».')}</p>
          <div class="field"><span>${L('Кто может вызывать')}</span></div>` +
          roles.map(([key, label]) => check(key, label)).join('') +
          slider('tp_cd', L('Пауза между любыми вызовами'), 0, 600, L('сек.')) +
          slider('tp_ucd', L('Пауза для одного зрителя'), 0, 1800, L('сек.')) +
          slider('tp_max', L('Максимальная длина текста'), 20, 500) +
          `<p class="hint">${L('Стример и модераторы вызывают без пауз.')}</p>`
      )}
      ${card(
        L('Персонаж, облачко и звук'),
        select('tp_char', L('Персонаж'), { clown: L('Клоун (Space Station 14)'), cat: L('Котик (Frontier)') }) +
          check('tp_nick', L('Показывать ник зрителя в облачке')) +
          toggle('tp_snd', L('Звук шагов (у котика — мяуканье)')) +
          slider('tp_vol', L('Громкость'), 0, 100, '%')
      )}
      ${card(
        L('Кастомный Типпи'),
        `<p class="hint">${L('Зритель сам даёт картинку и звук ссылками: «!кастомтиппи https://…/кот.gif https://…/мяу.mp3 всем привет». Ссылки в любом порядке, звук необязателен. Картинка заменяет клоуна, звук заменяет звук шагов (каждый шаг до 3 с).')}</p>
        <p class="hint warn">${L('Картинки и звуки зрителей попадают в эфир сразу, без проверки. Модераторы могут быстро остановить: «!кастомтиппи-стоп», выключить: «!кастомтиппи-выкл», включить: «!кастомтиппи-вкл».')}</p>` +
          toggle('tpc_on', L('Команда включена')) +
          textField('tpc_cmd', L('Команда (несколько — через запятую)'), '!кастомтиппи, !ctippy') +
          `<div class="field"><span>${L('Кто может вызывать')}</span></div>` +
          roles.map(([key, label]) => check(key.replace('tp_', 'tpc_'), label)).join('') +
          slider('tpc_cd', L('Пауза между любыми вызовами'), 0, 600, L('сек.')) +
          slider('tpc_ucd', L('Пауза для одного зрителя'), 0, 1800, L('сек.')) +
          slider('tpc_size', L('Размер картинки'), 64, 400, 'px') +
          chips('tpc_ban', L('Запрещённые зрители'), L('Введите ник и нажмите Enter')) +
          `<button class="btn ghost wide" id="tpc-stop">${L('Скрыть текущего Типпи и очистить очередь')}</button>
          <div class="field"><span>${L('Тест')}</span></div>
          <input type="text" id="tpc-test-image" placeholder="${L('Ссылка на картинку (png, gif, webp, jpg)')}">
          <input type="text" id="tpc-test-sound" placeholder="${L('Ссылка на звук (mp3, ogg, wav), необязательно')}" style="margin-top:6px">
          <button class="btn wide" id="tpc-test" style="margin-top:8px">${L('Показать кастомного Типпи')}</button>`
      )}
      <p class="hint">${L('Спрайты клоуна и котика, звуки шагов и фон облачка взяты из StarHorizon (Space Station 14 / Frontier), лицензия CC-BY-SA 3.0; мяуканье — CC-BY 3.0 (TRNGLE, freesound.org).')}</p>
    </div>
    <div class="col">
      ${card(
        L('Предпросмотр'),
        `<div class="tp-preview" id="tp-preview"></div>
        <button class="btn ghost wide" id="tp-preview-play">▶ ${L('Проиграть здесь')}</button>`,
        'data-grow'
      )}
      ${card(L('Последние кастомные Типпи'), '<div id="tpc-recent"><p class="hint">—</p></div>')}
    </div>
  </div>`;
}

function vrchatPage() {
  return `<div class="cols">
    <div class="col">
      ${card(
        L('Чатбокс VRChat'),
        `<p class="hint">${L('Сообщения и оповещения Twitch появляются в чатбоксе над вашим аватаром, его видят все в инстансе. Работает и в VR, и на ПК.')}</p>` +
          toggle('vrc_on', L('Отправлять в чатбокс VRChat')) +
          check('vrc_chat', L('Сообщения чата')) +
          check('vrc_alerts', L('Оповещения (подписки, рейды, биты, фолловеры, донаты)')) +
          check('vrc_sfx', L('Звук уведомления чатбокса')) +
          `<p class="hint">${L('В VRChat включите OSC: меню действий (Action Menu) → Options → OSC → Enabled.')}</p>`
      )}
      ${card(
        L('Что попадает в чатбокс'),
        textField('vrc_fmt', L('Формат строки ({nick} — ник, {text} — сообщение)'), '{nick}: {text}') +
          select('vrc_role', L('Чьи сообщения'), {
            all: L('Все зрители'),
            sub: L('Подписчики, VIP, модераторы и стример'),
            vip: L('VIP, модераторы и стример'),
            mod: L('Только модераторы и стример')
          }) +
          check('vrc_cmd', L('Не отправлять команды (сообщения с «!»)')) +
          slider('vrc_lines', L('Сообщений в чатбоксе сразу'), 1, 9) +
          slider('vrc_int', L('Обновлять не чаще, чем раз в'), 2, 10, L('сек.')) +
          `<p class="hint">${L('В чатбоксе помещается 144 символа и до 9 строк: показываются самые новые сообщения, что влезают. Оповещение показывается отдельно 6 секунд. VRChat глушит чатбоксы, которые обновляются слишком часто, поэтому быстрее чем раз в 2 секунды нельзя.')}</p>`
      )}
    </div>
    <div class="col">
      ${card(
        L('Проверка'),
        `<label class="field"><span>${L('Текст')}</span><input type="text" id="vrc-test-text" placeholder="${esc(L('Привет из Twitch Chat!'))}"></label>
        <button class="btn wide" id="vrc-test">${L('Отправить в чатбокс')}</button>
        <div class="field"><span>${L('Последнее отправленное')}</span></div>
        <pre class="vrc-last" id="vrc-last">—</pre>
        <p class="hint" id="vrc-status"></p>`
      )}
      ${card(
        L('Подключение'),
        textField('vrc_host', L('Адрес'), '127.0.0.1') +
          textField('vrc_port', L('Порт'), '9000') +
          `<p class="hint">${L('Обычно менять не нужно: VRChat слушает 127.0.0.1, порт 9000. Другой адрес нужен, если VRChat запущен на другом компьютере.')}</p>`
      )}
    </div>
  </div>`;
}

function renderVrcState(state) {
  if (!state || !$('vrc-last')) return;
  $('vrc-last').textContent = state.text || '—';
  $('vrc-status').textContent = state.error
    ? `${L('Ошибка отправки')}: ${state.error}`
    : state.sentAt
      ? `${L('Отправлено в')} ${new Date(state.sentAt).toTimeString().slice(0, 8)}`
      : '';
  $('vrc-status').classList.toggle('warn', Boolean(state.error));
}

function obsPage() {
  const source = (id, icon, title, size) =>
    `<div class="obs-src">
      <div class="obs-ico">${icon}</div>
      <div>
        <h4>${title}</h4>
        <div class="row"><input type="text" id="${id}" readonly><button class="btn ghost" data-copy="${id}">${ICONS.copy}${L('Копировать')}</button></div>
        <p class="hint">${L('Рекомендуемый размер')}: ${size} · ${L('Прозрачный фон: включён')}</p>
      </div>
    </div>`;
  return `<div class="page-scroll">
    ${card(
      L('Добавьте источники в OBS Studio'),
      `<p class="hint">${L('В OBS: Источники → + → Браузер, вставьте адрес. У источника оповещений включите «Управлять звуком через OBS», чтобы зрители слышали звуки.')}</p>` +
        source('obs-chat', ICONS.twitch, `1. ${L('Источник: Чат')}`, '520 × 700') +
        source('obs-alerts', ICONS.alerts, `2. ${L('Источник: Оповещения')}`, '580 × 340') +
        source('obs-tippy', ICONS.tippy, `3. ${L('Источник: Типпи')}`, L('как у сцены, например 1920 × 1080'))
    )}
    ${card(
      `<i class="hico">${ICONS.info}</i>${L('Важно')}`,
      `<p class="hint">${L('Программа должна оставаться запущенной, настройки применяются в OBS сразу.')}<br>${L(
        'В источнике «Браузер» тема Liquid Glass показывается как «Стекло»: браузер OBS не видит игру под чатом.'
      )}</p>`
    )}
  </div>`;
}

function settingsPage() {
  const state = (label, id) => `<div class="srow"><span>${label}</span><b id="${id}"></b></div>`;
  return `<div class="cols">
    <div class="col">
      ${card(
        L('Общие'),
        select('lang', 'Язык / Language', { ru: 'Русский', en: 'English' }) +
          check('auto', L('Запускать вместе с Windows')) +
          check('trayStart', L('Запускать свёрнутым в трей'))
      )}
      ${card(
        L('Обновления'),
        toggle('upAuto', L('Проверять обновления автоматически')) +
          `<p class="hint" id="up-status"></p>
          <div class="btns">
            <button class="btn ghost" id="up-check">${L('Проверить сейчас')}</button>
            <button class="btn ghost" id="news-open">${L('Что нового')}</button>
          </div>`
      )}
      ${card(
        L('Импорт / экспорт настроек'),
        `<button class="btn ghost wide" id="btn-export">${ICONS.download}${L('Экспорт настроек')}</button>
        <button class="btn ghost wide" id="btn-import">${ICONS.upload}${L('Импорт настроек')}</button>`
      )}
      ${card(L('Сброс настроек'), `<button class="btn danger wide" id="btn-reset">${L('Сбросить все настройки')}</button>`)}
      ${card('', `<button class="btn ghost wide" id="btn-quit">${L('Закрыть программу')}</button>`)}
    </div>
    <div class="col">
      ${card(
        L('Состояние'),
        state(L('Подключение к Twitch'), 'st-conn') +
          state(L('Канал'), 'st-channel') +
          state(L('Вход Twitch'), 'st-login') +
          state('DonationAlerts', 'st-da') +
          state(L('Версия приложения'), 'st-ver') +
          state(L('Обновления'), 'st-up') +
          state(L('Локальный сервер'), 'st-server') +
          state(L('Порт сервера'), 'st-port')
      )}
      ${card(
        L('Горячие клавиши'),
        [
          ['Ctrl+Alt+C', L('Клик сквозь окно вкл/выкл')],
          ['Ctrl+Alt+H', L('Спрятать / показать чат')],
          ['Ctrl+Alt+X', L('Очистить чат')],
          ['Ctrl+Alt+T', L('Следующая тема')],
          ['Ctrl+Alt+Shift+Q', L('Закрыть программу')]
        ]
          .map(([keys, text]) => `<div class="srow"><span>${text}</span><kbd>${keys}</kbd></div>`)
          .join('')
      )}
    </div>
  </div>`;
}

const THEME_OPTIONS = () => ({
  transparent: L('Прозрачная (стандарт)'),
  cute: L('Милая ✿'),
  cyber: L('Киберпанк (глитч)'),
  glass: L('Стекло (преломление)'),
  glass2: L('Liquid Glass (честное стекло)'),
  term: L('Ретро-терминал'),
  gothic: L('Готика'),
  mini: L('Минимализм'),
  ss13: 'Space Station 13',
  sakura: L('Сакура 🌸'),
  clouds: L('Облачка ☁'),
  kitty: L('Котики 🐾'),
  candy: L('Конфетка 🍬'),
  souls: L('Тёмное фэнтези (в духе souls-игр)'),
  nordic: L('Северная сага (нордическое RPG)'),
  jrpg: L('Пиксель-RPG (окно диалога)'),
  custom: L('Своя')
});

const THEME_SHORT = () => ({
  transparent: L('Прозрачная'),
  cute: L('Милая'),
  cyber: L('Киберпанк'),
  glass: L('Стекло'),
  glass2: 'Liquid Glass',
  term: L('Ретро-терминал'),
  gothic: L('Готика'),
  mini: L('Минимализм'),
  ss13: 'Space Station 13',
  sakura: L('Сакура'),
  clouds: L('Облачка'),
  kitty: L('Котики'),
  candy: L('Конфетка'),
  souls: L('Тёмное фэнтези'),
  nordic: L('Северная сага'),
  jrpg: L('Пиксель-RPG'),
  custom: L('Своя')
});

// ---------- build ----------

function buildControl() {
  document.title = L('Twitch Chat — управление');
  $('tabs').innerHTML = TABS.map(
    ([id, title], index) => `<button class="tab${index ? '' : ' on'}" data-tab="${id}">${ICONS[id]}<span>${title}</span></button>`
  ).join('');
  const pages = { main: mainPage, chat: chatPage, look: lookPage, alerts: alertsPage, tippy: tippyPage, ss13: ss13Page, obs: obsPage, vrchat: vrchatPage, settings: settingsPage };
  $('pages').innerHTML = TABS.map(
    ([id], index) => `<section class="page" data-page="${id}"${index ? ' hidden' : ''}>${pages[id]()}</section>`
  ).join('');
  $('cssdlg-close').textContent = L('Готово');
  $('ct-state').textContent = '';

  wireControl();
  renderSsChannels();
  buildEventText();
  syncControl();
  loadDynamicState();
}

/* ---------- what's new & updates ---------- */

const WELCOME_POINTS = [
  'Чат поверх игры: 17 тем, фильтры, подсветка слов, несколько каналов.',
  'Оповещения о подписках, рейдах, битах, фолловерах и донатах DonationAlerts.',
  'Ссылки для OBS — вкладка «OBS».',
  'Клоун Типпи из StarHorizon по команде из чата — вкладка «Типпи».',
  'Программа сама проверяет обновления и предлагает их поставить.'
];

let changelog = { versions: [], version: '', firstRun: false };
let updateState = { status: 'idle' };
let updatePromptShownFor = '';

function versionAbove(candidate, base) {
  const a = String(candidate).split('.').map(Number);
  const b = String(base || '0.0.0').split('.').map(Number);
  for (let index = 0; index < 3; index += 1) if ((a[index] || 0) !== (b[index] || 0)) return (a[index] || 0) > (b[index] || 0);
  return false;
}

function noteList(lines) {
  const list = createEl('ul', 'notes');
  for (const line of lines) list.append(createEl('li', '', line));
  return list;
}

function showNews(versions, welcome) {
  const body = $('news-body');
  body.textContent = '';
  $('news-title').textContent = welcome ? L('Добро пожаловать в Twitch Chat Overlay!') : L('Что нового');
  if (welcome) body.append(noteList(WELCOME_POINTS.map((line) => L(line))));
  for (const entry of versions) {
    body.append(createEl('h4', '', `${L('Версия')} ${entry.version}${entry.date ? ` · ${entry.date}` : ''}`));
    body.append(entry.notes && entry.notes.length ? noteList(entry.notes) : createEl('p', 'hint', L('Мелкие исправления.')));
  }
  if (!versions.length && !welcome) body.append(createEl('p', 'hint', L('Список изменений появляется в собранной программе.')));
  $('newsdlg').showModal();
}

async function loadChangelog() {
  try {
    changelog = await api.changelog();
  } catch {
    return;
  }
  const current = changelog.version;
  if (!changelog.versions.length || S.lastSeenVersion === current) return;
  // first start: welcome + this version; after an update: everything newer than the last version seen
  const fresh = S.lastSeenVersion
    ? changelog.versions.filter((entry) => versionAbove(entry.version, S.lastSeenVersion) && !versionAbove(entry.version, current))
    : changelog.versions.filter((entry) => entry.version === current);
  showNews(fresh.slice(0, 10), changelog.firstRun || !S.lastSeenVersion);
}

function markNewsSeen() {
  if (changelog.version && S.lastSeenVersion !== changelog.version) {
    S.lastSeenVersion = changelog.version;
    save();
  }
}

function updateStatusText(state) {
  switch (state.status) {
    case 'dev':
      return L('Запуск из исходников — обновления выключены.');
    case 'checking':
      return L('Проверяю обновления…');
    case 'latest':
      return L('Установлена последняя версия.');
    case 'available':
      return `${L('Доступна версия')} ${state.latest}.`;
    case 'downloading':
      return `${L('Загрузка обновления')}: ${state.percent || 0}%`;
    case 'ready':
      return `${L('Версия')} ${state.latest} ${L('загружена — перезапустите программу, чтобы установить.')}`;
    case 'error':
      return `${L('Не удалось проверить обновления')}: ${state.error || ''}`;
    default:
      return state.mode === 'portable' ? L('Portable-версия: новая версия скачивается вручную.') : L('Проверка ещё не выполнялась.');
  }
}

function renderUpdateDialog(state) {
  const portable = state.mode === 'portable';
  $('up-title').textContent =
    state.status === 'ready' ? `${L('Версия')} ${state.latest} ${L('готова к установке')}` : `${L('Доступна новая версия')} ${state.latest}`;
  const body = $('up-body');
  body.textContent = '';
  body.append(createEl('p', 'hint', `${L('Сейчас установлена')} ${state.current}.`));
  if (state.notes && state.notes.length) body.append(noteList(state.notes.slice(0, 12)));
  if (portable) body.append(createEl('p', 'hint', L('Это portable-версия: она не умеет обновлять себя. Скачайте установщик — дальше программа будет обновляться сама, настройки сохранятся.')));
  $('up-progress').hidden = state.status !== 'downloading';
  $('up-bar').style.width = `${state.percent || 0}%`;

  const buttons = $('up-buttons');
  buttons.textContent = '';
  const button = (text, className, action) => {
    const node = createEl('button', `btn ${className}`, text);
    node.onclick = action;
    buttons.append(node);
  };
  if (state.status === 'available') {
    button(L('Пропустить эту версию'), 'ghost', () => {
      S.upSkip = state.latest;
      save();
      $('updlg').close();
    });
    button(L('Позже'), 'ghost', () => $('updlg').close());
    if (portable) {
      button(L('Открыть страницу'), 'ghost', () => api.updatePage());
      button(L('Скачать установщик'), '', () => api.updateDownload());
    } else {
      button(L('Обновить'), '', () => api.updateDownload());
    }
  } else if (state.status === 'downloading') {
    button(L('Скрыть'), 'ghost', () => $('updlg').close());
  } else if (state.status === 'ready') {
    button(L('Позже'), 'ghost', () => $('updlg').close());
    button(L('Перезапустить и установить'), '', () => api.updateInstall());
  } else {
    button(L('Закрыть'), 'ghost', () => $('updlg').close());
  }  // Enter / Space act on the main action, never on "skip"
  if (buttons.lastElementChild) buttons.lastElementChild.autofocus = true;
}

function setUpdateState(state, manual = false) {
  updateState = state || { status: 'idle' };
  if ($('up-status')) $('up-status').textContent = updateStatusText(updateState);
  if ($('st-up')) $('st-up').textContent = updateState.latest && ['available', 'downloading', 'ready'].includes(updateState.status) ? `→ ${updateState.latest}` : updateStatusText(updateState).replace(/\.$/, '');
  const dialog = $('updlg');
  if (dialog.open) renderUpdateDialog(updateState);
  if (updateState.status === 'available' && !dialog.open) {
    const skipped = S.upSkip === updateState.latest && !manual;
    if (!skipped && (manual || updatePromptShownFor !== updateState.latest)) {
      updatePromptShownFor = updateState.latest;
      renderUpdateDialog(updateState);
      dialog.showModal();
    }
  }
  if (updateState.status === 'ready' && !dialog.open && manual) {
    renderUpdateDialog(updateState);
    dialog.showModal();
  }
}

function loadDynamicState() {
  api.updateState().then((state) => setUpdateState(state));
  api.onUpdate((state) => setUpdateState(state));
  loadChangelog();
  api.statusGet().then((status) => controlStatus(status.text || L('Не подключено'), status.state || 'off'));
  api.appInfo().then((info) => {
    appInfo = info;
    $('ver').textContent = `v${info.version}`;
    setClickThroughState(info.clickThrough);
    $('da-redirect').value = info.redirectUri;
    const base = `http://127.0.0.1:${info.port}/?obs=`;
    $('obs-chat').value = `${base}chat`;
    $('obs-alerts').value = `${base}alerts`;
    $('obs-tippy').value = `${base}tippy`;
    renderState();
  });
  api.size().then(([width, height]) => {
    $('wh').value = `${width}x${height}`;
  });
  api.authStatus().then(setAuth);
  api.followStateGet().then(setFollowState);
  api.onFollowState(setFollowState);
  api.daStatus().then(setDaAuth);
  api.daStateGet().then(setDaConn);
  api.onDa(setDaAuth);
  api.onDaState(setDaConn);
  api.onAuth(setAuth);
  api.onStatus((status) => controlStatus(status.text, status.state));
  api.onClickThrough(setClickThroughState);
  api.onWinState((maximized) => document.body.classList.toggle('maxed', maximized));
  refreshAlertWindowState();
  refreshTippyWindowState();
  buildSoundSelect();
}

function refreshTippyWindowState() {
  api.tippyWinState().then((open) => {
    $('sw-tippy').checked = open;
  });
}

function refreshAlertWindowState() {
  api.alertWinState().then((open) => {
    $('sw-alerts').checked = open;
  });
}

// ---------- state shown in several places ----------

function controlStatus(text, state) {
  if (!state) {
    notify(text);
    return;
  }
  connection = { text, state };
  for (const node of document.querySelectorAll('[data-status-text]')) node.textContent = text;
  for (const node of document.querySelectorAll('[data-status-dot]')) node.className = `dot ${state}`;
  const live = state === 'ok' || state === 'warn';
  $('btn-connect').textContent = live ? L('Отключиться') : L('Подключиться');
  $('btn-connect').classList.toggle('ghost', live);
  renderState();
}

let followState = { state: 'off', text: '' };

function setFollowState(state) {
  followState = state || { state: 'off', text: '' };
  renderFollowState();
}

function renderFollowState() {
  if (!$('fl-text')) return;
  const { state, text } = followState;
  let line;
  if (state === 'ok') line = `${L('Фолловеры: получаю')}${text ? ` (${text})` : ''}`;
  else if (state === 'connecting') line = text ? `${L('Фолловеры')}: ${text}` : L('Фолловеры: подключение…');
  else if (state === 'error') line = `${L('Фолловеры: ошибка')} — ${text}`;
  else line = authLogin ? L('Фолловеры: подключение…') : L('Фолловеры: войдите через Twitch');
  $('fl-text').textContent = line;
  $('fl-dot').className = `dot ${state === 'ok' ? 'ok' : state === 'error' ? 'warn' : state === 'connecting' ? 'warn' : 'off'}`;
}

function setAuth(session) {
  authLogin = session ? session.login : null;
  $('ast').textContent = session ? L('Вход выполнен: ') + session.login : L('Вход не выполнен');
  renderFollowState();
  renderState();
}

function setClickThroughState(enabled) {
  $('btn-lock').textContent = `${L('Клик сквозь')}: ${enabled ? L('вкл') : L('выкл')}`;
  $('btn-lock').classList.toggle('on', Boolean(enabled));
  $('ct-state').textContent = enabled ? L('Клик сквозь включён') : '';
}

function setDaAuth(status) {
  daAuth = status || { state: 'off' };
  if (daAuth.clientId && !$('da-cid').value) $('da-cid').value = daAuth.clientId;
  $('da-secret').placeholder = daAuth.hasSecret ? L('сохранён — можно не вводить') : '';
  renderDa();
}

function setDaConn(state) {
  daConn = state || { state: 'off', text: '' };
  if (daConn.state === 'error' && daConn.text) notify(`DonationAlerts: ${daConn.text}`);
  renderDa();
}

function daSummary() {
  if (daAuth.state === 'pending') return ['warn', L('Подтвердите вход в открывшемся браузере…')];
  if (daAuth.state !== 'ok') return ['off', L('Не подключено')];
  const account = `${L('Аккаунт')}: ${daAuth.name || '?'}`;
  if (daConn.state === 'ok') return ['ok', `${account} · ${L('получаю донаты')}`];
  if (daConn.state === 'error') return ['warn', `${account} · ${L('ошибка')}: ${daConn.text}`];
  return ['warn', `${account} · ${L('Подключение…')}`];
}

function renderDa() {
  if (!$('da-text')) return;
  const [state, text] = daSummary();
  $('da-dot').className = `dot ${state}`;
  $('da-text').textContent = text;
  const signedIn = daAuth.state === 'ok';
  $('da-setup').hidden = signedIn;
  $('da-connect').hidden = signedIn;
  $('da-logout').hidden = daAuth.state === 'off';
  if ($('st-da')) $('st-da').innerHTML = `<span class="dot ${state}"></span>${esc(signedIn ? daAuth.name || L('Подключено') : text)}`;
}

function renderState() {
  if (!$('st-conn')) return;
  const live = connection.state === 'ok';
  $('st-conn').innerHTML = `<span class="dot ${connection.state}"></span>${esc(
    live ? L('Подключено') : connection.state === 'demo' ? L('Демо-режим') : connection.state === 'warn' ? L('Подключение…') : L('Не подключено')
  )}`;
  $('st-channel').textContent = S.channel || '—';
  $('st-login').textContent = authLogin || L('нет');
  $('st-ver').textContent = appInfo.version ? `v${appInfo.version}` : '—';
  $('st-server').innerHTML = appInfo.port
    ? `<span class="dot ok"></span>${L('Запущен')}`
    : `<span class="dot off"></span>${L('Не запущен')}`;
  $('st-port').textContent = appInfo.port || '—';
}

function notify(text) {
  const toast = $('toast');
  toast.textContent = text;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 4000);
}

// ---------- inputs ----------

function readField(target) {
  if (target.type === 'checkbox') return target.checked;
  if (target.type === 'range' || target.type === 'number') {
    const min = Number(target.min);
    const max = Number(target.max);
    const value = Number(target.value);
    return Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
  }
  return target.value;
}

function syncControl() {
  for (const input of document.querySelectorAll('[data-k]')) {
    if (input === document.activeElement) continue;
    const value = S[input.dataset.k];
    if (input.type === 'checkbox') input.checked = Boolean(value);
    else if (input.type === 'color') input.value = /^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff';
    else input.value = value;
  }
  renderChips();
  renderState();
}

function setSetting(key, value) {
  S[key] = value;
  save();
  apply();
  syncControl();
}

function wireControl() {
  const pages = $('pages');

  pages.addEventListener('input', (event) => {
    const target = event.target;
    const key = target.dataset.k;
    if (!key) return;
    if (target.type === 'number' && target.value === '') return;
    S[key] = readField(target);
    save();
    if (key === 'lang') {
      location.reload();
      return;
    }
    apply();
    for (const twin of document.querySelectorAll(`[data-k="${key}"]`)) {
      if (twin !== target) {
        if (twin.type === 'checkbox') twin.checked = Boolean(S[key]);
        else twin.value = S[key];
      }
    }
    renderState();
  });
  pages.addEventListener('change', (event) => {
    if (event.target.dataset.k === 'channel') api.cmd('connect');
    if (event.target.type === 'number') syncControl();
  });

  document.addEventListener('click', (event) => {
    const target = event.target.closest('button, a');
    if (!target) return;
    const { dataset } = target;
    if (dataset.tab) return showTab(dataset.tab);
    if (dataset.pickTheme) {
      return setSetting('theme', dataset.pickTheme);
    }
    if (dataset.pickStyle) {
      // with one event selected the grid sets only that event's style; "All alerts" sets the common one
      if (selectedEvent === 'all') setSetting('astyle', dataset.pickStyle);
      else setSetting(`ast_${selectedEvent}`, dataset.pickStyle === SAME_AS_ALL ? '' : dataset.pickStyle);
      return;
    }
    if (dataset.ev) {
      selectedEvent = dataset.ev;
      buildEventText();
      buildSoundSelect();
      syncControl();
      return renderControl();
    }
    if (dataset.clear) return setSetting(dataset.clear, '');
    if (dataset.swatch) return setSetting(dataset.swatch, dataset.color);
    if ('retroDemo' in dataset) return setSetting('demo', true);
    if (dataset.cssEditor) return openCssEditor(dataset.cssEditor);
    if (dataset.copy) return copyField(dataset.copy);
    if (dataset.removeChip) return removeChip(dataset.removeChip, Number(dataset.index));
    if (dataset.chDel) {
      const list = rawSsChannels();
      list.splice(Number(dataset.chDel), 1);
      return storeSsChannels(list, true);
    }
  });

  $('wmin').onclick = () => api.win('min');
  $('wmax').onclick = () => api.win('max');
  $('wclose').onclick = () => api.win('close');
  $('titlebar').ondblclick = (event) => {
    if (!event.target.closest('.wc')) api.win('max');
  };

  $('btn-connect').onclick = () => {
    // turning the demo off reconnects the channel by itself
    if (S.demo) return setSetting('demo', false);
    const live = connection.state === 'ok' || connection.state === 'warn';
    api.cmd(live ? 'disconnect' : 'connect');
  };
  $('btn-fit').onclick = () => api.fit();
  $('btn-lock').onclick = () => api.lock();
  $('btn-sounds').onclick = () => api.openSounds();
  $('btn-quit').onclick = () => api.quit();
  $('wh').onchange = (event) => {
    const [width, height] = event.target.value.split(/[xх×* ]+/).map(Number);
    if (width > 150 && height > 100) api.resize(width, height);
    else notify(L('Формат: ширина x высота, например 420x700'));
  };
  $('go-ss13').onclick = (event) => {
    event.preventDefault();
    setSetting('theme', 'ss13');
  };
  $('ss-try').addEventListener('input', renderSs13);
  $('gwin-refresh').onclick = loadGlassWindows;
  $('gwin-select').onchange = () => {
    setSetting('gwin', $('gwin-select').value);
    showGlassThumb();
  };
  $('ss-list').addEventListener('input', (event) => {
    if (event.target.dataset.chField) editSsChannel(event.target);
  });
  $('ss-add').onclick = () => {
    const list = rawSsChannels();
    list.push({ key: nextFreeKey(list), name: L('Новая рация'), color: '#ff9f1c', desc: '' });
    storeSsChannels(list, true);
    const rows = document.querySelectorAll('.chrow');
    rows[rows.length - 1].querySelector('[data-ch-field=name]').select();
  };
  $('ss-reset').onclick = () => {
    if (!confirm(L('Вернуть стандартный список раций? Свои рации удалятся.'))) return;
    S.ss_channels = '';
    save();
    apply();
    renderSsChannels();
  };
  $('ss-quick-add').onclick = () => {
    if (addSsChannels($('ss-quick').value)) $('ss-quick').value = '';
  };
  $('ss-quick').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') $('ss-quick-add').click();
  });
  $('ss-cheat').addEventListener('input', (event) => {
    S.ss_cheat = event.target.value === ss13Text() ? '' : event.target.value;
    save();
    renderSsCheat();
  });
  $('ss-cheat-auto').onclick = () => {
    S.ss_cheat = '';
    save();
    $('ss-cheat').value = ss13Text();
    renderSsCheat();
  };
  $('go-custom').onclick = (event) => {
    event.preventDefault();
    setSetting('theme', 'custom');
  };
  $('btn-reset-theme').onclick = () => {
    for (const key of THEME_KEYS) S[key] = DEFAULTS[key];
    save();
    apply();
    syncControl();
    notify(L('Настройки темы сброшены'));
  };

  $('sw-tippy').onchange = async () => {
    S.tp_on = await api.tippyWin();
    $('sw-tippy').checked = S.tp_on;
    save();
  };
  $('tp-test').onclick = () => {
    const text = $('tp-test-text').value.trim() || L(TIPPY_SAMPLE);
    api.tippyTest({ user: L('Тестовый зритель'), text, segments: [{ t: text }] });
  };
  $('tpc-stop').onclick = () => api.tippyControl('stop');
  $('vrc-test').onclick = () => api.vrcTest($('vrc-test-text').value.trim() || L('Привет из Twitch Chat!'));
  $('tpc-test').onclick = () => {
    const imageUrl = $('tpc-test-image').value.trim();
    const soundUrl = $('tpc-test-sound').value.trim();
    if (!imageUrl && !soundUrl) return notify(L('Вставьте ссылку на картинку или звук'));
    const text = $('tp-test-text').value.trim() || L(TIPPY_SAMPLE);
    api.tippyCustom({ user: L('Тестовый зритель'), login: 'test', text, segments: [{ t: text }], imageUrl, soundUrl }, true);
    notify(L('Скачиваю и показываю…'));
  };
  api.tippyMediaBase().then((base) => {
    tippyMediaBase = base;
  });
  api.tippyRecent().then(renderTippyRecent);
  if (api.vrcState) {
    api.vrcState().then(renderVrcState);
    api.onVrcState(renderVrcState);
  }
  api.onTippyRecent(renderTippyRecent);
  $('tpc-recent').addEventListener('click', (event) => {
    const button = event.target.closest('[data-ban]');
    if (button) addChips('tpc_ban', button.dataset.ban);
  });
  $('tp-preview-play').onclick = () => {
    if (!tippyPreview) tippyPreview = new TippyStage($('tp-preview'), { scale: 0.75 });
    const text = $('tp-test-text').value.trim() || L(TIPPY_SAMPLE);
    tippyPreview.enqueue({ user: L('Тестовый зритель'), text, segments: [{ t: text }] });
  };
  $('sw-alerts').onchange = async () => {
    S.alertsOn = await api.alertWin();
    $('sw-alerts').checked = S.alertsOn;
    save();
  };
  $('btn-test').onclick = () => api.alertTest(sampleAlert(eventKind()));
  $('snd-table').addEventListener('change', async (event) => {
    const kind = event.target.dataset.snd;
    if (!kind) return;
    if (event.target.value === SOUND_PICK_DIR) {
      const picked = await api.soundPickDir();
      if (picked) {
        S[`as_${kind}`] = SOUND_DIR + picked.dir;
        save();
        if (!picked.count) notify(L('В этой папке пока нет звуков (mp3, ogg, wav, m4a) — до их появления будет короткий сигнал.'));
      }
      buildSoundSelect(); // also puts the select back if the dialog was cancelled
      return;
    }
    S[`as_${kind}`] = event.target.value;
    save();
  });
  $('snd-table').addEventListener('click', async (event) => {
    const button = event.target.closest('[data-snd-play]');
    if (button) playAlertSound(button.dataset.sndPlay, true);
    const pick = event.target.closest('[data-snd-pick]');
    if (pick) assignSounds(pick.dataset.sndPick, await api.soundPick());
  });
  // drop sound files onto an alert's row (or anywhere on the table to just add them to the folder)
  const table = $('snd-table');
  table.addEventListener('dragover', (event) => {
    event.preventDefault();
    for (const row of table.querySelectorAll('.sndrow')) row.classList.toggle('drop', row.contains(event.target));
  });
  table.addEventListener('dragleave', (event) => {
    if (!table.contains(event.relatedTarget)) for (const row of table.querySelectorAll('.sndrow')) row.classList.remove('drop');
  });
  table.addEventListener('drop', async (event) => {
    event.preventDefault();
    for (const row of table.querySelectorAll('.sndrow')) row.classList.remove('drop');
    const paths = [...event.dataTransfer.files].map((file) => api.pathForFile(file)).filter(Boolean);
    if (!paths.length) return;
    const row = event.target.closest('[data-snd-row]');
    assignSounds(row ? row.dataset.sndRow : '', await api.soundImport(paths));
  });
  $('snd-folder').onclick = () => api.openSounds();
  $('snd-refresh').onclick = buildSoundSelect;
  $('login').onclick = login;
  $('logout').onclick = () => api.authLogout();
  $('da-apps').onclick = (event) => {
    event.preventDefault();
    api.daApps();
  };
  $('da-connect').onclick = async () => {
    const result = await api.daSetup($('da-cid').value, $('da-secret').value);
    if (result && result.error) notify(L('Ошибка: ') + result.error);
    else {
      $('da-secret').value = '';
      notify(L('Откроется страница DonationAlerts — разрешите доступ.'));
    }
  };
  $('da-logout').onclick = () => api.daLogout();

  $('btn-export').onclick = async () => {
    if (await api.cfgExport()) notify(L('Настройки сохранены в файл'));
  };
  $('btn-import').onclick = importSettings;
  $('btn-reset').onclick = () => {
    if (!confirm(L('Сбросить все настройки? Язык, Client ID и окно оповещений останутся.'))) return;
    const { lang, cid, alertsOn } = S;
    Object.assign(S, DEFAULTS, { lang, cid, alertsOn });
    save();
    api.cmd('connect');
    location.reload();
  };

  $('cssdlg-close').onclick = () => $('cssdlg').close();
  $('news-close').textContent = L('Понятно');
  $('news-close').onclick = () => $('newsdlg').close();
  $('newsdlg').addEventListener('close', markNewsSeen);
  $('news-open').onclick = () => showNews(changelog.versions.slice(0, 10), false);
  $('up-check').onclick = async () => {
    $('up-status').textContent = L('Проверяю обновления…');
    setUpdateState(await api.updateCheck(), true);
  };
  $('cssdlg-text').addEventListener('input', (event) => {
    S[event.target.dataset.key] = event.target.value;
    save();
    apply();
  });

  for (const box of document.querySelectorAll('[data-chips]')) {
    const input = box.querySelector('input');
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Backspace' && !input.value) {
        const list = splitChips(box.dataset.chips);
        if (list.length) removeChip(box.dataset.chips, list.length - 1);
        return;
      }
      if (event.key !== 'Enter' && event.key !== ',') return;
      event.preventDefault();
      addChips(box.dataset.chips, input.value);
      input.value = '';
    });
    input.addEventListener('blur', () => {
      if (input.value.trim()) addChips(box.dataset.chips, input.value);
      input.value = '';
    });
    box.addEventListener('click', (event) => {
      if (event.target === box) input.focus();
    });
  }

  addEventListener('focus', () => {
    buildSoundSelect();
    refreshAlertWindowState();
  });
}

let glassWindows = [];

async function loadGlassWindows() {
  try {
    glassWindows = await api.glassWindows();
  } catch {
    glassWindows = [];
  }
  const select = $('gwin-select');
  select.textContent = '';
  const names = glassWindows.map((item) => item.name);
  // keep a saved choice visible even when that window is closed right now
  if (S.gwin && !names.includes(S.gwin)) names.unshift(S.gwin);
  for (const [value, text] of [['', L('Авто — верхнее окно')], ...names.map((name) => [name, name])]) {
    const option = createEl('option', '', text.length > 60 ? `${text.slice(0, 57)}…` : text);
    option.value = value;
    select.append(option);
  }
  select.value = S.gwin;
  showGlassThumb();
}

function showGlassThumb() {
  const item = glassWindows.find((entry) => entry.name === S.gwin);
  $('gwin-thumb').src = (item && item.thumbnail) || '';
  $('gwin-thumb').hidden = !(item && item.thumbnail);
}

function renderTippyRecent(list) {
  const box = $('tpc-recent');
  if (!box) return;
  box.textContent = '';
  if (!list || !list.length) {
    box.append(createEl('p', 'hint', L('Пока никто не вызывал.')));
    return;
  }
  for (const item of list) {
    const row = createEl('div', 'tpc-row');
    const thumb = createEl('img', 'tpc-thumb');
    thumb.alt = '';
    if (item.image) thumb.src = tippyMediaUrl(item.image);
    else thumb.src = `${tippyCharacter(S.tp_char).art}down.png`;
    const info = createEl('div', 'tpc-info');
    const time = new Date(item.time).toTimeString().slice(0, 5);
    info.append(createEl('b', '', `${time} · ${item.user}`), createEl('span', '', item.text || ''));
    for (const [label, url] of [[L('картинка'), item.imageUrl], [L('звук'), item.soundUrl]]) {
      if (url) info.append(createEl('code', '', `${label}: ${url}`));
    }
    if (item.errors && item.errors.length) info.append(createEl('span', 'tpc-err', `${L('Не загрузилось')}: ${item.errors.join('; ')}`));
    row.append(thumb, info);
    if (item.login && item.login !== 'test') {
      const ban = createEl('button', 'mini-btn', '⛔');
      ban.title = L('Запретить зрителю');
      ban.dataset.ban = item.login;
      row.append(ban);
    }
    box.append(row);
  }
}

function showTab(id) {
  if (id === 'look') loadGlassWindows();
  for (const tab of document.querySelectorAll('.tab')) tab.classList.toggle('on', tab.dataset.tab === id);
  for (const page of document.querySelectorAll('.page')) page.hidden = page.dataset.page !== id;
}

async function login() {
  save();
  $('ast').textContent = L('Запрашиваю…');
  let result;
  try {
    result = await api.authStart(S.cid);
  } catch (error) {
    result = { error: String(error.message || error) };
  }
  $('ast').textContent = result.error
    ? L('Ошибка: ') + result.error
    : L('Откроется страница Twitch, подтвердите вход. Код: ') + result.code;
}

async function importSettings() {
  const imported = await api.cfgImport();
  if (!imported) return;
  if (imported.error) {
    notify(L('Не удалось прочитать файл: ') + imported.error);
    return;
  }
  let applied = 0;
  for (const key of Object.keys(DEFAULTS)) {
    if (key in imported && typeof imported[key] === typeof DEFAULTS[key]) {
      S[key] = imported[key];
      applied += 1;
    }
  }
  if (!applied) {
    notify(L('В файле нет настроек этой программы'));
    return;
  }
  save();
  api.cmd('connect');
  location.reload();
}

function copyField(id) {
  const field = $(id);
  field.select();
  navigator.clipboard.writeText(field.value).then(() => notify(L('Скопировано')));
}

function openCssEditor(key) {
  const text = $('cssdlg-text');
  text.dataset.key = key;
  text.value = S[key];
  $('cssdlg-title').textContent = key === 'css' ? L('CSS темы') : L('CSS оповещений');
  $('cssdlg-hint').textContent = key === 'css' ? '.msg{…}  .n{…}  .t{…}' : '.ap{…}  .ap-title{…}  .ap-user{…}  .rep{…}';
  $('cssdlg').showModal();
  text.focus();
}

// ---------- chips (comma-separated lists) ----------

const splitChips = (key) =>
  String(S[key] || '')
    .split(',')
    .map((word) => word.trim())
    .filter(Boolean);

function addChips(key, raw) {
  const list = splitChips(key);
  for (const word of raw.split(',').map((item) => item.trim()).filter(Boolean)) {
    if (!list.some((item) => item.toLowerCase() === word.toLowerCase())) list.push(word);
  }
  setSetting(key, list.join(', '));
}

function removeChip(key, index) {
  const list = splitChips(key);
  list.splice(index, 1);
  setSetting(key, list.join(', '));
}

function renderChips() {
  for (const box of document.querySelectorAll('[data-chips]')) {
    const key = box.dataset.chips;
    for (const chip of box.querySelectorAll('.chip')) chip.remove();
    const input = box.querySelector('input');
    splitChips(key).forEach((word, index) => {
      const chip = createEl('span', 'chip', word);
      const remove = createEl('button', '', '×');
      remove.dataset.removeChip = key;
      remove.dataset.index = index;
      chip.append(remove);
      box.insertBefore(chip, input);
    });
  }
}

// ---------- alerts: per-event text and sound ----------

function buildEventText() {
  if (selectedEvent === 'all') {
    $('ev-text').innerHTML = '';
    return;
  }
  const title = ALERT_EVENTS.find(([kind]) => kind === selectedEvent)[1];
  $('ev-text').innerHTML = card(
    `${L('Текст события')}: ${title}`,
    textField(`at_${selectedEvent}`, L('Заголовок'), ALERT_TITLES[selectedEvent]) +
      textField(`ad_${selectedEvent}`, L('Подпись'), ALERT_THANKS[selectedEvent]) +
      `<p class="hint">${L('Пусто — стандартный текст. Не используется стилями «Отчёт SS13» и «Как тема чата».')}</p>`
  );
}

// After a file was picked or dropped: copy is done by the main process; select it for the alert.
async function assignSounds(kind, result) {
  if (!result) return;
  if (result.errors.length) notify(L('Не удалось добавить: ') + result.errors.join('; '));
  if (!result.names.length) return;
  if (kind) {
    S[`as_${kind}`] = result.names[0];
    save();
  }
  await buildSoundSelect();
  notify(L('Звук добавлен в папку: ') + result.names.join(', '));
}

const SOUND_PICK_DIR = '__pickdir';

// One row per alert: which file from the single sounds folder it plays.
async function buildSoundSelect() {
  const box = $('snd-table');
  if (!box) return;
  let files = [];
  try {
    files = await api.alertFiles();
  } catch {}
  const names = files.map((file) => file.rel);
  // how many sounds each chosen folder has right now (shown next to it)
  const folderCounts = {};
  for (const [kind] of ALERT_EVENTS) {
    const value = S[`as_${kind}`] || '';
    if (value.startsWith(SOUND_DIR) && !(value in folderCounts)) {
      try {
        folderCounts[value] = (await api.soundDirFiles(value.slice(SOUND_DIR.length))).length;
      } catch {
        folderCounts[value] = 0;
      }
    }
  }
  box.replaceChildren(
    ...ALERT_EVENTS.map(([kind, title]) => {
      const key = `as_${kind}`;
      const select = createEl('select');
      select.dataset.snd = kind;
      const options = [
        [SOUND_RANDOM, L('Случайный из папки')],
        [SOUND_BEEP, L('Короткий сигнал')],
        [SOUND_NONE, L('Без звука')]
      ];
      const current = S[key] || '';
      if (current.startsWith(SOUND_DIR)) {
        const dir = current.slice(SOUND_DIR.length);
        const count = folderCounts[current];
        options.push([current, `📁 ${dir.split(/[\\/]/).filter(Boolean).pop() || dir} — ${count ? `${L('случайный из')} ${count}` : L('папка пуста или не найдена')}`]);
      }
      options.push([SOUND_PICK_DIR, `📁 ${L('Случайный из другой папки…')}`], ...names.map((name) => [name, name]));
      // a chosen file that is not in the folder right now stays selected, marked as missing
      if (current && ![SOUND_BEEP, SOUND_NONE].includes(current) && !current.startsWith(SOUND_DIR) && !names.includes(current)) {
        options.push([S[key], `${S[key]} (${L('нет в папке')})`]);
      }
      for (const [value, text] of options) {
        const option = createEl('option', '', text);
        option.value = value;
        select.append(option);
      }
      select.value = S[key] || SOUND_RANDOM;
      if (current.startsWith(SOUND_DIR)) select.title = current.slice(SOUND_DIR.length);
      const play = createEl('button', 'mini-btn');
      play.innerHTML = ICONS.play;
      play.title = L('Прослушать');
      play.dataset.sndPlay = kind;
      const pick = createEl('button', 'mini-btn', '📂');
      pick.title = L('Выбрать файл с компьютера…');
      pick.dataset.sndPick = kind;
      const row = createEl('div', 'sndrow');
      row.dataset.sndRow = kind;
      const icon = createEl('i', 'evi', ALERT_ICONS[kind]);
      icon.dataset.ek = kind;
      icon.style.color = eventColor(kind);
      row.append(icon, createEl('span', '', title), select, pick, play);
      return row;
    })
  );
  $('snd-hint').textContent = files.length
    ? L('Выберите звук для каждого оповещения. 📂 — взять файл с компьютера (или перетащите файл на строку): он скопируется в папку звуков. «Случайный» берёт любой файл из папки. У стилей «Карта ассистента» и «Типпи» свои звуки: при «Случайном» играют только они.')
    : L('Звуков пока нет: нажмите 📂 у нужного оповещения или перетащите mp3/ogg/wav/m4a на его строку. Пока вместо «Случайного» играет короткий сигнал.');
}

// ---------- previews (called from apply()) ----------

function previewMessages() {
  const nodes = PREVIEW_MESSAGES.map(([name, color, badges, rawText, time]) => {
    const text = L(rawText);
    const position = text.includes('Kappa') ? Array.from(text.slice(0, text.indexOf('Kappa'))).length : -1;
    const lower = text.toLowerCase();
    return buildMessage({
      name,
      login: name.toLowerCase(),
      color,
      emotes: position < 0 ? '' : `25:${position}-${position + 4}`,
      text,
      tags: { badges },
      time,
      highlighted: splitList(S.hl).some((word) => lower.includes(word))
    });
  });
  const event = createEl('div', 'msg ev');
  event.append(createEl('span', 't', 'NewSub' + L(' оформил(а) подписку')));
  nodes.splice(3, 0, event);
  return nodes;
}

function renderControl() {
  for (const box of document.querySelectorAll('.pvchat')) {
    box.classList.toggle('top', S.align === 'top');
    box.replaceChildren(...previewMessages());
  }

  const grid = $('tgrid');
  if (grid) {
    const names = THEME_SHORT();
    grid.replaceChildren(
      ...Object.keys(names).map((theme) => {
        const button = createEl('button', `tcard${theme === S.theme ? ' on' : ''}`);
        button.dataset.pickTheme = theme;
        const preview = createEl('div', 'tprev');
        preview.dataset.theme = theme;
        preview.dataset.cv = S.cv;
        preview.dataset.layout = S.layout;
        preview.dataset.glitch = S.glitch;
        // colorNick reads S.theme, so build the sample as if this theme were selected
        const saved = S.theme;
        S.theme = theme;
        preview.append(buildMessage({ name: 'Luna', login: 'luna', color: '#ff7ac6', text: L('Привет!'), time: '12:45' }));
        S.theme = saved;
        button.append(preview, createEl('span', '', names[theme]));
        return button;
      })
    );
  }

  for (const node of document.querySelectorAll('[data-show]')) node.hidden = !node.dataset.show.split(' ').includes(S.theme);
  for (const node of document.querySelectorAll('[data-show-not]')) node.hidden = node.dataset.showNot === S.theme;
  if ($('gwin-box')) {
    $('gwin-box').hidden = S.gsrc !== 'window';
    $('gwin-screen-hint').hidden = S.gsrc !== 'screen';
  }
  // style settings cards: shown for the common style and for the selected event's own style
  const shownStyles = [S.astyle, alertStyleFor(eventKind())];
  for (const node of document.querySelectorAll('[data-show-style]')) node.hidden = !shownStyles.includes(node.dataset.showStyle);
  for (const node of document.querySelectorAll('[data-show-style-not]')) node.hidden = node.dataset.showStyleNot.split(' ').includes(S.astyle);
  for (const node of document.querySelectorAll('.evcolors')) node.classList.toggle('off', !S.evcol);
  for (const icon of document.querySelectorAll('.evi[data-ek]')) icon.style.color = eventColor(icon.dataset.ek);
  for (const node of document.querySelectorAll('[data-swatch]')) {
    node.classList.toggle('on', node.dataset.color.toLowerCase() === String(S[node.dataset.swatch]).toLowerCase());
  }

  for (const button of document.querySelectorAll('[data-ev]')) {
    button.classList.toggle('on', button.dataset.ev === selectedEvent);
    // events with their own style show it next to their name
    let tag = button.querySelector('.ev-style');
    const own = button.dataset.ev === 'all' ? S.astyle : S[`ast_${button.dataset.ev}`];
    if (own && !tag) {
      tag = createEl('span', 'ev-style');
      button.append(tag);
    }
    if (tag) {
      tag.textContent = own ? ALERT_STYLE_NAMES[own] || own : '';
      tag.hidden = !own;
    }
  }
  const preview = $('apv');
  if (preview) preview.replaceChildren(createAlertPlate(sampleAlert(eventKind(), 'CyberNeko'), alertStyleFor(eventKind())));

  renderSs13();

  const styles = $('sgrid');
  if (styles) {
    const all = selectedEvent === 'all';
    const own = all ? '' : S[`ast_${selectedEvent}`] || '';
    const eventTitle = all ? '' : ALERT_EVENTS.find(([kind]) => kind === selectedEvent)[1];
    $('sgrid-hint').textContent = all
      ? L('Общий стиль для всех оповещений. Чтобы дать одному событию свой стиль, выберите его в списке слева.')
      : `${L('Стиль только для события')} «${eventTitle}». ${L('«Как у всех» — общий стиль')} (${ALERT_STYLE_NAMES[S.astyle] || S.astyle}).`;
    const choices = all ? ALERT_STYLES : [SAME_AS_ALL, ...ALERT_STYLES];
    styles.replaceChildren(
      ...choices.map((style) => {
        const selected = all ? style === S.astyle : style === (own || SAME_AS_ALL);
        const button = createEl('button', `scard${selected ? ' on' : ''}${!all && own && style === own ? ' own' : ''}`);
        button.dataset.pickStyle = style;
        const mini = createEl('div', 'smini');
        mini.dataset.theme = S.theme;
        mini.dataset.cv = S.cv;
        mini.dataset.layout = S.layout;
        const shown = style === SAME_AS_ALL ? S.astyle : style;
        mini.append(createAlertPlate(sampleAlert(eventKind(), 'username'), shown));
        const label = style === SAME_AS_ALL ? `${L('Как у всех')} · ${ALERT_STYLE_NAMES[S.astyle] || S.astyle}` : ALERT_STYLE_NAMES[style];
        button.append(mini, createEl('span', '', label));
        return button;
      })
    );
  }
}
