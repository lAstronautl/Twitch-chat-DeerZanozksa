const {
  app,
  BrowserWindow,
  globalShortcut,
  ipcMain,
  desktopCapturer,
  screen,
  Tray,
  Menu,
  nativeImage,
  Notification,
  shell,
  dialog
} = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { createLogger, readJson, writeJson } = require('./util');
const { createSoundLibrary } = require('./sounds');
const { createObsServer } = require('./obs-server');
const { createTwitchAuth } = require('./twitch');
const { createDonationAlerts } = require('./donationalerts');
const { createUpdater } = require('./updater');
const { createMediaFetcher } = require('./media-fetch');
const { createVrcBridge } = require('./vrchat');

const UI_DIR = path.join(__dirname, 'ui');
const UI_PAGE = path.join(UI_DIR, 'index.html');
const CONTROL_PAGE = path.join(UI_DIR, 'control.html');
const MIN_SIZE = { width: 200, height: 150 };
const ALERTS_MIN_SIZE = { width: 540, height: 320 };
const BOUNDS_SAVE_DELAY = 500;
const KEEP_ON_TOP_INTERVAL = 3000;
const ALERT_TEST_DELAY = 1500;

const log = createLogger(path.join(__dirname, 'error.log'));
process.on('uncaughtException', log);
process.on('unhandledRejection', log);

let overlay = null;
let control = null;
let alerts = null;
let tippyWindow = null;
const TIPPY_TEST_DELAY = 1200;
let tray = null;
let config = {};
let paths = {};
let sounds = null;
let obsServer = null;
let twitch = null;
let donations = null;
let updater = null;
let mediaFetcher = null;
let vrc = null;
const tippyRecent = [];
const TIPPY_RECENT_LIMIT = 20;
let firstRun = false;
let updateNotified = '';
let clickThrough = true; // the chat and alert windows let clicks through from the start (Ctrl+Alt+C to move them)
let quitting = false;
let autostartApplied = false;
let lastStatus = { text: '', state: 'off' };
let lastDaState = { state: 'off', text: '' };
let lastFollowState = { state: 'off', text: '' };

const webPreferences = { preload: path.join(__dirname, 'preload.js'), contextIsolation: true };

const isAlive = (window) => Boolean(window) && !window.isDestroyed();
const tr = (ru, en) => (config.lang === 'en' ? en : ru);
const controlTitle = () => tr('Twitch Chat — управление', 'Twitch Chat — control');

function resolvePaths(dataDir) {
  return {
    config: path.join(dataDir, 'settings.json'),
    overlayBounds: path.join(dataDir, 'window.json'),
    alertsBounds: path.join(dataDir, 'alerts.json'),
    obsPort: path.join(dataDir, 'obs.json'),
    twitchAuth: path.join(dataDir, 'twitch-auth.json'),
    daAuth: path.join(dataDir, 'da-auth.json'),
    log: path.join(dataDir, 'error.log'),
    sounds: path.join(dataDir, 'sounds'),
    tippyMedia: path.join(dataDir, 'tippy-media')
  };
}

function fitToWorkArea(bounds) {
  const hasPosition = Number.isFinite(bounds.x) && Number.isFinite(bounds.y);
  const display = hasPosition ? screen.getDisplayMatching(bounds) : screen.getPrimaryDisplay();
  const area = display.workArea;
  const width = Math.min(Math.max(MIN_SIZE.width, Math.round(bounds.width)), area.width);
  const height = Math.min(Math.max(MIN_SIZE.height, Math.round(bounds.height)), area.height);
  if (!hasPosition) return { width, height };
  return {
    x: Math.min(Math.max(bounds.x, area.x), area.x + area.width - width),
    y: Math.min(Math.max(bounds.y, area.y), area.y + area.height - height),
    width,
    height
  };
}

function keepInsideWorkArea(window, width, height) {
  const current = window.getBounds();
  window.setBounds(fitToWorkArea({ ...current, width: width || current.width, height: height || current.height }));
}

function saveBounds(file, window) {
  try {
    writeJson(file, window.getBounds());
  } catch {}
}

