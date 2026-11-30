// Updates. Installed version: electron-updater asks, downloads and installs (GitHub releases, latest.yml).
// Portable exe: cannot replace itself, so it only checks GitHub and offers the download page.
// Running from sources: no updates.
const { app, shell } = require('electron');

const OWNER = 'lAstronautl';
const REPO = 'Twitch-chat-DeerZanozksa';
const LATEST_API = `https://api.github.com/repos/${OWNER}/${REPO}/releases/latest`;
const RELEASES_PAGE = `https://github.com/${OWNER}/${REPO}/releases/latest`;
const FIRST_CHECK_DELAY = 10 * 1000;
const CHECK_INTERVAL = 6 * 60 * 60 * 1000;

function parseVersion(text) {
  const match = String(text || '').match(/(\d+)\.(\d+)\.(\d+)/);
  return match ? match.slice(1).map(Number) : null;
}

function isNewer(candidate, current) {
  const a = parseVersion(candidate);
  const b = parseVersion(current);
  if (!a || !b) return false;
  for (let index = 0; index < 3; index += 1) {
    if (a[index] !== b[index]) return a[index] > b[index];
  }
  return false;
}

// Release notes arrive as markdown (GitHub API) or HTML (electron-updater): turn them into short lines.
function noteLines(notes) {
  if (Array.isArray(notes)) return notes.flatMap((item) => noteLines(item && (item.note || item)));
  return String(notes || '')
    .replace(/<\/(p|li|h\d)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .split('\n')
    .map((line) => line.replace(/^\s*(?:[-*•]|#+)\s*/, '').trim())
    .filter(Boolean)
    .slice(0, 30);
}

function createUpdater({ log, onState, isEnabled }) {
  const mode = !app.isPackaged ? 'dev' : process.env.PORTABLE_EXECUTABLE_FILE ? 'portable' : 'installer';
  let state = { mode, status: mode === 'dev' ? 'dev' : 'idle', current: app.getVersion() };
  let autoUpdater = null;
  let busy = false;

  const setState = (patch) => {
    state = { ...state, ...patch };
    onState(state);
  };

  if (mode === 'installer') {
    try {
      ({ autoUpdater } = require('electron-updater'));
      autoUpdater.autoDownload = false;
      autoUpdater.autoInstallOnAppQuit = true;
      autoUpdater.logger = { info() {}, warn: (text) => log(`updater: ${text}`), error: (text) => log(`updater: ${text}`), debug() {} };
      autoUpdater.on('checking-for-update', () => setState({ status: 'checking', error: '' }));
      autoUpdater.on('update-available', (info) =>
        setState({ status: 'available', latest: info.version, notes: noteLines(info.releaseNotes), url: RELEASES_PAGE })
      );
      autoUpdater.on('update-not-available', () => setState({ status: 'latest', checkedAt: Date.now() }));
      autoUpdater.on('download-progress', (progress) => setState({ status: 'downloading', percent: Math.round(progress.percent || 0) }));
      autoUpdater.on('update-downloaded', (info) => setState({ status: 'ready', latest: info.version }));
      autoUpdater.on('error', (error) => setState({ status: 'error', error: String((error && error.message) || error).slice(0, 300) }));
    } catch (error) {
      log(error);
      autoUpdater = null;
    }
  }

  async function checkPortable() {
    setState({ status: 'checking', error: '' });
    const response = await fetch(LATEST_API, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'TwitchChat-updater' } });
    if (!response.ok) throw new Error(`GitHub ${response.status}`);
    const release = await response.json();
    const latest = String(release.tag_name || '').replace(/^v/, '');
    if (!isNewer(latest, state.current)) {
      setState({ status: 'latest', checkedAt: Date.now() });
      return;
    }
    const setup = (release.assets || []).find((asset) => /setup.*\.exe$/i.test(asset.name));
    setState({
      status: 'available',
      latest,
      notes: noteLines(release.body),
      url: release.html_url || RELEASES_PAGE,
      download: setup ? setup.browser_download_url : ''
    });
  }

  async function check() {
    if (mode === 'dev' || busy) return state;
    if (state.status === 'downloading' || state.status === 'ready') return state;
    busy = true;
    try {
      if (mode === 'portable') await checkPortable();
      else if (autoUpdater) await autoUpdater.checkForUpdates();
      else setState({ status: 'error', error: 'electron-updater is missing' });
    } catch (error) {
      log(error);
      setState({ status: 'error', error: String((error && error.message) || error).slice(0, 300) });
    } finally {
      busy = false;
    }
    return state;
  }

  async function download() {
    if (state.status !== 'available') return state;
    if (mode === 'portable') {
      shell.openExternal(state.download || state.url || RELEASES_PAGE);
      return state;
    }
    if (!autoUpdater) return state;
    setState({ status: 'downloading', percent: 0 });
    try {
      await autoUpdater.downloadUpdate();
    } catch (error) {
      log(error);
      setState({ status: 'error', error: String((error && error.message) || error).slice(0, 300) });
    }
    return state;
  }

  function install(beforeQuit) {
    if (mode !== 'installer' || state.status !== 'ready' || !autoUpdater) return false;
    beforeQuit();
    // silent install, then start the new version
    setImmediate(() => autoUpdater.quitAndInstall(true, true));
    return true;
  }

  function schedule() {
    if (mode === 'dev') return;
    const automatic = () => {
      if (isEnabled()) check();
    };
    setTimeout(automatic, FIRST_CHECK_DELAY);
    setInterval(automatic, CHECK_INTERVAL);
  }

  return {
    state: () => state,
    check,
    download,
    install,
    openPage: () => shell.openExternal(state.url || RELEASES_PAGE),
    schedule
  };
}

module.exports = { createUpdater, isNewer, noteLines, parseVersion };
