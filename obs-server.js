const fs = require('fs');
const http = require('http');
const path = require('path');
const { readJson, writeJson } = require('./util');

const UI_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.ogg': 'audio/ogg'
};
const AUDIO_TYPES = {
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4'
};
const MEDIA_IMAGE_TYPES = { '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const LOCAL_HOST = /^(127\.0\.0\.1|localhost):\d+$/;
const FIRST_PORT = 7878;
const PORT_ATTEMPTS = 20;
const PING_INTERVAL = 20000;

function reply(res, status) {
  res.writeHead(status);
  res.end();
}

function replyJson(res, value) {
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}

function resolveInside(root, relative) {
  let decoded;
  try {
    decoded = decodeURIComponent(relative);
  } catch {
    return null;
  }
  const file = path.normalize(path.join(root, decoded));
  return file.startsWith(root + path.sep) ? file : null;
}

function serveFile(res, file, type) {
  fs.stat(file, (error, stat) => {
    if (error || !stat.isFile()) return reply(res, 404);
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': stat.size, 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]);
}

function replyPage(res, title, text, ok) {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(`<!doctype html><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<body style="margin:0;height:100vh;display:grid;place-items:center;background:#0f0e15;color:#e6e4ee;font:16px system-ui,sans-serif">
<div style="max-width:520px;padding:28px 32px;border:1px solid ${ok ? '#3ddc84' : '#e5484d'};border-radius:12px;background:#16151e;text-align:center">
<h2 style="margin:0 0 10px;color:${ok ? '#3ddc84' : '#ff6b6b'}">${escapeHtml(title)}</h2><p style="margin:0">${escapeHtml(text)}</p></div></body>`);
}

function createObsServer({ uiDir, library, getConfig, portFile, log, onDaCallback, mediaDir }) {
  const viewers = new Set();
  let port = 0;

  function serveEvents(req, res, kind) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
    res.write(': ok\n\n');
    const viewer = { res, kind };
    viewers.add(viewer);
    const ping = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {}
    }, PING_INTERVAL);
    req.on('close', () => {
      clearInterval(ping);
      viewers.delete(viewer);
    });
  }

  function handle(req, res) {
    if (!LOCAL_HOST.test(String(req.headers.host || ''))) return reply(res, 403);
    const url = new URL(req.url, 'http://127.0.0.1');
    const soundBase = `http://127.0.0.1:${port}/snd/`;
    const { pathname } = url;

    if (pathname === '/cfg') return replyJson(res, getConfig());
    if (pathname === '/da/callback' && onDaCallback) {
      Promise.resolve(onDaCallback(Object.fromEntries(url.searchParams)))
        .then((result) => {
          if (result && result.ok) replyPage(res, 'DonationAlerts ✓', result.text, true);
          else replyPage(res, 'DonationAlerts ✗', (result && result.error) || 'error', false);
        })
        .catch((error) => replyPage(res, 'DonationAlerts ✗', String(error.message || error), false));
      return undefined;
    }
    if (pathname === '/events') return serveEvents(req, res, url.searchParams.get('k'));
    if (pathname === '/api/alertfiles') return replyJson(res, library.list(soundBase));
    // folders chosen for "random from this folder": only ones the settings actually use are served
    if (pathname === '/api/dirfiles' || pathname === '/snd-dir') {
      const dir = url.searchParams.get('d') || '';
      if (!configuredFolder(dir)) return reply(res, 404);
      if (pathname === '/api/dirfiles') {
        const base = `http://127.0.0.1:${port}/snd-dir?d=${encodeURIComponent(dir)}&f=`;
        return replyJson(res, library.listFolder(dir, (file) => base + encodeURIComponent(file)));
      }
      const name = url.searchParams.get('f') || '';
      const type = AUDIO_TYPES[path.extname(name).toLowerCase()];
      if (!type || name !== path.basename(name) || name.startsWith('.')) return reply(res, 404);
      return serveFile(res, path.join(dir, name), type);
    }
    // viewers' custom Tippy pictures/sounds (downloaded and checked by media-fetch.js)
    if (pathname.startsWith('/tippy-media/') && mediaDir) {
      const file = resolveInside(mediaDir(), pathname.slice('/tippy-media/'.length));
      const ext = file && path.extname(file).toLowerCase();
      const type = ext && (AUDIO_TYPES[ext] || MEDIA_IMAGE_TYPES[ext]);
      return type ? serveFile(res, file, type) : reply(res, 404);
    }
    if (pathname.startsWith('/snd/')) {
      const file = resolveInside(library.root, pathname.slice(5));
      const type = file && AUDIO_TYPES[path.extname(file).toLowerCase()];
      return type ? serveFile(res, file, type) : reply(res, 404);
    }

    const file = resolveInside(uiDir, pathname === '/' ? 'index.html' : pathname.slice(1));
    const type = file && UI_TYPES[path.extname(file).toLowerCase()];
    return type ? serveFile(res, file, type) : reply(res, 404);
  }

  function configuredFolder(dir) {
    if (!dir || !path.isAbsolute(dir)) return false;
    return Object.entries(getConfig() || {}).some(([key, value]) => key.startsWith('as_') && value === `dir:${dir}`);
  }

  const server = http.createServer(handle);

  function listen() {
    const saved = readJson(portFile, {}).port;
    const candidates = [saved, ...Array.from({ length: PORT_ATTEMPTS }, (_, index) => FIRST_PORT + index)].filter(
      (value) => Number.isInteger(value) && value > 1023
    );
    let attempt = 0;
    server.on('error', (error) => {
      if (error.code === 'EADDRINUSE' && attempt < candidates.length - 1) {
        attempt += 1;
        server.listen(candidates[attempt], '127.0.0.1');
      } else {
        log(error);
      }
    });
    server.on('listening', () => {
      port = server.address().port;
      try {
        writeJson(portFile, { port });
      } catch {}
    });
    server.listen(candidates[0], '127.0.0.1');
  }

  function broadcast(event, data) {
    for (const viewer of viewers) {
      try {
        viewer.res.write(`event: ${event}\ndata: ${data}\n\n`);
      } catch {}
    }
  }

  return {
    listen,
    broadcast,
    getPort: () => port,
    hasAlertViewer: () => [...viewers].some((viewer) => viewer.kind === 'alerts'),
    hasViewer: (kind) => [...viewers].some((viewer) => viewer.kind === kind)
  };
}

module.exports = { createObsServer };
