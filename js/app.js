/* Quran streamer for rabbit r1 creations. Audio and reciter list: mp3quran.net */
(() => {
'use strict';

const $ = id => document.getElementById(id);
const audio = new Audio();
audio.preload = 'none';

const TEXT = {
  en: {
    surahs: 'Surahs', reciters: 'Reciters', options: 'Options', jump: 'Jump', surah: 'Surah',
    meccan: 'Meccan', medinan: 'Medinan', loading: 'Loading…', retrying: 'Reconnecting…',
    failed: 'Can’t play. Check Wi‑Fi', volume: 'Volume', style: 'Recitation style', count: n => n + ' surahs',
    after: 'After each surah', afterV: { next: 'Play next', repeat: 'Repeat it', shuffle: 'Shuffle', stop: 'Stop' },
    sleep: 'Sleep timer', off: 'Off', min: n => n + ' min', end: 'End of surah',
    speed: 'Speed', lang: 'Language', langV: 'English', full: 'Reciters shown', fullV: ['All', 'Full Quran only'],
    prev: 'Previous surah', next: 'Next surah', play: 'Play', pause: 'Pause', back: 'Back', fav: 'Favorite', seek: 'Position',
    mushaf: 'Mushaf', juz: 'Juz', page: 'Page', place: (j, p) => `Juz ${j} · ${p}`, size: 'Text size', night: 'Night colors',
    nextPage: 'Next page', prevPage: 'Previous page', noText: 'Can’t load the Mushaf. Check Wi‑Fi, then open it again.',
    noTiming: 'No verse timing for this reciter', notHafs: 'Verse audio needs a Hafs recitation', noSurah: 'Reciter has no recording of this surah',
  },
  ar: {
    surahs: 'السور', reciters: 'القراء', options: 'الخيارات', jump: 'انتقال', surah: 'سورة',
    meccan: 'مكية', medinan: 'مدنية', loading: 'جارٍ التحميل…', retrying: 'إعادة الاتصال…',
    failed: 'تعذر التشغيل، تحقق من الشبكة', volume: 'الصوت', style: 'الرواية', count: n => n + ' سورة',
    after: 'بعد كل سورة', afterV: { next: 'السورة التالية', repeat: 'تكرار السورة', shuffle: 'عشوائي', stop: 'توقف' },
    sleep: 'مؤقت النوم', off: 'إيقاف', min: n => n + ' دقيقة', end: 'نهاية السورة',
    speed: 'السرعة', lang: 'اللغة', langV: 'العربية', full: 'القراء المعروضون', fullV: ['الكل', 'المصحف الكامل فقط'],
    prev: 'السورة السابقة', next: 'السورة التالية', play: 'تشغيل', pause: 'إيقاف مؤقت', back: 'رجوع', fav: 'المفضلة', seek: 'الموضع',
    mushaf: 'المصحف', juz: 'الجزء', page: 'صفحة', place: (j, p) => `جزء ${j} · ${p}`, size: 'حجم الخط', night: 'ألوان ليلية',
    nextPage: 'الصفحة التالية', prevPage: 'الصفحة السابقة', noText: 'تعذر تحميل المصحف. تحقق من الشبكة ثم افتحه مجددًا.',
    noTiming: 'لا يوجد توقيت للآيات لهذا القارئ', notHafs: 'صوت الآيات متاح لرواية حفص فقط', noSurah: 'لا يوجد تسجيل لهذه السورة',
  },
};
const PLAY = 'M8 5v14l11-7z', PAUSE = 'M6.500 5h4v14h-4zM13.500 5h4v14h-4z';
const STAR = '<svg viewBox="0 0 24 24"><path d="m12 2.500 2.900 6.300 6.900.8-5.100 4.700 1.400 6.800-6.100-3.400-6.100 3.400 1.400-6.800-5.100-4.700 6.900-.8z"/></svg>';
const SLEEP = [0, 15, 30, 60, 90, 'end'];
const SPEEDS = [1, 1.25, 1.5, 0.75];

const state = {
  reciter: 123, style: 0, surah: 1, pos: 0, dur: 0,
  volume: 1, speed: 1, after: 'next', lang: 'en', fullOnly: false, favs: [], saved: 0,
  mPage: 0, mFor: 0, mSize: 1, mNight: false,
};
let reciters = RECITERS;
let sleep = 0, sleepAt = 0;
let wantPlay = false, loaded = false, resumeAt = 0, retries = 0, retryTimer = 0;

const t = () => TEXT[state.lang];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ---------- storage: creationStorage on the r1, localStorage elsewhere ---------- */
const KEY = 'quran_state';
function save() {
  state.saved = Date.now();
  const json = JSON.stringify(state);
  try { localStorage.setItem(KEY, json); } catch {}
  // State is ASCII only (ids, numbers, flags), so btoa is safe.
  try { window.creationStorage?.plain.setItem(KEY, btoa(json))?.catch?.(() => {}); } catch {}
}
async function restore() {
  const found = [];
  try { found.push(JSON.parse(localStorage.getItem(KEY))); } catch {}
  try {
    const raw = await Promise.race([
      window.creationStorage?.plain.getItem(KEY), new Promise(r => setTimeout(r, 1500)),
    ]);
    if (raw) found.push(JSON.parse(atob(raw)));
  } catch {}
  const latest = found.filter(Boolean).sort((a, b) => b.saved - a.saved)[0];
  if (latest) Object.assign(state, latest);
}

/* ---------- catalogue ---------- */
const reciter = () => reciters.find(r => r.id === state.reciter) || reciters[0];
const style = () => reciter().styles.find(s => s.id === state.style) || reciter().styles[0];
const surahsOf = s => s.list || ALL_SURAHS;
const nameOf = r => (state.lang === 'ar' ? r.ar : r.en);
const styleName = s => (state.lang === 'ar' ? s.ar : s.en);
const isFull = r => r.styles.some(s => !s.list);

// Bundled list shows immediately; the live one replaces it so moved servers keep working.
async function refreshReciters() {
  try {
    const get = async l => (await (await fetch('https://mp3quran.net/api/v3/reciters?language=' + l)).json()).reciters;
    const [en, ar] = await Promise.all([get('eng'), get('ar')]);
    const fresh = mergeReciters(en, ar);
    if (fresh.length < 50) return;
    reciters = fresh;
    fixSelection();
    renderPlayer();
  } catch {}
}
function fixSelection() {
  state.reciter = reciter().id;
  state.style = style().id;
  const list = surahsOf(style());
  if (!list.includes(state.surah)) { state.surah = list[0]; state.pos = state.dur = 0; }
}

/* ---------- playback ---------- */
function setStatus(s) {
  $('status').textContent = s;
  if (mushafOpen && s && s !== t().loading) message(s);
}

function start(at = 0) {
  clearTimeout(retryTimer);
  wantPlay = true;
  loaded = true;
  resumeAt = state.pos = at;
  audio.src = style().server + String(state.surah).padStart(3, '0') + '.mp3';
  audio.playbackRate = audio.defaultPlaybackRate = state.speed;
  setStatus(t().loading);
  tryPlay();
  renderPlayer();
}
function tryPlay() {
  audio.play().catch(e => {
    // AbortError: a newer load replaced this one. Media errors go through the 'error' event.
    if (e.name === 'NotAllowedError') { wantPlay = false; setStatus(''); renderPlay(); }
  });
}
function toggle() {
  if (wantPlay) {
    wantPlay = false;
    clearTimeout(retryTimer);
    audio.pause();
    setStatus('');
    save();
  } else if (!loaded || audio.error) {
    retries = 0;
    start(state.pos);
  } else {
    wantPlay = true;
    tryPlay();
  }
  renderPlay();
}
function playSurah(n) {
  state.surah = n;
  state.pos = state.dur = 0;
  retries = 0;
  start();
  save();
}
function step(dir) {
  const list = surahsOf(style());
  const i = list.indexOf(state.surah);
  return list[(i + dir + list.length) % list.length];
}
function go(n) {
  if (wantPlay) return playSurah(n);
  audio.pause();
  loaded = false;
  state.surah = n;
  state.pos = state.dur = 0;
  setStatus('');
  renderPlayer();
  save();
}
const next = () => {
  if (state.after !== 'shuffle') return go(step(1));
  const others = surahsOf(style()).filter(n => n !== state.surah);
  go(others.length ? others[Math.floor(Math.random() * others.length)] : state.surah);
};
const prev = () => (state.pos > 5 ? seek(0) : go(step(-1)));

function seek(sec) {
  state.pos = sec;
  if (loaded && audio.readyState) audio.currentTime = sec;
  else resumeAt = sec;
  renderTime();
}
function stopForSleep() {
  sleep = sleepAt = 0;
  wantPlay = false;
  audio.pause();
  setStatus('');
  renderPlay();
  save();
}

audio.addEventListener('loadedmetadata', () => {
  if (resumeAt > 0 && resumeAt < audio.duration - 2) audio.currentTime = resumeAt;
  resumeAt = 0;
  state.dur = audio.duration;
});
audio.addEventListener('playing', () => { retries = 0; setStatus(''); renderPlay(); });
audio.addEventListener('waiting', () => { if (wantPlay) setStatus(t().loading); });
audio.addEventListener('pause', () => {
  // Paused from outside the app (system audio focus): keep the button truthful.
  if (wantPlay && loaded && !audio.ended && !audio.error && audio.readyState > 2) { wantPlay = false; renderPlay(); }
});
let lastSave = 0;
audio.addEventListener('timeupdate', () => {
  if (!loaded || resumeAt || !audio.readyState || dragging) return;
  state.pos = audio.currentTime;
  renderTime();
  follow();
  if (Date.now() - lastSave > 10000) { lastSave = Date.now(); save(); }
});
audio.addEventListener('ended', () => {
  state.pos = 0;
  if (sleep === 'end') { loaded = false; stopForSleep(); renderTime(); return; }
  if (state.after === 'repeat') return playSurah(state.surah);
  if (state.after === 'stop') { wantPlay = loaded = false; renderPlayer(); save(); return; }
  next();
});
audio.addEventListener('error', () => {
  if (!loaded || !wantPlay) return;
  if (retries < 4) {
    retries++;
    setStatus(t().retrying);
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => start(state.pos), 1500 * retries);
  } else {
    wantPlay = false;
    renderPlay();
    setStatus(t().failed);
  }
});
setInterval(() => { if (sleepAt && Date.now() >= sleepAt) stopForSleep(); }, 1000);

/* ---------- player view ---------- */
function clock(s) {
  if (!isFinite(s)) s = 0;
  s = Math.floor(s);
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = String(s % 60).padStart(2, '0');
  return h ? h + ':' + String(m).padStart(2, '0') + ':' + ss : m + ':' + ss;
}
function renderTime() {
  const ratio = state.dur ? Math.min(1, state.pos / state.dur) : 0;
  $('fill').style.transform = `scaleX(${ratio})`;
  $('now').textContent = clock(state.pos);
  $('total').textContent = clock(state.dur);
  $('bar').setAttribute('aria-valuenow', Math.round(ratio * 100));
  $('bar').setAttribute('aria-valuetext', clock(state.pos));
}
function renderPlay() {
  $('playIcon').setAttribute('d', wantPlay ? PAUSE : PLAY);
  $('mPlayIcon').setAttribute('d', wantPlay ? PAUSE : PLAY);
  for (const id of ['play', 'mPlay']) $(id).setAttribute('aria-label', wantPlay ? t().pause : t().play);
}
function renderPlayer() {
  const [en, ar, meccan] = SURAHS[state.surah - 1];
  const place = meccan ? t().meccan : t().medinan;
  document.documentElement.lang = state.lang;
  $('app').dir = state.lang === 'ar' ? 'rtl' : 'ltr';
  $('reciterName').textContent = nameOf(reciter());
  $('styleName').textContent = styleName(style());
  $('surahAr').textContent = ar;
  $('surahSub').textContent = state.lang === 'ar'
    ? `${t().surah} ${state.surah} · ${place}` : `${state.surah}. ${en} · ${place}`;
  $('navSurahs').textContent = t().surahs;
  $('navReciters').textContent = t().reciters;
  $('navMushaf').textContent = t().mushaf;
  $('navOptions').textContent = t().options;
  for (const id of ['prev', 'next', 'back']) $(id).setAttribute('aria-label', t()[id]);
  $('bar').setAttribute('aria-label', t().seek);
  renderPlay();
  renderTime();
  if ('mediaSession' in navigator && window.MediaMetadata) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: state.lang === 'ar' ? ar : en, artist: nameOf(reciter()), album: 'Quran',
    });
  }
}