function createFloatingWindow({ boundsFile, defaults, minSize, query }) {
  const merged = { ...defaults, ...readJson(boundsFile, {}) };
  merged.width = Math.max(merged.width, minSize.width);
  merged.height = Math.max(merged.height, minSize.height);

  const window = new BrowserWindow({
    ...fitToWorkArea(merged),
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    hasShadow: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    webPreferences
  });
  window.setAlwaysOnTop(true, 'screen-saver');
  window.loadFile(UI_PAGE, { query });
  window.on('moved', () => keepInsideWorkArea(window));
  // remember size and position as soon as they change, not only on a clean close (crash, update, Windows logoff)
  let saveTimer;
  const saveSoon = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (!window.isDestroyed()) saveBounds(boundsFile, window);
    }, BOUNDS_SAVE_DELAY);
  };
  window.on('resize', saveSoon);
  window.on('move', saveSoon);
  window.on('close', () => {
    clearTimeout(saveTimer);
    saveBounds(boundsFile, window);
  });
  window.setIgnoreMouseEvents(clickThrough, { forward: true });
  return window;
}

function createOverlay() {
  overlay = createFloatingWindow({
    boundsFile: paths.overlayBounds,
    defaults: { width: 420, height: 700 },
    minSize: MIN_SIZE,
    query: { app: '1' }
  });
  overlay.on('blur', keepOnTop);
  overlay.on('show', keepOnTop);
  overlay.on('closed', () => app.quit());
}

