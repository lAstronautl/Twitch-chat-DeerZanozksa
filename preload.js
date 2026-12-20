const { contextBridge, ipcRenderer, webUtils } = require('electron');

const send = (channel) => (...args) => ipcRenderer.send(channel, ...args);
const invoke = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);
const listen = (channel, transform = (payload) => payload) => (callback) =>
  ipcRenderer.on(channel, (_event, payload) => callback(transform(payload)));

contextBridge.exposeInMainWorld('api', {
  cfg: ipcRenderer.sendSync('getcfg'),
  save: send('savecfg'),
  cmd: send('sendcmd'),
  onCfg: listen('cfg', JSON.parse),
  onCmd: listen('cmd'),
  onAlert: listen('alert'),
  onTippy: listen('tippy'),
  changelog: invoke('changelog:get'),
  updateState: invoke('update:state'),
  updateCheck: invoke('update:check'),
  updateDownload: invoke('update:download'),
  updateInstall: send('update:install'),
  updatePage: send('update:page'),
  onUpdate: listen('update'),
  vrcPush: send('vrc:push'),
  vrcTest: send('vrc:test'),
  vrcState: invoke('vrc:state'),
  onVrcState: listen('vrc:state'),
  tippy: send('tippy'),
  tippyCustom: send('tippy:custom'),
  tippyControl: send('tippy:control'),
  onTippyControl: listen('tippyctl'),
  tippyRecent: invoke('tippy:recent'),
  onTippyRecent: listen('tippy:recent'),
  tippyMediaBase: invoke('tippy:mediaBase'),
  tippyTest: send('tippyTest'),
  tippyWin: invoke('tippyWin'),
  tippyWinState: invoke('tippyWinState'),
  onAuth: listen('auth'),
  status: send('status'),
  onStatus: listen('status'),
  statusGet: invoke('status:get'),
  onWinState: listen('winstate'),
  onClickThrough: listen('clickthrough'),
  win: send('win'),
  appInfo: invoke('appInfo'),
  cfgExport: invoke('cfg:export'),
  cfgImport: invoke('cfg:import'),
  alertWinState: invoke('alertWinState'),

  size: invoke('size'),
  resize: send('resize'),
  fit: send('fit'),
  lock: send('lock'),
  quit: send('quit'),
  openSounds: send('openSounds'),

  display: invoke('display'),
  glassSource: invoke('glassSource'),
  glassWindows: invoke('glassWindows'),

  alert: invoke('alert'),
  alertWin: invoke('alertWin'),
  alertTest: send('alertTest'),
  alertFwd: send('alertFwd'),
  alertFiles: invoke('alertFiles'),
  soundPick: invoke('sound:pick'),
  soundImport: invoke('sound:import'),
  soundPickDir: invoke('sound:pickDir'),
  soundDirFiles: invoke('sound:dirFiles'),
  pathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return '';
    }
  },
  obsInfo: invoke('obsinfo'),

  authStart: invoke('auth:start'),
  authStatus: invoke('auth:status'),
  authLogout: send('auth:logout'),
  authToken: invoke('auth:token'),
  esSub: invoke('es:sub'),
  followState: send('follow:state'),
  onFollowState: listen('follow:state'),
  followStateGet: invoke('follow:stateGet'),
  daSetup: invoke('da:setup'),
  daStatus: invoke('da:status'),
  daLogout: send('da:logout'),
  daConnInfo: invoke('da:connInfo'),
  daSubscribe: invoke('da:subscribe'),
  onDa: listen('da'),
  daState: send('da:state'),
  onDaState: listen('da:state'),
  daStateGet: invoke('da:stateGet'),
  daApps: send('da:apps')
});
