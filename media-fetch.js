// Downloads pictures and sounds that viewers link in chat (custom Tippy) into a local cache.
// Guards: http/https only, public addresses only (checked after DNS and on every redirect), size and time limits,
// file type by its first bytes (not by the name), and a bounded cache.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const dns = require('dns');
const net = require('net');
const http = require('http');
const https = require('https');

const LIMITS = { image: 8 * 1024 * 1024, sound: 5 * 1024 * 1024 };
const TIMEOUT = 10000;
const MAX_REDIRECTS = 3;
const CACHE_BYTES = 200 * 1024 * 1024;
const CACHE_FILES = 300;

function isPrivateAddress(address) {
  const family = net.isIP(address);
  if (family === 4) {
    const [a, b] = address.split('.').map(Number);
    return (
      a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224
    );
  }
  if (family === 6) {
    const lower = address.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]);
    return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(lower);
  }
  return true;
}

// File type by the first bytes.
function sniff(buffer) {
  const ascii = (start, end) => buffer.subarray(start, end).toString('latin1');
  if (buffer.length >= 8 && buffer[0] === 0x89 && ascii(1, 4) === 'PNG') return { kind: 'image', ext: '.png' };
  if (ascii(0, 4) === 'GIF8') return { kind: 'image', ext: '.gif' };
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return { kind: 'image', ext: '.webp' };
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return { kind: 'image', ext: '.jpg' };
  if (ascii(0, 4) === 'OggS') return { kind: 'sound', ext: '.ogg' };
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WAVE') return { kind: 'sound', ext: '.wav' };
  if (ascii(0, 3) === 'ID3' || (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)) return { kind: 'sound', ext: '.mp3' };
  if (ascii(4, 8) === 'ftyp') return { kind: 'sound', ext: '.m4a' };
  return null;
}

function createMediaFetcher({ dir, log, allowPrivate = false }) {
  // DNS lookup used by the request itself, so the checked address is the one connected to (no rebinding).
  function safeLookup(hostname, options, callback) {
    dns.lookup(hostname, { all: true }, (error, addresses) => {
      if (error) return callback(error);
      const allowed = addresses.filter((item) => allowPrivate || !isPrivateAddress(item.address));
      if (!allowed.length) return callback(new Error(`blocked address for ${hostname}`));
      if (options && options.all) return callback(null, allowed);
      return callback(null, allowed[0].address, allowed[0].family);
    });
  }

  function request(url, kind, redirects = 0) {
    return new Promise((resolve, reject) => {
      let parsed;
      try {
        parsed = new URL(url);
      } catch {
        return reject(new Error('bad link'));
      }
      if (!/^https?:$/.test(parsed.protocol)) return reject(new Error('only http/https links'));
      if (net.isIP(parsed.hostname.replace(/^\[|\]$/g, '')) && !allowPrivate && isPrivateAddress(parsed.hostname.replace(/^\[|\]$/g, ''))) {
        return reject(new Error('blocked address'));
      }
      const client = parsed.protocol === 'https:' ? https : http;
      const req = client.get(parsed, { lookup: safeLookup, timeout: TIMEOUT, headers: { 'User-Agent': 'TwitchChat-Tippy/1.0', Accept: '*/*' } }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          if (redirects >= MAX_REDIRECTS) return reject(new Error('too many redirects'));
          return resolve(request(new URL(res.headers.location, parsed).href, kind, redirects + 1));
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode}`));
        }
        const limit = LIMITS[kind];
        if (Number(res.headers['content-length']) > limit) {
          res.destroy();
          return reject(new Error('file is too big'));
        }
        const chunks = [];
        let size = 0;
        res.on('data', (chunk) => {
          size += chunk.length;
          if (size > limit) {
            res.destroy();
            reject(new Error('file is too big'));
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => resolve(Buffer.concat(chunks)));
        res.on('error', reject);
      });
      req.on('timeout', () => req.destroy(new Error('timeout')));
      req.on('error', reject);
    });
  }

  function prune() {
    try {
      const files = fs
        .readdirSync(dir)
        .map((name) => {
          const stat = fs.statSync(path.join(dir, name));
          return { name, size: stat.size, time: stat.mtimeMs };
        })
        .sort((a, b) => b.time - a.time);
      let total = 0;
      files.forEach((file, index) => {
        total += file.size;
        if (index >= CACHE_FILES || total > CACHE_BYTES) fs.unlinkSync(path.join(dir, file.name));
      });
    } catch (error) {
      log(error);
    }
  }

  // Returns the cached file name for the link, downloading it if needed. kind: 'image' | 'sound'.
  async function fetchMedia(url, kind) {
    fs.mkdirSync(dir, { recursive: true });
    const key = crypto.createHash('sha1').update(`${kind}:${url}`).digest('hex').slice(0, 24);
    const cached = fs.readdirSync(dir).find((name) => name.startsWith(`${key}.`));
    if (cached) {
      const now = new Date();
      fs.utimesSync(path.join(dir, cached), now, now);
      return cached;
    }
    const buffer = await request(url, kind);
    const type = sniff(buffer);
    if (!type || type.kind !== kind) throw new Error(kind === 'image' ? 'not a picture' : 'not a sound');
    const name = `${key}${type.ext}`;
    fs.writeFileSync(path.join(dir, name), buffer);
    prune();
    return name;
  }

  return { fetchMedia, dir };
}

module.exports = { createMediaFetcher, isPrivateAddress, sniff };