function createControl() {
  control = new BrowserWindow({
    width: 1040,
    height: 700,
    minWidth: 860,
    minHeight: 600,
    title: controlTitle(),
    icon: path.join(__dirname, process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    backgroundColor: '#111018',
    frame: false,
    show: false,
    autoHideMenuBar: true,
    webPreferences
  });
  control.loadFile(CONTROL_PAGE, { query: { ctl: '1' } });
  const sendWindowState = () => control.webContents.send('winstate', control.isMaximized());
  control.on('maximize', sendWindowState);
  control.on('unmaximize', sendWindowState);
  control.on('close', (event) => {
    if (quitting) return;
    event.preventDefault();
    control.hide();
  });
}

function openAlerts() {
  if (isAlive(alerts)) {
    alerts.show();
    return;
  }
  const area = screen.getPrimaryDisplay().workArea;
  alerts = createFloatingWindow({
    boundsFile: paths.alertsBounds,
    defaults: {
      width: 560,
      height: ALERTS_MIN_SIZE.height,
      x: area.x + Math.round((area.width - 560) / 2),
      y: area.y + 20
    },
    minSize: ALERTS_MIN_SIZE,
    query: { alerts: '1' }
  });
  const window = alerts;
  window.on('closed', () => {
    if (alerts === window) alerts = null;
  });
}

function closeAlerts() {
  if (!isAlive(alerts)) return;
  const window = alerts;
  alerts = null;
  window.close();
}

// Tippy walks across the whole monitor the chat is on: a transparent window that never takes clicks.
function openTippy() {
  if (isAlive(tippyWindow)) return;
  const display = isAlive(overlay) ? screen.getDisplayMatching(overlay.getBounds()) : screen.getPrimaryDisplay();
  const window = new BrowserWindow({
    ...display.bounds,
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    hasShadow: false,
    resizable: false,
    movable: false,
    focusable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    webPreferences
  });
  tippyWindow = window;
  window.setIgnoreMouseEvents(true);
  window.setAlwaysOnTop(true, 'screen-saver');
  window.loadFile(UI_PAGE, { query: { tippy: '1' } });
  window.on('closed', () => {
    if (tippyWindow === window) tippyWindow = null;
  });
}

function toggleTippy() {
  if (isAlive(tippyWindow)) {
    const window = tippyWindow;
    tippyWindow = null;
    window.close();
  } else {
    openTippy();
  }
  return isAlive(tippyWindow);
}

function relayTippy(tip) {
  obsServer.broadcast('tippy', JSON.stringify(tip));
  if (!isAlive(tippyWindow)) return false;
  tippyWindow.webContents.send('tippy', tip);
  return true;
}

// Custom Tippy: the viewer's picture/sound links are downloaded first (see media-fetch.js), then Tippy goes on air.
// A link that fails is dropped: Tippy comes out as the clown and/or silent, the text is kept.
async function relayCustomTippy(tip, test = false) {
  const fetchOne = async (url, kind) => {
    if (!url) return { name: '', error: '' };
    try {
      return { name: await mediaFetcher.fetchMedia(String(url), kind), error: '' };
    } catch (error) {
      log(`custom tippy ${kind}: ${url} — ${error.message}`);
      return { name: '', error: error.message };
    }
  };
  const [image, sound] = await Promise.all([fetchOne(tip.imageUrl, 'image'), fetchOne(tip.soundUrl, 'sound')]);
  const payload = { user: tip.user, text: tip.text, segments: tip.segments, image: image.name, sound: sound.name };
  tippyRecent.unshift({
    user: tip.user,
    login: tip.login || '',
    text: String(tip.text || '').slice(0, 200),
    imageUrl: tip.imageUrl || '',
    soundUrl: tip.soundUrl || '',
    image: image.name,
    sound: sound.name,
    errors: [image.error, sound.error].filter(Boolean),
    time: Date.now()
  });
  tippyRecent.length = Math.min(tippyRecent.length, TIPPY_RECENT_LIMIT);
  if (isAlive(control)) control.webContents.send('tippy:recent', tippyRecent);
  if (!relayTippy(payload) && test && !obsServer.hasViewer('tippy')) {
    openTippy();
    setTimeout(() => relayTippy(payload), TIPPY_TEST_DELAY);
  }
}

// stop: hide the current Tippy and drop the queue (moderators' quick switch)
function relayTippyControl(command) {
  obsServer.broadcast('tippyctl', JSON.stringify(command));
  if (isAlive(tippyWindow)) tippyWindow.webContents.send('tippyctl', command);
}

function toggleAlerts() {
  if (isAlive(alerts)) closeAlerts();
  else openAlerts();
  return isAlive(alerts);
}

function showControl() {
  if (!isAlive(control)) return;
  control.show();
  control.focus();
}

function keepOnTop() {
  for (const window of [overlay, alerts, tippyWindow]) {
    if (!isAlive(window)) continue;
    window.setAlwaysOnTop(true, 'screen-saver');
    window.moveTop();
  }
}

function setClickThrough(enabled) {
  clickThrough = enabled;
  for (const window of [overlay, alerts]) {
    if (isAlive(window)) window.setIgnoreMouseEvents(enabled, { forward: true });
  }
  if (isAlive(control)) control.webContents.send('clickthrough', enabled);
}

function sendCommand(command) {
  if (isAlive(overlay)) overlay.webContents.send('cmd', command);
}

function syncAutostart() {
  const wanted = Boolean(config.auto);
  if (wanted === autostartApplied) return;
  autostartApplied = wanted;
  app.setLoginItemSettings({
    openAtLogin: wanted,
    path: process.execPath,
    args: app.isPackaged ? [] : [app.getAppPath()]
  });
}

function buildTrayMenu() {
  if (!tray) return;
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: tr('Окно управления', 'Control window'), click: showControl },
      { label: tr('Окно оповещений вкл/выкл', 'Alerts window on/off'), click: toggleAlerts },
      {
        label: tr('Клик сквозь вкл/выкл (Ctrl+Alt+C)', 'Click-through on/off (Ctrl+Alt+C)'),
        click: () => setClickThrough(!clickThrough)
      },
      { label: tr('Закрыть', 'Quit'), click: () => app.quit() }
    ])
  );
}

function createTray() {
  try {
    const trayImage = nativeImage.createFromPath(path.join(__dirname, process.platform === 'win32' ? 'icon.ico' : 'icon-small.png'));
    tray = new Tray(trayImage.isEmpty() ? nativeImage.createFromPath(path.join(__dirname, 'icon.png')) : trayImage);
    tray.setToolTip('Twitch Chat');
    tray.on('click', showControl);
    buildTrayMenu();
  } catch (error) {
    log(error);
  }
}

