// Builds ui/changelog.json (shown by the app after an update) and release-notes.md (the release text)
// from commits between release tags vX.Y.Z. Usage: VERSION=2.5.3 node .github/scripts/changelog.mjs
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const MAX_VERSIONS = 20;
const MAX_NOTES = 25;
const version = process.env.VERSION;
if (!version) throw new Error('VERSION is not set');

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const parts = (tag) => tag.slice(1).split('.').map(Number);
const compare = (a, b) => {
  const [x, y] = [parts(a), parts(b)];
  for (let index = 0; index < 3; index += 1) if (x[index] !== y[index]) return y[index] - x[index];
  return 0;
};

const tags = git('tag', '--list', 'v*')
  .split('\n')
  .filter((tag) => /^v\d+\.\d+\.\d+$/.test(tag) && tag !== `v${version}`)
  .sort(compare);

// Notes of a range, newest commit first, merges skipped. A commit whose message has "- item" lines
// contributes those items; otherwise its subject line.
function notes(range) {
  const out = git('log', '--no-merges', '--format=%B%x1e', ...(range ? [range] : []));
  const items = [];
  for (const message of out.split('\x1e')) {
    const lines = message.split('\n').map((line) => line.trim());
    const subject = lines.find(Boolean);
    if (!subject) continue;
    const bullets = lines.filter((line) => /^[-*•]\s+\S/.test(line)).map((line) => line.replace(/^[-*•]\s+/, ''));
    items.push(...(bullets.length ? bullets : [subject]));
  }
  return items.slice(0, MAX_NOTES);
}

const dateOf = (ref) => git('log', '-1', '--format=%cs', ref);

const versions = [{ version, date: new Date().toISOString().slice(0, 10), notes: notes(tags[0] ? `${tags[0]}..HEAD` : '') }];
tags.slice(0, MAX_VERSIONS - 1).forEach((tag, index) => {
  const older = tags[index + 1];
  versions.push({ version: tag.slice(1), date: dateOf(tag), notes: notes(older ? `${older}..${tag}` : tag) });
});

writeFileSync('ui/changelog.json', `${JSON.stringify({ versions }, null, 2)}\n`);
const current = versions[0].notes;
writeFileSync('release-notes.md', current.length ? `${current.map((line) => `- ${line}`).join('\n')}\n` : '- Мелкие исправления\n');
console.log(`changelog: ${versions.length} version(s), ${current.length} note(s) for ${version}`);
