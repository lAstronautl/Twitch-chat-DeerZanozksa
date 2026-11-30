const fs = require('fs');
const { readJson, writeJson } = require('./util');

const FOLLOW_SCOPE = 'moderator:read:followers';
const TOKEN_URL = 'https://id.twitch.tv/oauth2/token';
const DEVICE_URL = 'https://id.twitch.tv/oauth2/device';
const USERS_URL = 'https://api.twitch.tv/helix/users';
const EVENTSUB_URL = 'https://api.twitch.tv/helix/eventsub/subscriptions';
const REFRESH_MARGIN = 60000;
const DEFAULT_POLL_SECONDS = 5;

async function postForm(url, fields) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields)
  });
  let body = {};
  try {
    body = await response.json();
  } catch {}
  return { ok: response.ok, status: response.status, body };
}

function createTwitchAuth({ file, log, tr, onChange, openExternal }) {
  let session = readJson(file, null);

  function persist() {
    try {
      writeJson(file, session);
    } catch (error) {
      log(error);
    }
  }

  function clear() {
    session = null;
    try {
      fs.unlinkSync(file);
    } catch {}
    onChange();
  }

  async function freshSession() {
    if (!session) return null;
    if (Date.now() < session.expires - REFRESH_MARGIN) return session;
    const result = await postForm(TOKEN_URL, {
      client_id: session.clientId,
      grant_type: 'refresh_token',
      refresh_token: session.refresh
    });
    if (!result.ok) {
      log(`refresh failed ${JSON.stringify(result.body)}`);
      // Only a rejected refresh token means the sign-in is gone; a temporary server error keeps it.
      if (result.status === 400 || result.status === 401) clear();
      return null;
    }
    session = {
      ...session,
      access: result.body.access_token,
      refresh: result.body.refresh_token || session.refresh,
      expires: Date.now() + result.body.expires_in * 1000
    };
    persist();
    return session;
  }

  async function fetchUser(accessToken, clientId) {
    try {
      const response = await fetch(USERS_URL, {
        headers: { Authorization: `Bearer ${accessToken}`, 'Client-Id': clientId }
      });
      return ((await response.json()).data || [])[0] || null;
    } catch (error) {
      log(error);
      return null;
    }
  }

  let flowId = 0;

  async function startDeviceFlow(rawClientId) {
    const clientId = String(rawClientId || '').trim();
    if (!clientId) return { error: tr('Впишите Client ID', 'Enter your Client ID') };

    let device;
    try {
      device = await postForm(DEVICE_URL, { client_id: clientId, scopes: FOLLOW_SCOPE });
    } catch (error) {
      log(error);
      return { error: String(error.message || error) };
    }
    if (!device.ok) return { error: device.body.message || `HTTP ${device.status}` };

    const currentFlow = ++flowId;

    openExternal(device.body.verification_uri);
    const deadline = Date.now() + device.body.expires_in * 1000;
    let interval = (device.body.interval || DEFAULT_POLL_SECONDS) * 1000;

    const poll = async () => {
      // A newer sign-in attempt replaces this one.
      if (currentFlow !== flowId || Date.now() > deadline) return;
      let result;
      try {
        result = await postForm(TOKEN_URL, {
          client_id: clientId,
          scopes: FOLLOW_SCOPE,
          device_code: device.body.device_code,
          grant_type: 'urn:ietf:params:oauth:grant-type:device_code'
        });
      } catch (error) {
        log(error);
        setTimeout(poll, interval);
        return;
      }
      const message = (result.body && result.body.message) || '';
      if (result.ok) {
        const user = await fetchUser(result.body.access_token, clientId);
        session = {
          clientId,
          access: result.body.access_token,
          refresh: result.body.refresh_token,
          expires: Date.now() + result.body.expires_in * 1000,
          id: user && user.id,
          login: user && user.login
        };
        persist();
        onChange();
      } else if (/pending/i.test(message)) {
        setTimeout(poll, interval);
      } else if (/slow_down/i.test(message)) {
        interval += DEFAULT_POLL_SECONDS * 1000;
        setTimeout(poll, interval);
      } else {
        log(`device flow: ${JSON.stringify(result.body)}`);
      }
    };
    setTimeout(poll, interval);
    return { code: device.body.user_code, url: device.body.verification_uri };
  }

  async function subscribeToFollows(sessionId) {
    try {
      return await requestFollowSubscription(sessionId);
    } catch (error) {
      log(error);
      return { ok: false, msg: String(error.message || error) };
    }
  }

  async function requestFollowSubscription(sessionId) {
    const current = await freshSession();
    if (!current) return { ok: false, msg: tr('нет входа', 'not signed in') };
    const response = await fetch(EVENTSUB_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${current.access}`,
        'Client-Id': current.clientId,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        type: 'channel.follow',
        version: '2',
        condition: { broadcaster_user_id: current.id, moderator_user_id: current.id },
        transport: { method: 'websocket', session_id: sessionId }
      })
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) log(`eventsub: ${JSON.stringify(body)}`);
    return { ok: response.ok, msg: body.message || '' };
  }

  return {
    status: () => (session ? { login: session.login } : null),
    logout: clear,
    startDeviceFlow,
    subscribeToFollows,
    signedIn: async () => {
      try {
        const current = await freshSession();
        return current ? { id: current.id } : null;
      } catch (error) {
        log(error);
        return null;
      }
    }
  };
}

module.exports = { createTwitchAuth };