function registerShortcuts() {
  const register = (keys, action) => {
    if (!globalShortcut.register(keys, action)) log(`hotkey busy: ${keys}`);
  };
  register('Ctrl+Alt+C', () => setClickThrough(!clickThrough));
  register('Ctrl+Alt+Shift+Q', () => app.quit());
  register('Ctrl+Alt+H', () => sendCommand('hide'));
  register('Ctrl+Alt+X', () => sendCommand('clear'));
  register('Ctrl+Alt+T', () => sendCommand('theme'));
}

function broadcastConfig(json, sender) {
  obsServer.broadcast('cfg', json);
  for (const window of [overlay, control, alerts, tippyWindow]) {
    if (isAlive(window) && window.webContents !== sender) window.webContents.send('cfg', json);
  }
}

function relayAlert(alert) {
  obsServer.broadcast('alert', JSON.stringify(alert));
  if (!isAlive(alerts)) return false;
  alerts.webContents.send('alert', alert);
  return true;
}

function notifyDonationChange() {
  const status = donations.status();
  for (const window of [control, overlay]) {
    if (isAlive(window)) window.webContents.send('da', status);
  }
}

const redirectUri = () => (obsServer && obsServer.getPort() ? `http://127.0.0.1:${obsServer.getPort()}/da/callback` : '');

function notifyAuthChange() {
  const status = twitch.status();
  for (const window of [control, alerts, overlay]) {
    if (isAlive(window)) window.webContents.send('auth', status);
  }
}

// Windows the glass may use as its background: everything except this program's own windows
// (and OBS, which is often on top while setting up and would only show itself).
async function glassWindowSources(thumbnailSize = { width: 0, height: 0 }) {
  const own = new Set([overlay, control, alerts].filter(isAlive).map((window) => window.getMediaSourceId()));
  const sources = await desktopCapturer.getSources({ types: ['window'], thumbnailSize });
  return sources.filter((source) => source.name && !own.has(source.id));
}

// Liquid Glass background. "window": a captured window never contains windows above it, so the glass cannot
// see itself (no feedback loop) while the overlay stays visible to OBS. "screen": the whole display (can loop).
async function findGlassSource(_event, { kind, name } = {}) {
  if (!isAlive(overlay)) return null;
  if (kind !== 'screen') {
    const windows = await glassWindowSources();
    const chosen = (name && windows.find((source) => source.name === name)) || windows.find((source) => !/^OBS\b/i.test(source.name));
    if (chosen) return { id: chosen.id, kind: 'window', name: chosen.name };
  }
  const display = screen.getDisplayMatching(overlay.getBounds());
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } });
  const source = sources.find((item) => item.display_id === String(display.id)) || sources[0];
  return source ? { id: source.id, kind: 'screen', name: '' } : null;
}

async function listGlassWindows() {
  const windows = await glassWindowSources({ width: 160, height: 90 });
  return windows.map((source) => ({ name: source.name, thumbnail: source.thumbnail.isEmpty() ? '' : source.thumbnail.toDataURL() }));
}

function registerConfigIpc() {
  ipcMain.on('getcfg', (event) => {
    event.returnValue = config;
  });
  ipcMain.on('savecfg', (event, json) => {
    const vrcWasOn = Boolean(config.vrc_on);
    try {
      config = JSON.parse(json);
      if (vrc && vrcWasOn && !config.vrc_on) vrc.reset();
      writeJson(paths.config, json);
    } catch (error) {
      log(error);
      return;
    }
    broadcastConfig(json, event.sender);
    if (isAlive(control)) control.setTitle(controlTitle());
    syncAutostart();
    buildTrayMenu();
  });
  ipcMain.on('sendcmd', (_event, command) => sendCommand(command));
  ipcMain.on('status', (_event, status) => {
    lastStatus = { text: String((status && status.text) || ''), state: String((status && status.state) || '') };
    if (isAlive(control)) control.webContents.send('status', lastStatus);
  });
  ipcMain.handle('status:get', () => lastStatus);
  ipcMain.handle('cfg:export', async () => {
    const result = await dialog.showSaveDialog(control, {
      defaultPath: 'twitch-chat-settings.json',
      filters: [{ name: 'JSON', extensions: ['json'] }]
    });
    if (result.canceled || !result.filePath) return false;
    fs.writeFileSync(result.filePath, JSON.stringify(config, null, 2));
    return true;
  });
  ipcMain.handle('cfg:import', async () => {
    const result = await dialog.showOpenDialog(control, {
      properties: ['openFile'],
      filters: [{ name: 'JSON', extensions: ['json'] }]
    });
    if (result.canceled || !result.filePaths.length) return null;
    try {
      const value = JSON.parse(fs.readFileSync(result.filePaths[0], 'utf8'));
      return value && typeof value === 'object' && !Array.isArray(value) ? value : { error: 'not a settings file' };
    } catch (error) {
      return { error: error.message };
    }
  });
}

