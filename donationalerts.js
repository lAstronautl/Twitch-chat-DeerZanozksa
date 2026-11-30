// DonationAlerts: OAuth (authorization code) and the REST calls the realtime socket needs.
// The client secret and tokens live in their own file, never in settings.json (that one is served to OBS pages).
const fs = require('fs');
const { readJson, writeJson } = require('./util');

const BASE = 'https://www.donationalerts.com';
const AUTHORIZE_URL = `${BASE}/oauth/authorize`;
const TOKEN_URL = `${BASE}/oauth/token`;
const USER_URL = `${BASE}/api/v1/user/oauth`;
const SUBSCRIBE_URL = `${BASE}/api/v1/centrifuge/subscribe`;
const SCOPES = 'oauth-user-show oauth-donation-subscribe';
const REFRESH_MARGIN = 60000;

async function readBody(response) {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

function errorText(body, status) {
  return (body && (body.message || body.error_description || body.error)) || `HTTP ${status}`;
}

function createDonationAlerts({ file, log, tr, onChange, openExternal, getRedirectUri }) {
  let session = readJson(file, null);
  let pending = null; // { clientId, secret, redirectUri } while the browser sign-in is open
  let lastTried = null; // credentials of the last attempt, kept in memory so a retry needs no re-typing

  function persist() {
    try {
      writeJson(file, session);
    } catch (error) {
      log(error);
    }
  }

  function logout() {
    session = null;
    pending = null;
    lastTried = null;
    try {
      fs.unlinkSync(file);
    } catch {}
    onChange();
  }

  function status() {
    if (session && session.access) return { state: 'ok', name: session.name, clientId: session.clientId };
    if (pending) return { state: 'pending', clientId: pending.clientId };
    if (lastTried) return { state: 'off', clientId: lastTried.clientId, hasSecret: true };
    return { state: 'off', clientId: (session && session.clientId) || '' };
  }

  function setup(rawClientId, rawSecret) {
    const clientId = String(rawClientId || '').trim();
    const remembered = [session, lastTried].find((item) => item && item.clientId === clientId && item.secret);
    const secret = String(rawSecret || '').trim() || (remembered && remembered.secret) || '';
    if (!clientId || !secret) return { error: tr('Впишите Client ID и Client Secret', 'Enter the Client ID and Client Secret') };
    const redirectUri = getRedirectUri();
    if (!redirectUri) return { error: tr('Локальный сервер ещё не запущен', 'The local server is not running yet') };
    pending = { clientId, secret, redirectUri };
    lastTried = { clientId, secret };
    const url = new URL(AUTHORIZE_URL);
    url.searchParams.set('client_id', clientId);
    url.searchParams.set('redirect_uri', redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', SCOPES);
    openExternal(url.href);
    onChange();
    return { ok: true };
  }

  async function postToken(fields) {
    const response = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(fields)
    });
    return { ok: response.ok, status: response.status, body: await readBody(response) };
  }

  async function fetchUser(access) {
    const response = await fetch(USER_URL, { headers: { Authorization: `Bearer ${access}` } });
    const body = await readBody(response);
    if (!response.ok || !body.data) throw new Error(errorText(body, response.status));
    return body.data;
  }

  // Called by the local web server when DonationAlerts redirects back with ?code=… or ?error=…
  async function handleCallback(params) {
    if (!pending) return { error: tr('Вход не запрашивался. Нажмите «Подключить DonationAlerts» в программе.', 'No sign-in was requested. Press Connect DonationAlerts in the program.') };
    if (params.error) {
      pending = null;
      onChange();
      return { error: params.error_description || params.error };
    }
    const { clientId, secret, redirectUri } = pending;
    try {
      const result = await postToken({
        grant_type: 'authorization_code',
        client_id: clientId,
        client_secret: secret,
        redirect_uri: redirectUri,
        code: String(params.code || '')
      });
      if (!result.ok || !result.body.access_token) throw new Error(errorText(result.body, result.status));
      const user = await fetchUser(result.body.access_token);
      session = {
        clientId,
        secret,
        redirectUri,
        access: result.body.access_token,
        refresh: result.body.refresh_token || '',
        expires: Date.now() + (Number(result.body.expires_in) || 3600) * 1000,
        userId: user.id,
        name: user.name || user.code || ''
      };
      pending = null;
      persist();
      onChange();
      return { ok: true, name: session.name };
    } catch (error) {
      log(error);
      pending = null;
      onChange();
      return { error: String(error.message || error) };
    }
  }

  async function fresh() {
    if (!session || !session.access) return null;
    if (Date.now() < session.expires - REFRESH_MARGIN || !session.refresh) return session;
    const result = await postToken({
      grant_type: 'refresh_token',
      refresh_token: session.refresh,
      client_id: session.clientId,
      client_secret: session.secret,
      scope: SCOPES
    });
    if (!result.ok) {
      log(`donationalerts refresh failed ${JSON.stringify(result.body)}`);
      // Only a rejected refresh token ends the sign-in; server hiccups keep it.
      if (result.status === 400 || result.status === 401) logout();
      return null;
    }
    session = {
      ...session,
      access: result.body.access_token,
      refresh: result.body.refresh_token || session.refresh,
      expires: Date.now() + (Number(result.body.expires_in) || 3600) * 1000
    };
    persist();
    return session;
  }

  // Data the renderer needs to open the Centrifugo socket.
  async function connInfo() {
    try {
      const current = await fresh();
      if (!current) return null;
      const user = await fetchUser(current.access);
      return { userId: user.id, socketToken: user.socket_connection_token };
    } catch (error) {
      log(error);
      return { error: String(error.message || error) };
    }
  }

  async function subscribe(clientUuid) {
    try {
      const current = await fresh();
      if (!current) return { error: tr('нет входа', 'not signed in') };
      const channel = `$alerts:donation_${current.userId}`;
      const response = await fetch(SUBSCRIBE_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${current.access}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ channels: [channel], client: String(clientUuid) })
      });
      const body = await readBody(response);
      const entry = (body.channels || []).find((item) => item.channel === channel) || (body.channels || [])[0];
      if (!response.ok || !entry || !entry.token) throw new Error(errorText(body, response.status));
      return { channel: entry.channel, token: entry.token };
    } catch (error) {
      log(error);
      return { error: String(error.message || error) };
    }
  }

  return { setup, handleCallback, connInfo, subscribe, status, logout };
}

module.exports = { createDonationAlerts };