let dragging = false;
const bar = $('bar');
const ratioAt = e => { const r = bar.getBoundingClientRect(); return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); };
bar.addEventListener('pointerdown', e => {
  if (!state.dur) return;
  dragging = true;
  bar.setPointerCapture(e.pointerId);
  state.pos = ratioAt(e) * state.dur; renderTime();
});
bar.addEventListener('pointermove', e => { if (dragging) { state.pos = ratioAt(e) * state.dur; renderTime(); } });
bar.addEventListener('pointerup', () => { if (dragging) { dragging = false; seek(state.pos); } });
bar.addEventListener('pointercancel', () => { dragging = false; });

let hudTimer;
function changeVolume(d) {
  state.volume = Math.min(1, Math.max(0, Math.round((state.volume + d) * 20) / 20));
  audio.volume = state.volume;
  message(`${t().volume} ${Math.round(state.volume * 100)}%`, state.volume);
}
function message(text, level) {
  $('hudText').textContent = text;
  $('hudFill').parentNode.hidden = level === undefined;
  $('hudFill').style.transform = `scaleX(${level})`;
  $('hud').classList.add('show');
  clearTimeout(hudTimer);
  hudTimer = setTimeout(() => { $('hud').classList.remove('show'); save(); }, level === undefined ? 2500 : 1200);
}

