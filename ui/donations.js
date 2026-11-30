// DonationAlerts realtime donations (Centrifugo v2 protocol). Runs only in the app's chat overlay window,
// which lives for the whole session; alerts go through dispatchAlert like the ones from Twitch chat.
const DA_SOCKET_URL = 'wss://centrifugo.donationalerts.com/connection/websocket';
const DA_RETRY_DELAY = 5000;
const DA_SEEN_LIMIT = 200;

let daSocket = null;
let daRetryTimer;
let daGeneration = 0;
const daSeen = [];

function reportDaState(state, text = '') {
  if (api.daState) api.daState({ state, text });
}

function closeDaSocket() {
  clearTimeout(daRetryTimer);
  if (!daSocket) return;
  daSocket.onclose = null;
  daSocket.onmessage = null;
  daSocket.close();
  daSocket = null;
}

function scheduleDaRetry(generation) {
  if (generation !== daGeneration) return;
  clearTimeout(daRetryTimer);
  daRetryTimer = setTimeout(startDonations, DA_RETRY_DELAY);
}

// Push payloads nest the donation a few levels deep; find the object that looks like one.
function findDonation(value, depth = 0) {
  if (!value || typeof value !== 'object' || depth > 5) return null;
  if ('amount' in value && ('username' in value || 'name' in value) && 'currency' in value) return value;
  for (const child of Object.values(value)) {
    const found = findDonation(child, depth + 1);
    if (found) return found;
  }
  return null;
}

function handleDonation(donation) {
  if (donation.id != null) {
    if (daSeen.includes(donation.id)) return;
    daSeen.push(donation.id);
    if (daSeen.length > DA_SEEN_LIMIT) daSeen.shift();
  }
  const amount = Number(donation.amount) || 0;
  if (S.da_min > 0 && amount < S.da_min) return;
  const user = String(donation.username || '').trim() || L('Аноним');
  const message = donation.message_type === 'audio' ? L('(аудиосообщение)') : String(donation.message || '').trim();
  const alert = donationAlert(user, amount, donation.currency, message);
  if (S.da_chat) addEventPlate(`💰 ${user} — ${formatMoney(amount, donation.currency)}`, message);
  dispatchAlert(alert);
}

async function startDonations() {
  if (!OVERLAY || !api.daConnInfo) return;
  const generation = ++daGeneration;
  closeDaSocket();
  let info = null;
  try {
    info = await api.daConnInfo();
  } catch {}
  if (generation !== daGeneration) return;
  if (!info) {
    reportDaState('off');
    return;
  }
  if (info.error || !info.socketToken) {
    reportDaState('error', info.error || 'no socket token');
    scheduleDaRetry(generation);
    return;
  }

  reportDaState('connecting');
  const socket = new WebSocket(window.DA_SOCKET_URL || DA_SOCKET_URL);
  daSocket = socket;
  socket.onopen = () => socket.send(JSON.stringify({ params: { token: info.socketToken }, id: 1 }));
  socket.onmessage = async (event) => {
    if (generation !== daGeneration) return;
    // Centrifugo may batch several JSON replies in one frame, one per line.
    for (const line of String(event.data).split('\n')) {
      if (!line.trim()) continue;
      let message;
      try {
        message = JSON.parse(line);
      } catch {
        continue;
      }
      if (message.error) {
        reportDaState('error', message.error.message || JSON.stringify(message.error));
        continue;
      }
      if (message.id === 1 && message.result && message.result.client) {
        const channel = await api.daSubscribe(message.result.client);
        if (generation !== daGeneration) return;
        if (!channel || channel.error) {
          reportDaState('error', (channel && channel.error) || 'subscribe failed');
          socket.close();
          continue;
        }
        socket.send(JSON.stringify({ params: { channel: channel.channel, token: channel.token }, method: 1, id: 2 }));
      } else if (message.id === 2 && message.result) {
        reportDaState('ok');
      } else if (!message.id && message.result) {
        const donation = findDonation(message.result.data);
        if (donation) handleDonation(donation);
      }
    }
  };
  socket.onclose = () => {
    if (generation !== daGeneration) return;
    daSocket = null;
    reportDaState('connecting', L('Соединение потеряно, переподключаюсь…'));
    scheduleDaRetry(generation);
  };
}

if (OVERLAY && api.onDa) {
  api.onDa((status) => {
    if (status.state === 'ok') startDonations();
    else if (status.state === 'off') {
      daGeneration += 1;
      closeDaSocket();
      reportDaState('off');
    }
  });
}
