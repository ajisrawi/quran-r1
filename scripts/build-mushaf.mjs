// Builds data/mushaf.json: the Madinah Mushaf text (KFGQPC Hafs), split into its 604 pages.
// Every verse is checked letter by letter against the Tanzil text; any difference stops the build.
// Run from anywhere: node scripts/build-mushaf.mjs
import { mkdirSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
async function get(url) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.text();
    } catch (e) {
      if (i === 4) throw new Error(url + ': ' + e.message);
      await new Promise(r => setTimeout(r, 1000 * (i + 1)));
    }
  }
}

// ---- text, page by page ----
const pages = [], juzOf = [], juzStart = [];
let next = 1;
await Promise.all(Array.from({ length: 12 }, async () => {
  while (next <= 604) {
    const p = next++;
    const verses = [];
    for (let n = 1; n;) {
      const j = JSON.parse(await get(`https://api.quran.com/api/v4/verses/by_page/${p}?fields=text_qpc_hafs&per_page=50&page=${n}`));
      verses.push(...j.verses);
      n = j.pagination.next_page;
    }
    pages[p - 1] = verses.map(v => [...v.verse_key.split(':').map(Number), v.text_qpc_hafs]);
    juzOf[p - 1] = verses[0].juz_number;
    // A juz can begin partway down a page, so keep its first verse. Verse ids run 1 to 6236.
    for (const v of verses) if (!(juzStart[v.juz_number - 1]?.id < v.id)) juzStart[v.juz_number - 1] = { id: v.id, key: v.verse_key };
  }
}));

// ---- checks ----
const fail = m => { console.error('FAILED: ' + m); process.exit(1); };
const tanzil = new Map();
for (const line of (await get('https://tanzil.net/pub/download/index.php?quranType=uthmani&outType=txt-2&agree=true')).split('\n')) {
  const m = line.match(/^(\d+)\|(\d+)\|(.+)$/);
  if (m) tanzil.set(m[1] + ':' + m[2], m[3].trim());
}
if (tanzil.size !== 6236) fail('Tanzil has ' + tanzil.size + ' verses');

// Letters only: the two sources encode vowel signs differently, but the letters must agree.
const letters = s => s.normalize('NFD').replace(/[^\u0621-\u063A\u0641-\u064A\u0671]/g, '')
  .replace(/\u0671/g, '\u0627').replace(/\u0649/g, '\u064A').replace(/\u0621/g, '');
const basmala = letters(tanzil.get('1:1'));
const flat = pages.flat();
if (flat.length !== 6236) fail('expected 6236 verses, got ' + flat.length);
const digits = n => String(n).replace(/\d/g, d => String.fromCharCode(0x660 + +d));
const diffs = [];
let ps = 1, pa = 0;
for (const [s, a, text] of flat) {
  if (!(s === ps && a === pa + 1) && !(s === ps + 1 && a === 1)) fail(`order breaks at ${s}:${a}`);
  ps = s; pa = a;
  if (!text.endsWith(digits(a))) fail(`${s}:${a} has no verse number`);
  let want = letters(tanzil.get(`${s}:${a}`));
  if (a === 1 && s !== 1 && s !== 9 && want.startsWith(basmala)) want = want.slice(basmala.length);
  if (letters(text) !== want) diffs.push(`${s}:${a}\n  ${letters(text)}\n  ${want}`);
}
if (juzStart.filter(Boolean).length !== 30) fail('juz list is incomplete');
if (diffs.length) fail(diffs.length + ' verses differ from Tanzil\n' + diffs.slice(0, 12).join('\n'));

// ---- ta'anuq (mu'anaqah): the paired three-dot stops of Indo-Pak mushafs ----
// Kept as word positions beside the text, so the KFGQPC text itself is never altered.
const DOTS = '\u06DB';
const verses = async f => JSON.parse(await get('https://api.quran.com/api/v4/quran/verses/' + f)).verses
  .map(v => [v.verse_key, v['text_' + f]]).filter(v => v[1].includes(DOTS));
const [indopak, nastaleeq] = await Promise.all([verses('indopak'), verses('indopak_nastaleeq')]);
const count = text => text.split(DOTS).length - 1;
const inIndopak = new Map(indopak);
for (const [k, text] of nastaleeq) if (!(count(inIndopak.get(k) || '') >= count(text))) fail(`${k}: Indo-Pak texts disagree on ta'anuq`);

// The source's word splitting has slips, so find each marked word by the consonants that come before the dots.
// Vowel letters are left out because the two traditions spell them differently.
const consonants = s => s.normalize('NFD').replace(/[\u06A9\u06AA]/g, '\u0643').replace(/[^\u0628\u062A-\u063A\u0641-\u0647]/g, '');
const textOf = new Map(flat.map(([s, a, text]) => [s + ':' + a, text]));
const taanuq = indopak.flatMap(([key, text]) => {
  const words = textOf.get(key).split(/\s+/);
  return text.split(DOTS).slice(0, -1).map((_, i, parts) => {
    const before = consonants(parts.slice(0, i + 1).join(''));
    const n = words.findIndex((_, w) => consonants(words.slice(0, w + 1).join('')) === before);
    if (n < 0) fail(key + ": cannot place a ta'anuq mark");
    return [key, n];
  });
}); // in order, so entries 0-1, 2-3, ... are pairs
if (taanuq.length % 2) fail("odd number of ta'anuq marks");
for (let i = 0; i < taanuq.length; i += 2) {
  const [a, b] = [taanuq[i], taanuq[i + 1]].map(m => m && flat.findIndex(v => v[0] + ':' + v[1] === m[0]));
  if (!(b - a === 0 || b - a === 1)) fail("unpaired ta'anuq at " + taanuq[i][0]);
}

mkdirSync(new URL('data/', root), { recursive: true });
writeFileSync(new URL('data/mushaf.json', root), JSON.stringify({
  source: 'KFGQPC Hafs text via quran.com, checked against the Tanzil Project text (tanzil.net). Do not edit.',
  juz: juzOf, juzStart: juzStart.map(j => j.key), taanuq, pages,
}));
console.log(`${flat.length} verses on ${pages.length} pages, all matching Tanzil; ${taanuq.length / 2} ta'anuq pairs`);
if (process.argv.includes('--list')) for (let i = 0; i < taanuq.length; i += 2) console.log([0, 1].map(k => { const [key, n] = taanuq[i + k]; return key + ' ' + textOf.get(key).split(/\s+/)[n]; }).join('  |  '));