function registerWindowIpc() {
  ipcMain.handle('size', () => (isAlive(overlay) ? overlay.getSize() : [420, 700]));
  ipcMain.on('resize', (_event, width, height) => {
    if (isAlive(overlay)) keepInsideWorkArea(overlay, width, height);
  });
  ipcMain.on('fit', () => {
    if (!isAlive(overlay)) return;
    const bounds = overlay.getBounds();
    const area = screen.getDisplayMatching(bounds).workArea;
    overlay.setBounds({ x: area.x + area.width - bounds.width, y: area.y, width: bounds.width, height: area.height });
  });
  ipcMain.on('lock', () => setClickThrough(!clickThrough));
  ipcMain.on('quit', () => app.quit());
  ipcMain.on('win', (_event, action) => {
    if (!isAlive(control)) return;
    if (action === 'min') control.minimize();
    else if (action === 'max') control.isMaximized() ? control.unmaximize() : control.maximize();
    else if (action === 'close') control.hide();
  });
  ipcMain.handle('appInfo', () => ({ version: app.getVersion(), port: obsServer.getPort(), clickThrough, redirectUri: redirectUri() }));
  ipcMain.on('openSounds', () => shell.openPath(sounds.root));
  ipcMain.handle('display', () => (isAlive(overlay) ? screen.getDisplayMatching(overlay.getBounds()).bounds : null));
  ipcMain.handle('glassSource', findGlassSource);
  ipcMain.handle('glassWindows', listGlassWindows);
}

function registerAlertIpc() {
  ipcMain.handle('alertWin', toggleAlerts);
  // VRChat chatbox: lines and alerts from the chat window, a test from the control window
  ipcMain.on('vrc:push', (_event, entry) => vrc && vrc.push(entry));
  ipcMain.on('vrc:test', (_event, text) => vrc && vrc.test(String(text || '')));
  ipcMain.handle('vrc:state', () => (vrc ? vrc.state() : null));
  ipcMain.handle('alertWinState', () => isAlive(alerts));
  ipcMain.handle('alert', (_event, alert) => relayAlert(alert) || obsServer.hasAlertViewer());
  ipcMain.on('alertFwd', (_event, alert) => obsServer.broadcast('alert', JSON.stringify(alert)));
  ipcMain.on('tippy', (_event, tip) => relayTippy(tip));
  ipcMain.on('tippy:custom', (_event, tip, test) => relayCustomTippy(tip || {}, Boolean(test)));
  ipcMain.on('tippy:control', (_event, command) => relayTippyControl(String(command)));
  ipcMain.handle('tippy:recent', () => tippyRecent);
  ipcMain.handle('tippy:mediaBase', () => `${require('url').pathToFileURL(paths.tippyMedia).href}/`);
  ipcMain.on('tippyTest', (_event, tip) => {
    if (relayTippy(tip) || obsServer.hasViewer('tippy')) return;
    openTippy();
    setTimeout(() => relayTippy(tip), TIPPY_TEST_DELAY);
  });
  ipcMain.handle('tippyWin', toggleTippy);
  ipcMain.handle('tippyWinState', () => isAlive(tippyWindow));
  ipcMain.on('alertTest', (_event, alert) => {
    if (relayAlert(alert) || obsServer.hasAlertViewer()) return;
    openAlerts();
    setTimeout(() => relayAlert(alert), ALERT_TEST_DELAY);
  });
  ipcMain.handle('alertFiles', () => sounds.list(sounds.fileUrlBase()));
  const importSounds = (files) => {
    const result = { names: [], errors: [] };
    for (const file of files || []) {
      try {
        result.names.push(sounds.importFile(file));
      } catch (error) {
        if (error.code === 'NOT_AUDIO') result.errors.push(tr(`${error.file} — не звук (нужен mp3, ogg, wav или m4a)`, `${error.file} is not a sound (mp3, ogg, wav or m4a needed)`));
        else result.errors.push(String(error.message || error));
      }
    }
    return result;
  };
  ipcMain.handle('sound:pick', async () => {
    const picked = await dialog.showOpenDialog(control, {
      title: tr('Выберите звук', 'Choose a sound'),
      properties: ['openFile'],
      filters: [{ name: tr('Звуки', 'Sounds'), extensions: ['mp3', 'ogg', 'wav', 'm4a'] }]
    });
    return picked.canceled ? null : importSounds(picked.filePaths);
  });
  ipcMain.handle('sound:pickDir', async () => {
    const picked = await dialog.showOpenDialog(control, {
      title: tr('Папка со звуками для случайного выбора', 'Folder with sounds to pick at random'),
      properties: ['openDirectory']
    });
    if (picked.canceled || !picked.filePaths.length) return null;
    const dir = picked.filePaths[0];
    return { dir, count: sounds.listFolder(dir, () => '').length };
  });
  ipcMain.handle('sound:dirFiles', (_event, dir) => {
    const folder = String(dir || '');
    if (!path.isAbsolute(folder)) return [];
    return sounds.listFolder(folder, (file) => pathToFileURL(path.join(folder, file)).href);
  });
  ipcMain.handle('sound:import', (_event, files) => importSounds(Array.isArray(files) ? files.map(String) : []));
  ipcMain.handle('obsinfo', () => ({ port: obsServer.getPort() }));
}