/* ---------- list views ---------- */
let view = null;   // { title, items, focus, grid, jump, back }
let rowEls = [];

function screen(name) {
  for (const id of ['player', 'list', 'mushaf']) $(id).hidden = id !== name;
  mushafOpen = name === 'mushaf';
}

function show(v) {
  view = v;
  $('hud').classList.remove('show');
  screen('list');
  $('listTitle').textContent = v.title;
  $('jump').hidden = !v.jump;
  $('jump').textContent = v.jumpLabel || t().jump;
  const box = $('rows');
  box.className = v.grid ? 'grid' : '';
  box.innerHTML = v.items.map((it, i) => {
    if (v.grid) return `<button class="row" data-i="${i}">${esc(it.label)}</button>`;
    return `<div class="row${it.current ? ' current' : ''}" role="button" tabindex="-1" data-i="${i}">` +
      (it.num ? `<span class="num">${it.num}</span>` : '') +
      `<span class="main"><b>${esc(it.label)}</b>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span>` +
      (it.end ? `<span class="end">${esc(it.end)}</span>` : '') +
      (it.fav !== undefined ? `<button class="fav${it.fav ? ' on' : ''}" aria-label="${t().fav}" aria-pressed="${it.fav}">${STAR}</button>` : '') +
      '</div>';
  }).join('');
  rowEls = [...box.children];
  setFocus(Math.max(0, v.focus || 0), 'center');
}
function setFocus(i, block = 'nearest') {
  if (!rowEls.length) return;
  rowEls[view.focus]?.classList.remove('focus');
  view.focus = Math.min(rowEls.length - 1, Math.max(0, i));
  const el = rowEls[view.focus];
  el.classList.add('focus');
  el.scrollIntoView({ block });
}
function showPlayer() {
  view = null;
  rowEls = [];
  $('rows').innerHTML = '';
  screen('player');
  renderPlayer();
}
const goBack = () => (view?.back ? view.back() : showPlayer());

