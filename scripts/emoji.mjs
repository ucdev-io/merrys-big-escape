/*
 * 😀 The game's emoji set: a picture of every emoji the code uses, so they look the same on every phone and computer
 * (and none come out as empty boxes on an older one). They're from Microsoft's Fluent Emoji in its 3D style
 * (https://github.com/microsoft/fluentui-emoji, MIT licence), made small (120 px WebP) into public/emoji/<code points>.webp
 * and listed in src/ui/emojiSet.js for ui/icons.js. Emoji with our own painted icon (icons.js ICONS) are left out:
 * theirs is shown anyway.
 *
 *   npm run emoji              fetch the new ones, drop the ones no longer used, write the list
 *   npm run emoji -- --check   only say which emoji in the code have no picture yet (exit 1 if any)
 *   npm run emoji -- --update  fetch Fluent's newest first
 *
 * Run it after putting new emoji in the code (till then they show as the device's own). Needs git and ffmpeg. Fluent's
 * files are fetched once, just the ones needed, into node_modules/.cache/fluent-emoji.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EMOJI_RE, bare, emojiKey, looksEmoji } from '../src/ui/emojiKey.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public/emoji');
const LIST = path.join(ROOT, 'src/ui/emojiSet.js');
const CACHE = path.join(ROOT, 'node_modules/.cache/fluent-emoji');
const REPO = 'https://github.com/microsoft/fluentui-emoji.git';
const SIZE = 120, QUALITY = 85, COMMON = 40;
const args = process.argv.slice(2);
const git = (...a) => execFileSync('git', ['-C', CACHE, ...a], { encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['pipe', 'pipe', 'inherit'] });

// 1. Every emoji in the code (src/, index.html) that's meant to look like one, and how often it's there
const files = [path.join(ROOT, 'index.html')];
(function walk(dir) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) walk(p);
    else if (/[.](js|css|html)$/.test(f.name)) files.push(p);
  }
})(path.join(ROOT, 'src'));
const icons = fs.readFileSync(path.join(ROOT, 'src/ui/icons.js'), 'utf8');
const painted = new Set([...icons.slice(icons.indexOf('ICONS = {'), icons.indexOf('};')).matchAll(/'([^']+)': '/g)].map((m) => bare(m[1])));
// (not counting comments: whole comment lines, and a `// …` at the end of a line. Roughly: an emoji only in a
// comment isn't worth a picture, and the most-seen are counted by what's shown)
const code = (text) => text.split('\n').filter((l) => !/^\s*(\/\/|\/\*|\*|<!--)/.test(l)).map((l) => l.replace(/(^|\s)\/\/\s.*$/, '').replace(/\/\*.*?\*\//g, '')).join('\n');
const uses = new Map(); // key -> { e, n }
for (const f of files) {
  for (const [e] of code(fs.readFileSync(f, 'utf8')).matchAll(EMOJI_RE)) {
    if (!looksEmoji(e) || painted.has(bare(e))) continue;
    const k = emojiKey(e), u = uses.get(k) ?? { e: bare(e), n: 0 };
    u.n++;
    uses.set(k, u);
  }
}
const have = new Set(fs.existsSync(OUT) ? fs.readdirSync(OUT).filter((f) => f.endsWith('.webp')).map((f) => f.slice(0, -5)) : []);

if (args.includes('--check')) {
  const NONE = await import('../src/ui/emojiSet.js').then((m) => m.NONE ?? [], () => []); // (not in Fluent, last time it looked)
  const missing = [...uses].filter(([k]) => !have.has(k) && !NONE.includes(k)), not = [...uses.keys()].filter((k) => NONE.includes(k)).length;
  console.log(`${uses.size} emoji in the code: ${uses.size - missing.length - not} with a picture${not ? `, ${not} not in Fluent (they stay the device's own)` : ''}.`);
  if (missing.length) console.log(`No picture yet (npm run emoji): ${missing.map(([, u]) => u.e).join(' ')}`);
  process.exit(missing.length ? 1 : 0);
}

// 2. Fluent's list: every folder's metadata (which emoji it is) and its files, without fetching the pictures yet
if (!fs.existsSync(path.join(CACHE, '.git'))) {
  fs.mkdirSync(path.dirname(CACHE), { recursive: true });
  execFileSync('git', ['clone', '--quiet', '--depth', '1', '--filter=blob:none', '--no-checkout', REPO, CACHE], { stdio: 'inherit' });
} else if (args.includes('--update')) {
  git('fetch', '--quiet', '--depth', '1', 'origin');
  git('reset', '--quiet', '--hard', 'FETCH_HEAD');
}
// (the metadata checked out: again if a run was cut short before it was all there, the licence being the last word)
if (!fs.existsSync(path.join(CACHE, 'LICENSE')) || args.includes('--update')) {
  git('sparse-checkout', 'set', '--no-cone', '/LICENSE', '/assets/*/metadata.json');
  git('checkout', '--quiet');
}
const byDir = new Map();
// (quotePath off: folder names with letters like ñ come out as they are, not as "Pi\303\261ata")
for (const p of git('-c', 'core.quotePath=false', 'ls-tree', '-r', '--name-only', 'HEAD', 'assets').split('\n').filter(Boolean)) {
  const dir = p.split('/')[1];
  if (!byDir.has(dir)) byDir.set(dir, []);
  byDir.get(dir).push(p);
}
const TONES = ['Default', 'Light', 'Medium-Light', 'Medium', 'Medium-Dark', 'Dark'];
const fluent = new Map(); // key -> path of its 3D picture
const keyOf = (u) => u.split(' ').filter((c) => c !== 'fe0f').join('-');
const noMeta = [];
for (const [dir, paths] of byDir) {
  const metaFile = path.join(CACHE, 'assets', dir, 'metadata.json');
  if (!fs.existsSync(metaFile)) { if (paths.some((p) => p.endsWith('metadata.json'))) noMeta.push(dir); continue; }
  const meta = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
  const pick = (sub) => paths.find((p) => p.startsWith(`assets/${dir}/${sub}3D/`) && p.endsWith('.png'));
  if (meta.unicodeSkintones) meta.unicodeSkintones.forEach((u, i) => { const p = pick(`${TONES[i]}/`); if (p) fluent.set(keyOf(u), p); });
  else { const p = pick(''); if (p) fluent.set(keyOf(meta.unicode), p); }
}