// 2.5.4 saved Tippy as off, subscribers only, 30 s / 120 s pauses. New defaults: on, everyone, one minute.
// Applied once; whatever the user changes afterwards is kept.
function migrateTippyDefaults() {
  if (firstRun || config.tpDefaults === 2) return;
  Object.assign(config, { tp_on: true, tp_r_all: true, tp_cd: 60, tp_ucd: 60, tpDefaults: 2 });
  try {
    writeJson(paths.config, config);
  } catch (error) {
    log(error);
  }
}

// Shown in the control window after an update or on the first start; built by CI into ui/changelog.json.
function readChangelog() {
  const data = readJson(path.join(UI_DIR, 'changelog.json'), null);
  return data && Array.isArray(data.versions) ? data.versions : [];
}

function onUpdateState(state) {
  if (isAlive(control)) control.webContents.send('update', state);
  // the control window may be hidden (tray): a system notification instead, once per version
  const skipped = config.upSkip && config.upSkip === state.latest;
  if (state.status !== 'available' || skipped || updateNotified === state.latest) return;
  updateNotified = state.latest;
  if (isAlive(control) && control.isVisible()) return;
  if (!Notification.isSupported()) return;
  const note = new Notification({
    title: tr(`Доступна версия ${state.latest}`, `Version ${state.latest} is available`),
    body: tr('Нажмите, чтобы открыть окно обновления.', 'Click to open the update window.')
  });
  note.on('click', showControl);
  note.show();
}

function registerUpdateIpc() {
  ipcMain.handle('changelog:get', () => ({ firstRun, version: app.getVersion(), versions: readChangelog() }));
  ipcMain.handle('update:state', () => updater.state());
  ipcMain.handle('update:check', () => updater.check());
  ipcMain.handle('update:download', () => updater.download());
  ipcMain.on('update:page', () => updater.openPage());
  ipcMain.on('update:install', () =>
    updater.install(() => {
      quitting = true;
    })
  );
}

