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
  },
  ar: {
    surahs: 'السور', reciters: 'القراء', options: 'الخيارات', jump: 'انتقال', surah: 'سورة',
    meccan: 'مكية', medinan: 'مدنية', loading: 'جارٍ التحميل…', retrying: 'إعادة الاتصال…',
    failed: 'تعذر التشغيل، تحقق من الشبكة', volume: 'الصوت', style: 'الرواية', count: n => n + ' سورة',
    after: 'بعد كل سورة', afterV: { next: 'السورة التالية', repeat: 'تكرار السورة', shuffle: 'عشوائي', stop: 'توقف' },
    sleep: 'مؤقت النوم', off: 'إيقاف', min: n => n + ' دقيقة', end: 'نهاية السورة',
    speed: 'السرعة', lang: 'اللغة', langV: 'العربية', full: 'القراء المعروضون', fullV: ['الكل', 'المصحف الكامل فقط'],
    prev: 'السورة السابقة', next: 'السورة التالية', play: 'تشغيل', pause: 'إيقاف مؤقت', back: 'رجوع', fav: 'المفضلة', seek: 'الموضع',
  },
};
const PLAY = 'M8 5v14l11-7z', PAUSE = 'M6.500 5h4v14h-4zM13.500 5h4v14h-4z';
const STAR = '<svg viewBox="0 0 24 24"><path d="m12 2.500 2.900 6.300 6.900.8-5.100 4.700 1.400 6.800-6.100-3.400-6.100 3.400 1.400-6.800-5.100-4.700 6.900-.8z"/></svg>';
const SLEEP = [0, 15, 30, 60, 90, 'end'];
const SPEEDS = [1, 1.25, 1.5, 0.75];

const state = {
  reciter: 123, style: 0, surah: 1, pos: 0, dur: 0,
  volume: 1, speed: 1, after: 'next', lang: 'en', fullOnly: false, favs: [], saved: 0,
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
function setStatus(s) { $('status').textContent = s; }

function start(at = 0) {
  clearTimeout(retryTimer);
  wantPlay = true;
  loaded = true;
  resumeAt = at;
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
  $('play').setAttribute('aria-label', wantPlay ? t().pause : t().play);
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
  $('hudText').textContent = `${t().volume} ${Math.round(state.volume * 100)}%`;
  $('hudFill').style.transform = `scaleX(${state.volume})`;
  $('hud').classList.add('show');
  clearTimeout(hudTimer);
  hudTimer = setTimeout(() => { $('hud').classList.remove('show'); save(); }, 1200);
}

/* ---------- list views ---------- */
let view = null;   // { title, items, focus, grid, jump, back }
let rowEls = [];

function show(v) {
  view = v;
  $('hud').classList.remove('show');
  $('player').hidden = true;
  $('list').hidden = false;
  $('listTitle').textContent = v.title;
  $('jump').hidden = !v.jump;
  $('jump').textContent = t().jump;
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
  $('list').hidden = true;
  $('player').hidden = false;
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
const wheel = d => (view ? setFocus(view.focus + d) : changeVolume(-d * 0.05));
let clickTimer = 0;
function sideClick() {
  if (view) return view.items[view.focus]?.pick();
  // The r1 reports a double click as two sideClicks about 50ms apart.
  if (clickTimer) { clearTimeout(clickTimer); clickTimer = 0; return next(); }
  clickTimer = setTimeout(() => { clickTimer = 0; toggle(); }, 180);
}
window.addEventListener('scrollUp', () => wheel(-1));
window.addEventListener('scrollDown', () => wheel(1));
window.addEventListener('sideClick', sideClick);
window.addEventListener('longPressStart', () => (view ? goBack() : showSurahs()));

// Desktop testing: arrows = wheel, Enter = side button, Escape = long press.
window.addEventListener('keydown', e => {
  if (e.target === bar && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    return seek(Math.min(state.dur, Math.max(0, state.pos + (e.key === 'ArrowRight' ? 10 : -10))));
  }
  const onButton = e.target.tagName === 'BUTTON';
  if (e.key === 'ArrowUp') wheel(-1);
  else if (e.key === 'ArrowDown') wheel(1);
  else if (e.key === 'Enter' && !onButton) sideClick();
  else if (e.key === 'Escape') view ? goBack() : showSurahs();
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