// (a half-made cache would look like Fluent had hardly any emoji, and every picture would be dropped below: stop instead)
if (noMeta.length || fluent.size < 1000) {
  console.error(`✗ Fluent's list looks incomplete (${fluent.size} emoji found${noMeta.length ? `, ${noMeta.length} folders without their metadata, like "${noMeta[0]}"` : ''}). Nothing was changed. Try again with --update, or delete ${CACHE}.`);
  process.exit(1);
}

// 3. The new ones: their pictures fetched (all in one go), made small
const want = [...uses.keys()].filter((k) => fluent.has(k));
const none = [...uses].filter(([k]) => !fluent.has(k)).map(([, u]) => u.e);
const fresh = want.filter((k) => !have.has(k));
fs.mkdirSync(OUT, { recursive: true });
if (fresh.length) {
  const bs = String.fromCharCode(92), quote = (p) => `/${p.replace(/[*?[]/g, (c) => bs + c)}`;
  execFileSync('git', ['-C', CACHE, 'sparse-checkout', 'add', '--stdin'], { input: fresh.map((k) => quote(fluent.get(k))).join('\n'), stdio: ['pipe', 'inherit', 'inherit'] });
  for (const k of fresh) {
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', path.join(CACHE, fluent.get(k)), '-vf', `scale=${SIZE}:${SIZE}:flags=lanczos`,
      '-c:v', 'libwebp', '-quality', String(QUALITY), '-compression_level', '6', path.join(OUT, `${k}.webp`)], { stdio: 'inherit' });
  }
}
// (and the ones the code doesn't use any more, gone)
const gone = [...have].filter((k) => !want.includes(k));
for (const k of gone) fs.rmSync(path.join(OUT, `${k}.webp`));

// 4. The list for icons.js, and the licence beside the pictures
const common = want.slice().sort((a, b) => uses.get(b).n - uses.get(a).n).slice(0, COMMON);
fs.writeFileSync(LIST, `// Made by scripts/emoji.mjs (npm run emoji), so don't change it here. The emoji there's a picture of in public/emoji
// (Microsoft's Fluent Emoji, 3D style, MIT licence), named by their code points; and the ${COMMON} the game shows most,
// fetched early (see icons.js).
export const EMOJI = new Set('${want.slice().sort().join(' ')}'.split(' '));
export const COMMON = '${common.join(' ')}'.split(' ');
// (and the ones in the code that Fluent hasn't got: they stay the device's own)
export const NONE = '${[...uses.keys()].filter((k) => !fluent.has(k)).join(' ')}'.split(' ');
`);
fs.writeFileSync(path.join(OUT, 'LICENSE.txt'), `The emoji pictures in this folder are from Microsoft's Fluent Emoji, 3D style
(https://github.com/microsoft/fluentui-emoji), made smaller for the game by scripts/emoji.mjs. Their licence:

${fs.readFileSync(path.join(CACHE, 'LICENSE'), 'utf8').trim()}
`);
const kb = Math.round(want.reduce((a, k) => a + fs.statSync(path.join(OUT, `${k}.webp`)).size, 0) / 1024);
console.log(`${want.length} emoji pictures in public/emoji (${kb} KB): ${fresh.length} new, ${gone.length} dropped.`);
if (none.length) console.log(`Not in Fluent (they stay the device's own): ${none.join(' ')}`);
