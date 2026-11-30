const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const AUDIO_FILE = /\.(mp3|ogg|wav|m4a)$/i;

// All alert sounds live in one folder; which file plays for which alert is chosen in the program.
function createSoundLibrary(root) {
  function ensureFolders() {
    fs.mkdirSync(root, { recursive: true });
  }

  function audioFiles(dir) {
    try {
      return fs
        .readdirSync(dir, { withFileTypes: true })
        .filter((entry) => entry.isFile() && AUDIO_FILE.test(entry.name))
        .map((entry) => entry.name)
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
    } catch {
      return [];
    }
  }

  function freeName(name, prefix) {
    if (!fs.existsSync(path.join(root, name))) return name;
    const ext = path.extname(name);
    const base = path.basename(name, ext);
    for (let index = 0; ; index += 1) {
      const candidate = `${prefix ? `${prefix}-` : ''}${base}${index ? `-${index}` : ''}${ext}`;
      if (!fs.existsSync(path.join(root, candidate))) return candidate;
    }
  }

  // Older versions kept sounds in alerts/ and alerts/<paid|follow|sub|…>/. Moves them into the one folder and
  // returns { 'paid/a.wav': 'a.wav', … } so the saved per-alert choices can be renamed too.
  function migrateLegacyFolders() {
    const renamed = {};
    const legacy = path.join(root, 'alerts');
    if (!fs.existsSync(legacy)) return renamed;
    const folders = [''];
    try {
      for (const entry of fs.readdirSync(legacy, { withFileTypes: true })) if (entry.isDirectory()) folders.push(entry.name);
    } catch {}
    for (const folder of folders) {
      const dir = path.join(legacy, folder);
      for (const file of audioFiles(dir)) {
        const target = freeName(file, folder);
        try {
          fs.renameSync(path.join(dir, file), path.join(root, target));
          renamed[folder ? `${folder}/${file}` : file] = target;
        } catch {}
      }
      if (folder) {
        try {
          fs.rmdirSync(dir); // only succeeds when nothing else is left in it
        } catch {}
      }
    }
    try {
      fs.rmdirSync(legacy);
    } catch {}
    return renamed;
  }

  function sameFile(a, b) {
    try {
      return fs.statSync(a).size === fs.statSync(b).size && fs.readFileSync(a).equals(fs.readFileSync(b));
    } catch {
      return false;
    }
  }

  // Copies a sound picked anywhere on the computer into the folder (so it keeps working if the original moves
  // and OBS can play it too). Returns the file name in the folder; the same file is not copied twice.
  function importFile(source) {
    const name = path.basename(String(source));
    const fail = (code) => Object.assign(new Error(`${code}: ${name}`), { code, file: name });
    if (!AUDIO_FILE.test(name)) throw fail('NOT_AUDIO');
    if (!fs.statSync(source).isFile()) throw fail('NOT_FILE');
    ensureFolders();
    const ext = path.extname(name);
    const base = path.basename(name, ext);
    for (let index = 0; ; index += 1) {
      const candidate = `${base}${index ? `-${index}` : ''}${ext}`;
      const target = path.join(root, candidate);
      if (path.resolve(source) === path.resolve(target)) return candidate;
      if (!fs.existsSync(target)) {
        fs.copyFileSync(source, target);
        return candidate;
      }
      if (sameFile(source, target)) return candidate;
    }
  }

  // Any folder on the computer, used as-is for "random from this folder" (nothing is copied).
  function listFolder(dir, makeUrl) {
    return audioFiles(dir).map((file) => ({ rel: file, url: makeUrl(file) }));
  }

  function list(baseUrl) {
    return audioFiles(root).map((file) => ({ rel: file, url: `${baseUrl}${encodeURIComponent(file)}` }));
  }

  return {
    root,
    ensureFolders,
    migrateLegacyFolders,
    importFile,
    listFolder,
    audioFile: (name) => AUDIO_FILE.test(name),
    list,
    fileUrlBase: () => `${pathToFileURL(root).href}/`
  };
}

module.exports = { createSoundLibrary };