function showSurahs(focusOn = state.surah) {
  const list = surahsOf(style());
  show({
    title: t().surahs,
    focus: list.indexOf(focusOn),
    items: list.map(n => {
      const [en, ar, meccan] = SURAHS[n - 1];
      const isAr = state.lang === 'ar';
      return {
        num: n, label: isAr ? ar : en, sub: meccan ? t().meccan : t().medinan,
        end: isAr ? '' : ar, current: n === state.surah,
        pick: () => {
          if (n !== state.surah || !loaded) n === state.surah && state.pos ? start(state.pos) : playSurah(n);
          else if (!wantPlay) toggle();
          showPlayer();
        },
      };
    }),
    jump: list.length > 20 && (() => {
      const marks = list.filter((n, i) => i === 0 || n % 5 === 0);
      show({
        title: t().jump, grid: true, back: () => showSurahs(),
        items: marks.map(n => ({ label: n, pick: () => showSurahs(n) })),
      });
    }),
  });
}

function sortedReciters() {
  const fav = new Set(state.favs);
  return reciters
    .filter(r => !state.fullOnly || isFull(r) || r.id === state.reciter)
    .sort((a, b) => fav.has(b.id) - fav.has(a.id) || nameOf(a).localeCompare(nameOf(b), state.lang));
}
const initial = r => nameOf(r).trim()[0].toUpperCase().replace(/[أإآ]/, 'ا');