function registerTwitchIpc() {
  ipcMain.handle('auth:start', (_event, clientId) => twitch.startDeviceFlow(clientId));
  ipcMain.handle('auth:status', () => twitch.status());
  ipcMain.on('auth:logout', () => twitch.logout());
  ipcMain.handle('auth:token', () => twitch.signedIn());
  ipcMain.handle('es:sub', (_event, sessionId, channel) => twitch.subscribeToFollows(sessionId, channel));
  ipcMain.on('follow:state', (_event, state) => {
    lastFollowState = { state: String((state && state.state) || 'off'), text: String((state && state.text) || '') };
    if (isAlive(control)) control.webContents.send('follow:state', lastFollowState);
  });
  ipcMain.handle('follow:stateGet', () => lastFollowState);
  ipcMain.handle('da:setup', (_event, clientId, secret) => donations.setup(clientId, secret));
  ipcMain.handle('da:status', () => donations.status());
  ipcMain.on('da:logout', () => donations.logout());
  ipcMain.handle('da:connInfo', () => donations.connInfo());
  ipcMain.handle('da:subscribe', (_event, client) => donations.subscribe(client));
  ipcMain.on('da:state', (_event, state) => {
    lastDaState = { state: String((state && state.state) || 'off'), text: String((state && state.text) || '') };
    if (isAlive(control)) control.webContents.send('da:state', lastDaState);
  });
  ipcMain.handle('da:stateGet', () => lastDaState);
  ipcMain.on('da:apps', () => shell.openExternal('https://www.donationalerts.com/application/clients'));
}

function start() {
  paths = resolvePaths(app.getPath('userData'));
  log.setFile(paths.log);
  firstRun = !fs.existsSync(paths.config);
  config = readJson(paths.config, {});
  migrateTippyDefaults();

  sounds = createSoundLibrary(paths.sounds);
  try {
    sounds.ensureFolders();
    // sounds from the old per-alert subfolders move into the one folder; saved choices follow them
    const renamed = sounds.migrateLegacyFolders();
    let changed = false;
    for (const [key, value] of Object.entries(config)) {
      if (key.startsWith('as_') && renamed[value]) {
        config[key] = renamed[value];
        changed = true;
      }
    }
    if (changed) writeJson(paths.config, config);
  } catch (error) {
    log(error);
  }

  twitch = createTwitchAuth({
    file: paths.twitchAuth,
    log,
    tr,
    onChange: notifyAuthChange,
    openExternal: (url) => shell.openExternal(url)
  });
  donations = createDonationAlerts({
    file: paths.daAuth,
    log,
    tr,
    onChange: notifyDonationChange,
    openExternal: (url) => shell.openExternal(url),
    getRedirectUri: redirectUri
  });
  mediaFetcher = createMediaFetcher({
    dir: paths.tippyMedia,
    log,
    // only for automated tests with a local media server; never set for normal use
    allowPrivate: process.env.TWITCHCHAT_MEDIA_ALLOW_PRIVATE === '1'
  });
  updater = createUpdater({ log, onState: onUpdateState, isEnabled: () => config.upAuto !== false });
  vrc = createVrcBridge({ log, getConfig: () => config });
  vrc.onState((state) => {
    if (isAlive(control)) control.webContents.send('vrc:state', state);
  });
  obsServer = createObsServer({
    uiDir: UI_DIR,
    library: sounds,
    getConfig: () => config,
    portFile: paths.obsPort,
    log,
    mediaDir: () => paths.tippyMedia,
    onDaCallback: async (params) => {
      const result = await donations.handleCallback(params);
      if (!result.ok) return result;
      return {
        ok: true,
        text: tr(`Подключено: ${result.name}. Эту вкладку можно закрыть.`, `Connected: ${result.name}. You can close this tab.`)
      };
    }
  });
  obsServer.listen();

  registerConfigIpc();
  registerWindowIpc();
  registerAlertIpc();
  registerTwitchIpc();
  registerUpdateIpc();

  createOverlay();
  createControl();
  if (config.alertsOn) openAlerts();
  if (config.tp_on !== false) openTippy(); // on by default, also on the very first start
  setInterval(keepOnTop, KEEP_ON_TOP_INTERVAL);

  registerShortcuts();
  createTray();
  updater.schedule();
  syncAutostart();
  // Without a tray icon there would be no way to open the control window, so show it anyway.
  if (!config.trayStart || !tray) control.once('ready-to-show', () => control.show());
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', showControl);
  app.whenReady().then(start);
}
app.on('before-quit', () => {
  quitting = true;
});
app.on('will-quit', () => globalShortcut.unregisterAll());
