const THEME_CYCLE = ['transparent', 'cute', 'cyber', 'glass', 'glass2', 'term', 'gothic', 'mini', 'ss13', 'sakura', 'clouds', 'kitty', 'candy', 'souls', 'nordic', 'jrpg', 'custom'];

function handleCommand(command) {
  if (command === 'hide') {
    bodyClasses.toggle('hid');
  } else if (command === 'clear') {
    chat.innerHTML = '';
  } else if (command === 'disconnect') {
    disconnect();
  } else if (command === 'connect') {
    connect();
  } else if (command === 'demo') {
    startDemo();
  } else if (command === 'theme') {
    S.theme = THEME_CYCLE[(THEME_CYCLE.indexOf(S.theme) + 1) % THEME_CYCLE.length];
    save();
    apply();
  }
}

const OBS_RECONNECT_DELAY = 1000;
let obsReconnectTimer;

function handleConfigChange(change) {
  const { lang, channel, demo } = S;
  Object.assign(S, change);
  if (S.lang !== lang) {
    location.reload();
    return;
  }
  if (CTL) syncControl();
  apply();
  if (OVERLAY && S.demo !== demo) {
    if (S.demo) startDemo();
    else stopDemo();
  }
  if (OBS && !ALERTS && S.channel !== channel) {
    clearTimeout(obsReconnectTimer);
    obsReconnectTimer = setTimeout(connect, OBS_RECONNECT_DELAY);
  }
}

api.onCmd(handleCommand);
api.onCfg(handleConfigChange);

if (CTL) {
  buildControl();
}
apply();

if (TIPPY) {
  startTippyPage();
} else if (ALERTS) {
  api.onAlert(showAlert);
} else if (!CTL) {
  if (OVERLAY && S.demo) startDemo();
  else if (S.channel) connect();
  else if (!OBS) setStatus(L('Введите название канала'), 'off');
  if (OVERLAY) {
    startDonations();
    // Twitch follows: in the chat window, which runs the whole time (the alerts window may be closed)
    api.onAuth(startEventSub);
    startEventSub();
    setInterval(startEventSub, EVENTSUB_REFRESH_INTERVAL);
  }
}