function showReciters(focusOn = state.reciter) {
  const list = sortedReciters();
  show({
    title: `${t().reciters} (${list.length})`,
    focus: list.findIndex(r => r.id === focusOn),
    items: list.map(r => ({
      id: r.id, label: nameOf(r), current: r.id === state.reciter, fav: state.favs.includes(r.id),
      sub: r.styles.length > 1 ? `${styleName(r.styles[0])} +${r.styles.length - 1}` : styleName(r.styles[0]),
      pick: () => (r.styles.length > 1 ? showStyles(r) : chooseReciter(r, r.styles[0])),
    })),
    jump: () => {
      const rest = list.filter(r => !state.favs.includes(r.id));
      const letters = [...new Set(rest.map(initial))];
      show({
        title: t().jump, grid: true, back: () => showReciters(),
        items: letters.map(l => ({ label: l, pick: () => showReciters(rest.find(r => initial(r) === l).id) })),
      });
    },
  });
}
function showStyles(r) {
  const mine = r.id === state.reciter;
  show({
    title: nameOf(r), focus: mine ? r.styles.indexOf(style()) : 0, back: () => showReciters(r.id),
    items: r.styles.map(s => ({
      label: styleName(s), sub: t().count(surahsOf(s).length), current: mine && s === style(),
      pick: () => chooseReciter(r, s),
    })),
  });
}
function chooseReciter(r, s) {
  if (r.id !== state.reciter || s.id !== state.style) {
    state.reciter = r.id;
    state.style = s.id;
    fixSelection();
    go(state.surah); // same surah, new voice; keeps playing if it was playing
  }
  showPlayer();
}
function toggleFav(i) {
  const id = view.items[i].id;
  const on = !state.favs.includes(id);
  state.favs = on ? [...state.favs, id] : state.favs.filter(x => x !== id);
  const el = rowEls[i].querySelector('.fav');
  el.classList.toggle('on', on);
  el.setAttribute('aria-pressed', on);
  save();
}

function showOptions(focus = 0) {
  const cycle = (arr, v) => arr[(arr.indexOf(v) + 1) % arr.length];
  const redo = i => { save(); showOptions(i); };
  const left = sleepAt ? Math.max(1, Math.ceil((sleepAt - Date.now()) / 60000)) : 0;
  show({
    title: t().options, focus,
    items: [
      { label: t().after, sub: t().afterV[state.after], pick: () => { state.after = cycle(Object.keys(t().afterV), state.after); redo(0); } },
      { label: t().sleep, sub: sleep === 'end' ? t().end : left ? t().min(left) : t().off,
        pick: () => { sleep = cycle(SLEEP, sleep); sleepAt = sleep > 0 ? Date.now() + sleep * 60000 : 0; redo(1); } },
      { label: t().speed, sub: state.speed + '×', pick: () => {
        state.speed = cycle(SPEEDS, state.speed);
        audio.playbackRate = audio.defaultPlaybackRate = state.speed; redo(2); } },
      { label: t().full, sub: t().fullV[+state.fullOnly], pick: () => { state.fullOnly = !state.fullOnly; redo(3); } },
      { label: t().lang, sub: t().langV, pick: () => { state.lang = state.lang === 'en' ? 'ar' : 'en'; renderPlayer(); redo(4); } },
    ],
  });
}

/* ---------- mushaf ---------- */
let mushafOpen = false;
let mushaf = null;          // { juz, pages, pageOf: 'surah:verse' -> page }
let following = true;       // turn pages with the audio
let holdUntil = 0;          // the reader scrolled by hand: leave the page alone until then
let activeKey = '';
const SIZES = [19, 23, 28];
const pageEl = $('page');

