const fs = require('fs');

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(file, value) {
  fs.writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value));
}

function createLogger(initialFile) {
  let target = initialFile;
  const log = (error) => {
    try {
      fs.appendFileSync(target, `${new Date().toISOString()} ${(error && error.stack) || error}\n`);
    } catch {}
  };
  log.setFile = (file) => {
    target = file;
  };
  return log;
}

module.exports = { readJson, writeJson, createLogger };