async function loadMushaf() {
  if (mushaf) return;
  // The text only displays correctly in its own font, so without it show an error, not wrong letters.
  const [data, faces] = await Promise.all([
    fetch('data/mushaf.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }),
    document.fonts.load('23px Hafs', 'بسم'),
  ]);
  if (!faces.length) throw new Error('font');
  const pageOf = {};
  data.pages.forEach((verses, i) => verses.forEach(([s, a]) => { pageOf[s + ':' + a] = i + 1; }));
  const taanuq = {}; // verse -> { word position: first of its pair? }
  data.taanuq.forEach(([key, word], i) => { (taanuq[key] ||= {})[word] = i % 2 === 0; });
  mushaf = { ...data, pageOf, taanuq };
}

// Verse start times, from mp3quran.net. null when this recitation has none.
const timings = new Map();
const isHafs = s => /Hafs|حفص/.test(s.en);
function timing() {
  const key = style().id + ':' + state.surah;
  if (!timings.has(key)) timings.set(key, isHafs(style()) ? fetchTiming(style().id, state.surah, key) : Promise.resolve(null));
  return timings.get(key);
}
async function fetchTiming(read, surah, key) {
  try {
    const rows = await (await fetch(`https://mp3quran.net/api/v3/ayat_timing?surah=${surah}&read=${read}`)).json();
    // Verse numbers must line up with the text, or the highlight would be on the wrong verse.
    const list = Array.isArray(rows) ? rows.filter(r => r.ayah > 0) : [];
    const ok = list.length && list.every((r, i) => r.ayah === i + 1)
      && mushaf.pageOf[surah + ':' + list.length] && !mushaf.pageOf[surah + ':' + (list.length + 1)];
    return ok ? list.map(r => [r.start_time / 1000, r.end_time / 1000]) : null;
  } catch {
    timings.delete(key); // network trouble: try again next time
    return null;
  }
}
function verseAt(times, sec) {
  let i = times.length;
  while (i > 0 && times[i - 1][0] > sec + 0.05) i--;
  return i; // 0: opening basmala, before verse 1
}

let followBusy = false;
async function follow() {
  if (!mushafOpen || !mushaf || followBusy) return;
  followBusy = true;
  const surah = state.surah, times = await timing();
  followBusy = false;
  if (!mushafOpen || surah !== state.surah) return;
  const verse = times ? verseAt(times, state.pos) : 0;
  const key = surah + ':' + (verse || 1), page = mushaf.pageOf[key];
  if (following && wantPlay && page !== state.mPage && (times || state.pos < 2)) renderPage(page);
  if (!times || (!wantPlay && !state.pos)) return;
  if (key !== activeKey || !pageEl.querySelector('.v.on')) {
    activeKey = key;
    pageEl.querySelector('.v.on')?.classList.remove('on');
    pageEl.querySelector(`[data-k="${key}"]`)?.classList.add('on');
  }
  if (page === state.mPage) following = true;
  const el = pageEl.querySelector('.v.on');
  if (!el || !wantPlay || Date.now() < holdUntil) return;
  // Verses taller than the screen scroll along as they are recited.
  const box = pageEl.getBoundingClientRect(), r = el.getBoundingClientRect();
  const [from, to] = times[(verse || 1) - 1];
  const part = r.height > box.height - 20 ? Math.min(1, Math.max(0, (state.pos - from) / (to - from))) : 0;
  let top = pageEl.scrollTop + r.top - box.top + part * r.height - (part ? box.height * 0.35 : 8);
  if (!part && r.top >= box.top && r.bottom <= box.bottom) return;
  top = Math.min(pageEl.scrollHeight - pageEl.clientHeight, Math.max(0, top));
  if (Math.abs(top - pageEl.scrollTop) > 24) pageEl.scrollTo({ top, behavior: 'smooth' });
}

function renderPage(n, at = 'top') {
  state.mPage = Math.min(604, Math.max(1, n));
  const verses = mushaf.pages[state.mPage - 1];
  pageEl.innerHTML = verses.map(([s, a, text]) => {
    const words = text.replace(/\s*[\u0660-\u0669]+$/, ''), number = text.match(/[\u0660-\u0669]+$/)[0];
    const head = a > 1 ? '' : `<div class="sura" data-s="${s}">سورة ${SURAHS[s - 1][1]}</div>` +
      (s === 1 || s === 9 ? '' : `<div class="basmala">${mushaf.pages[0][0][2].replace(/\s*[\u0660-\u0669]+$/, '')}</div>`);
    const stops = mushaf.taanuq[s + ':' + a];
    const shown = !stops ? words : words.split(/\s+/).map((w, i) => (i in stops
      // Some words already carry the dots in the Madinah text.
      ? `<span class="tq${w.includes('\u06DB') ? '' : ' dots'}${stops[i] ? ' first' : ''}">${w}</span>` : w)).join(' ');
    return `${head}<span class="v" data-k="${s}:${a}">${shown}\u00a0<i>${number}</i></span> `;
  }).join('');
  pageEl.style.fontSize = SIZES[state.mSize] + 'px';
  $('mushaf').classList.toggle('night', state.mNight);
  $('mPlace').textContent = t().place(mushaf.juz[state.mPage - 1], state.mPage);
  labelTaanuq();
  activeKey = '';
  if (at === 'bottom') pageEl.scrollTop = pageEl.scrollHeight;
  else if (at === 'top') pageEl.scrollTop = 0;
  else pageEl.scrollTop = pageEl.querySelector(`[data-s="${at}"], [data-k="${at}"]`)?.offsetTop - 6 || 0; // surah or verse
  titleSurah();
}
// The surah at the top of the screen, which can change partway down a page.
let surahInView = 1;
function titleSurah() {
  surahInView = mushaf.pages[state.mPage - 1][0][0];
  for (const h of pageEl.querySelectorAll('.sura')) if (h.offsetTop <= pageEl.scrollTop + 60) surahInView = +h.dataset.s;
  $('mSurah').textContent = 'سورة ' + SURAHS[surahInView - 1][1];
}

// The word "mu'anaqah" in the margin beside each pair, as printed mushafs have it.
function labelTaanuq() {
  pageEl.querySelectorAll('.tql').forEach(e => e.remove());
  for (const w of pageEl.querySelectorAll('.tq.first')) {
    const label = document.createElement('span');
    label.className = 'tql';
    label.textContent = 'معانقة';
    label.style.top = w.offsetTop + w.offsetHeight / 2 + 'px';
    pageEl.append(label);
  }
}

async function showMushaf(page, at) {
  view = null;
  screen('mushaf');
  $('mushaf').classList.toggle('night', state.mNight);
  const names = { mClose: 'back', mNext: 'nextPage', mPrev: 'prevPage', mSize: 'size', mNight: 'night', mIndex: 'surahs' };
  for (const id in names) $(id).setAttribute('aria-label', t()[names[id]]);
  if (!mushaf) {
    $('mSurah').textContent = $('mPlace').textContent = '';
    pageEl.innerHTML = `<p>${t().loading}</p>`;
    try { await loadMushaf(); } catch {
      pageEl.innerHTML = `<p dir="auto">${t().noText}</p>`;
      return;
    }
    if (!mushafOpen) return;
  }
  holdUntil = 0;
  if (page) {
    following = false;
    renderPage(page, at);
  } else if (!state.mPage || state.mFor !== state.surah) {
    // Opened from the player after choosing another surah: go to that surah.
    following = true;
    renderPage(mushaf.pageOf[state.surah + ':1'], state.surah);
  } else {
    following = wantPlay;
    renderPage(state.mPage);
  }
  state.mFor = state.surah;
  save();
  follow();
}
function turn(d, at) {
  if (!mushaf || state.mPage + d < 1 || state.mPage + d > 604) return;
  following = false;
  holdUntil = 0;
  renderPage(state.mPage + d, at);
  save();
  follow();
}
function scrollPage(d) {
  const max = pageEl.scrollHeight - pageEl.clientHeight;
  if (d > 0 && pageEl.scrollTop >= max - 2) return turn(1);
  if (d < 0 && pageEl.scrollTop <= 1) return turn(-1, 'bottom');
  holdUntil = Date.now() + 8000;
  pageEl.scrollTop += d * 64;
}

async function playVerse(s, a) {
  if (!surahsOf(style()).includes(s)) return message(t().noSurah);
  const before = state.surah;
  state.surah = s;
  const times = await timing();
  if (!times && a > 1) {
    state.surah = before;
    return message(isHafs(style()) ? t().noTiming : t().notHafs);
  }
  const at = times && a > 1 ? times[a - 1][0] : 0;
  following = true;
  holdUntil = 0;
  state.mFor = s;
  if (before === s && loaded && !audio.error && audio.readyState) {
    seek(at);
    if (!wantPlay) toggle();
  } else {
    state.dur = 0;
    retries = 0;
    start(at);
  }
  save();
  follow();
}
// Play button: resume if the paused verse is on this page, otherwise recite this page.
async function mushafPlay() {
  if (wantPlay || !mushaf) return toggle();
  const times = await timing();
  const verse = times ? verseAt(times, state.pos) || 1 : 1;
  if (state.pos > 0 && (!times || mushaf.pageOf[state.surah + ':' + verse] === state.mPage)) {
    following = true;
    return toggle();
  }
  const [s, a] = mushaf.pages[state.mPage - 1][0];
  playVerse(s, a);
}

function showIndex() {
  if (!mushaf) return;
  const now = surahInView, isAr = state.lang === 'ar';
  const back = () => showMushaf(state.mPage);
  show({
    title: t().mushaf, focus: now - 1, back, jumpLabel: t().juz,
    items: SURAHS.map(([en, ar], i) => {
      const page = mushaf.pageOf[i + 1 + ':1'];
      return {
        num: i + 1, label: isAr ? ar : en, sub: `${t().page} ${page}`, end: isAr ? '' : ar,
        current: i + 1 === now, pick: () => showMushaf(page, i + 1),
      };
    }),
    jump: () => show({
      title: t().juz, grid: true, back: showIndex, focus: mushaf.juz[state.mPage - 1] - 1,
      items: Array.from({ length: 30 }, (_, i) => ({ label: i + 1, pick: () => showMushaf(mushaf.pageOf[mushaf.juzStart[i]], mushaf.juzStart[i]) })),
    }),
  });
}

$('navMushaf').onclick = () => showMushaf();
$('mClose').onclick = () => showPlayer();
$('mIndex').onclick = showIndex;
$('mNext').onclick = () => turn(1);
$('mPrev').onclick = () => turn(-1);
$('mPlay').onclick = mushafPlay;
$('mNight').onclick = () => { state.mNight = !state.mNight; $('mushaf').classList.toggle('night', state.mNight); save(); };
$('mSize').onclick = () => {
  if (!mushaf) return;
  // Keep the same place in the text when it reflows.
  const at = pageEl.scrollTop / pageEl.scrollHeight;
  state.mSize = (state.mSize + 1) % SIZES.length;
  pageEl.style.fontSize = SIZES[state.mSize] + 'px';
  labelTaanuq();
  pageEl.scrollTop = at * pageEl.scrollHeight;
  save();
};
pageEl.addEventListener('scroll', () => { if (mushafOpen && mushaf) titleSurah(); }, { passive: true });
let touchAt = null, swiped = false;
pageEl.addEventListener('touchstart', e => {
  touchAt = [e.touches[0].clientX, e.touches[0].clientY];
  swiped = false;
}, { passive: true });
pageEl.addEventListener('touchmove', () => { holdUntil = Date.now() + 8000; }, { passive: true });
pageEl.addEventListener('touchend', e => {
  if (!touchAt) return;
  const dx = e.changedTouches[0].clientX - touchAt[0], dy = e.changedTouches[0].clientY - touchAt[1];
  touchAt = null;
  // Right to left book: swiping right brings the next page.
  if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) { swiped = true; turn(dx > 0 ? 1 : -1); }
}, { passive: true });
pageEl.addEventListener('wheel', () => { holdUntil = Date.now() + 8000; }, { passive: true });
pageEl.addEventListener('click', e => {
  const v = e.target.closest('.v');
  if (v && !swiped) playVerse(...v.dataset.k.split(':').map(Number));
});

/* ---------- touch ---------- */
$('rows').addEventListener('click', e => {
  const row = e.target.closest('.row');
  if (!row) return;
  const i = +row.dataset.i;
  if (e.target.closest('.fav')) return toggleFav(i);
  view.items[i].pick();
});
$('back').onclick = goBack;
$('jump').onclick = () => view.jump();
$('play').onclick = toggle;
$('next').onclick = next;
$('prev').onclick = prev;
$('openSurah').onclick = $('navSurahs').onclick = () => showSurahs();
$('openReciter').onclick = $('navReciters').onclick = () => showReciters();
$('navOptions').onclick = () => showOptions();

/* ---------- r1 hardware ---------- */
const wheel = d => (view ? setFocus(view.focus + d) : mushafOpen ? mushaf && scrollPage(d) : changeVolume(-d * 0.05));
let clickTimer = 0;
function sideClick() {
  if (view) return view.items[view.focus]?.pick();
  // The r1 reports a double click as two sideClicks about 50ms apart.
  if (clickTimer) { clearTimeout(clickTimer); clickTimer = 0; return mushafOpen ? turn(1) : next(); }
  clickTimer = setTimeout(() => { clickTimer = 0; mushafOpen ? mushafPlay() : toggle(); }, 180);
}
window.addEventListener('scrollUp', () => wheel(-1));
window.addEventListener('scrollDown', () => wheel(1));
window.addEventListener('sideClick', sideClick);
const hold = () => (view ? goBack() : mushafOpen ? showPlayer() : showSurahs());
window.addEventListener('longPressStart', hold);

// Desktop testing: arrows = wheel, Enter = side button, Escape = long press.
window.addEventListener('keydown', e => {
  if (e.target === bar && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    return seek(Math.min(state.dur, Math.max(0, state.pos + (e.key === 'ArrowRight' ? 10 : -10))));
  }
  const onButton = e.target.tagName === 'BUTTON';
  if (e.key === 'ArrowUp') wheel(-1);
  else if (e.key === 'ArrowDown') wheel(1);
  else if (e.key === 'Enter' && !onButton) sideClick();
  else if (e.key === 'Escape') hold();
  else if (mushafOpen && e.key === 'ArrowLeft') turn(1);
  else if (mushafOpen && e.key === 'ArrowRight') turn(-1);
  else return;
  e.preventDefault();
});

if ('mediaSession' in navigator) {
  const on = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch {} };
  on('play', () => { if (!wantPlay) toggle(); });
  on('pause', () => { if (wantPlay) toggle(); });
  on('nexttrack', next);
  on('previoustrack', prev);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
window.addEventListener('pagehide', save);

/* ---------- boot ---------- */
(async () => {
  renderPlayer();
  await restore();
  fixSelection();
  audio.volume = state.volume;
  renderPlayer();
  refreshReciters();
})();
})();
