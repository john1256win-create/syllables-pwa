'use strict';
python3 << 'PY'
import pathlib
p = pathlib.Path('app.js')
s = p.read_text()

recovery = """
// Самовосстановление: если что-то пошло не так, сбрасываем SW и перезагружаем
window.addEventListener('error', (e) => {
  try {
    if (navigator.serviceWorker) {
      navigator.serviceWorker.getRegistrations().then(regs => {
        regs.forEach(r => r.unregister());
      });
    }
    caches.keys().then(keys => keys.forEach(k => caches.delete(k)));
    console.error('Критическая ошибка, сброс кеша:', e.message);
    setTimeout(() => location.reload(true), 1500);
  } catch (err) {}
}, { once: true });
"""

if '// Самовосстановление' not in s:
    s = s.replace("'use strict';", "'use strict';\n" + recovery)
    p.write_text(s)
    print('OK: блок восстановления добавлен')
else:
    print('Уже есть')
PY
/* ================= УТИЛИТЫ ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}
function fmtNum(x) { return String(Math.round(x * 10) / 10).replace('.', ','); }
function shuffleArr(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function cleanCard(s) { return String(s).trim().slice(0, 500); }
function slug(s) {
  return String(s).toLowerCase().replace(/\.[^.]+$/, '')
    .replace(/[^a-zа-яё0-9]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'file';
}

let toastTimer = 0;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

/* ================= НАСТРОЙКИ (Ф-8) ================= */
const SETTINGS_KEY = 'syllables-settings-v1';
const defaultSettings = {
  rate: 1, limit: 0, order: 'seq', mode: 'auto',
  loop: false, dupLower: false, theme: 'light', selectedSetId: 'syllables'
};
let settings = { ...defaultSettings };
# Найдём и заменим блок миграции
python3 << 'PY'
import re, pathlib
p = pathlib.Path('app.js')
src = p.read_text()

old = "try { Object.assign(settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch (e) {}"
new = """try {
  const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
  Object.assign(settings, saved);
  // Миграция: гарантируем, что числа — это числа
  settings.rate = Number(settings.rate);
  if (!isFinite(settings.rate) || settings.rate <= 0) settings.rate = 1;
  settings.rate = Math.min(10, Math.max(0.1, Math.round(settings.rate * 10) / 10));
  settings.limit = Number(settings.limit);
  if (!isFinite(settings.limit) || settings.limit < 0) settings.limit = 0;
  settings.limit = Math.min(100000, Math.floor(settings.limit));
  if (typeof settings.loop !== 'boolean') settings.loop = false;
  if (typeof settings.dupLower !== 'boolean') settings.dupLower = false;
} catch (e) {
  localStorage.removeItem(SETTINGS_KEY);
}"""

if old in src:
    p.write_text(src.replace(old, new))
    print('OK: миграция обновлена')
else:
    print('Не найден блок для замены — откройте app.js вручную')
PY
function saveSettings() { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); }

/* ================= НАБОРЫ ================= */
let userSets = [];
async function refreshUserSets() {
  userSets = await UserDB.getAll();
  userSets.sort((a, b) => String(a.title).localeCompare(String(b.title), 'ru'));
}
function findSet(id) {
  return BUILTIN_SETS.find(s => s.id === id) || userSets.find(s => s.id === id) || null;
}
function selectedSet() {
  return findSet(settings.selectedSetId) || BUILTIN_SETS.find(s => s.id === 'syllables') || BUILTIN_SETS[0];
}

function showScreen(id) {
  $$('.screen').forEach(s => s.classList.toggle('active', s.id === id));
  window.scrollTo(0, 0);
}

/* ================= ГЛАВНЫЙ ЭКРАН ================= */
function renderHome() {
  const set = selectedSet();
  $('#selectedSetTitle').textContent = set.title;
  $('#selectedSetCount').textContent =
    `${set.cards.length} ${plural(set.cards.length, 'карточка', 'карточки', 'карточек')} ›`;
  $('#rate').value = settings.rate;
  $('#limit').value = settings.limit;
  $('#loop').checked = settings.loop;
  $('#dupLower').checked = settings.dupLower;
  setSeg('segOrder', settings.order);
  setSeg('segMode', settings.mode);
  document.documentElement.dataset.theme = settings.theme;
  $('#themeToggle').textContent = settings.theme === 'dark' ? '☀️' : '🌙';
  updateRateHint();
}
function updateRateHint() {
  const r = Number(settings.rate) || 1;
  $('#rateHint').textContent = r >= 1
    ? `≈ ${fmtNum(r)} ${plural(Math.max(1, Math.round(r)), 'карточка', 'карточки', 'карточек')} в секунду`
    : `≈ 1 карточка в ${fmtNum(1 / r)} сек`;
}
function setSeg(id, value) {
  $$('#' + id + ' button').forEach(b => b.classList.toggle('on', b.dataset.value === value));
}
function initSeg(id, key) {
  $('#' + id).addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    settings[key] = btn.dataset.value;
    saveSettings();
    setSeg(id, settings[key]);
  });
}

/* ================= ЭКРАН НАБОРОВ (Ф-9..Ф-11) ================= */
function renderSets() {
  const bl = $('#builtinList'); bl.innerHTML = '';
  BUILTIN_SETS.forEach(s => bl.appendChild(setRow(s)));
  const ul = $('#userList'); ul.innerHTML = '';
  userSets.forEach(s => ul.appendChild(setRow(s)));
  $('#userEmpty').style.display = userSets.length ? 'none' : 'block';
}
function setRow(set) {
  const isBuiltin = !!BUILTIN_MAP[set.id];
  const row = document.createElement('div');
  row.className = 'set-row' + (set.id === settings.selectedSetId ? ' selected' : '');

  const main = document.createElement('div'); main.className = 'grow';
  const t = document.createElement('div'); t.className = 'set-row-title'; t.textContent = set.title;
  const sub = document.createElement('div'); sub.className = 'muted small';
  const src = isBuiltin ? 'встроенный' : (set.source === 'file' ? 'из файла' : 'свой');
  sub.textContent = `${set.cards.length} ${plural(set.cards.length, 'карточка', 'карточки', 'карточек')} · ${src}`;
  main.append(t, sub);
  row.appendChild(main);

  if (!isBuiltin) {
    const edit = document.createElement('button');
    edit.className = 'icon-btn'; edit.textContent = '✏️'; edit.title = 'Редактировать';
    edit.addEventListener('click', e => { e.stopPropagation(); openEditor(set.id); });
    const del = document.createElement('button');
    del.className = 'icon-btn'; del.textContent = '🗑'; del.title = 'Удалить';
    del.addEventListener('click', async e => {
      e.stopPropagation();
      if (!confirm(`Удалить набор «${set.title}»?`)) return;
      await UserDB.remove(set.id);
      if (settings.selectedSetId === set.id) { settings.selectedSetId = 'syllables'; saveSettings(); }
      await refreshUserSets(); renderSets();
      toast('Набор удалён');
    });
    row.append(edit, del);
  }

  row.addEventListener('click', () => {
    settings.selectedSetId = set.id; saveSettings();
    renderHome(); showScreen('screen-home');
    toast(`Выбран набор: ${set.title}`);
  });
  return row;
}

/* ================= РЕДАКТОР (Ф-28) ================= */
let editingId = null;
function openEditor(id) {
  editingId = id;
  const set = id ? findSet(id) : null;
  $('#editorHeading').textContent = set ? 'Редактировать набор' : 'Новый набор';
  $('#editorTitle').value = set ? set.title : '';
  $('#editorCards').value = set ? set.cards.join('\n') : '';
  $('#editorDelete').disabled = !set;
  showScreen('screen-editor');
}
async function saveEditor() {
  const title = $('#editorTitle').value.trim().slice(0, 80);
  const cards = $('#editorCards').value.split(/\r?\n/).map(cleanCard).filter(Boolean);
  if (!title) return toast('Введите название набора');
  if (!cards.length) return toast('Добавьте хотя бы одну карточку');
  if (cards.length > 10000) return toast('Лимит — 10 000 карточек');
  const prev = editingId ? findSet(editingId) : null;
  const id = editingId && !BUILTIN_MAP[editingId] ? editingId : 'u-' + Date.now().toString(36);
  await UserDB.put({
    id, title,
    source: prev ? (prev.source || 'user') : 'user',
    cards, createdAt: prev ? prev.createdAt : Date.now()
  });
  await refreshUserSets();
  toast('Набор сохранён');
  renderSets(); showScreen('screen-sets');
}
async function deleteEditor() {
  if (!editingId) return;
  if (!confirm('Удалить набор?')) return;
  await UserDB.remove(editingId);
  if (settings.selectedSetId === editingId) { settings.selectedSetId = 'syllables'; saveSettings(); }
  editingId = null;
  await refreshUserSets(); renderSets(); showScreen('screen-sets');
  toast('Набор удалён');
}
function exportEditor() {
  const set = editingId ? findSet(editingId) : null;
  const data = set
    ? { title: set.title, cards: set.cards }
    : { title: $('#editorTitle').value.trim() || 'набор', cards: $('#editorCards').value.split(/\r?\n/).map(cleanCard).filter(Boolean) };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = slug(data.title) + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/* ================= ИМПОРТ ФАЙЛОВ (Ф-26, Ф-27) ================= */
async function importFile(file) {
  try {
    const text = await file.text();
    const lower = file.name.toLowerCase();

    if (lower.endsWith('.json')) {
      let data;
      try { data = JSON.parse(text); } catch (e) { return toast('JSON некорректный'); }

      const setsArr = Array.isArray(data)
        ? (data.every(d => d && Array.isArray(d.cards)) ? data : null)
        : (data && Array.isArray(data.sets) ? data.sets : null);

      if (setsArr) {
        let n = 0;
        for (const sObj of setsArr) {
          const cards = (sObj.cards || []).map(cleanCard).filter(Boolean).slice(0, 10000);
          if (!cards.length) continue;
          const title = String(sObj.title || 'Набор').trim().slice(0, 80) || 'Набор';
          await UserDB.put({
            id: 'u-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7),
            title, source: 'file', cards, createdAt: Date.now()
          });
          n++;
        }
        await refreshUserSets(); renderSets();
        return toast(n ? `Импортировано наборов: ${n}` : 'Карточки не найдены');
      }

      if (data && Array.isArray(data.cards)) {
        const cards = data.cards.map(cleanCard).filter(Boolean).slice(0, 10000);
        if (!cards.length) return toast('В файле нет карточек');
        const title = String(data.title || file.name.replace(/\.[^.]+$/, '')).trim().slice(0, 80);
        return putFileSet(title, cards);
      }

      if (Array.isArray(data)) {
        const cards = data
          .map(x => cleanCard(typeof x === 'string' ? x : JSON.stringify(x)))
          .filter(Boolean).slice(0, 10000);
        if (!cards.length) return toast('В файле нет карточек');
        return putFileSet(file.name.replace(/\.[^.]+$/, ''), cards);
      }

      return toast('Неподдерживаемая структура JSON');
    }

    // TXT / CSV
    const cards = text.split(/\r?\n/).map(cleanCard).filter(Boolean).slice(0, 10000);
    if (!cards.length) return toast('Файл пуст или карточки не найдены');
    await putFileSet(file.name.replace(/\.[^.]+$/, ''), cards);
  } catch (err) {
    toast('Не удалось загрузить файл');
  }
}
async function putFileSet(title, cards) {
  const id = 'f-' + slug(title);           // одинаковое имя файла → замена, без дублей (Ф-11)
  await UserDB.put({ id, title: title || 'Файл', source: 'file', cards, createdAt: Date.now() });
  await refreshUserSets(); renderSets();
  toast(`Загружено «${title}»: ${cards.length} ${plural(cards.length, 'карточка', 'карточки', 'карточек')}`);
}

/* ================= ПРАВИЛА (Ф-29) ================= */
function renderRules() {
  const rules = BUILTIN_SETS.find(s => s.id === 'rules');
  const box = $('#rulesList');
  box.innerHTML = '';
  if (!rules) return;
  const lead = document.createElement('p');
  lead.textContent = 'Соблюдаем нормы орфоэпии:';
  lead.style.fontWeight = '700';
  box.appendChild(lead);
  rules.cards.forEach(t => {
    const p = document.createElement('p');
    p.textContent = t;
    p.style.lineHeight = '1.6';
    box.appendChild(p);
  });
}

/* ================= ПЛЕЕР (Ф-12..Ф-24) ================= */
let session = null;
let rafId = 0;
let cdTimer = 0;
let barTimer = 0;
let wakeLock = null;
let pressInfo = null;
let longPressTimer = 0;

async function startPlayer() {
  const set = selectedSet();
  if (!set || !set.cards.length) { toast('В наборе нет карточек'); return; }
  $('#player').classList.remove('hidden');
  document.body.classList.add('player-open');
  $('#finish').classList.add('hidden');
  $('#cardText').textContent = '';
  enterFullscreen();      // Ф-21: сработает на Android/десктопе, на iOS тихо игнорируется
  requestWakeLock();      // Ф-20
  beginCountdown();       // Ф-12
}

function beginCountdown() {
  clearInterval(cdTimer);
  $('#topbar').classList.add('hidden');
  $('#finish').classList.add('hidden');
  $('#countdown').classList.remove('hidden');
  let n = 3;
  $('#countNum').textContent = n;
  cdTimer = setInterval(() => {
    n--;
    if (n <= 0) {
      clearInterval(cdTimer);
      $('#countdown').classList.add('hidden');
      beginSession();
    } else {
      $('#countNum').textContent = n;
    }
  }, 1000);
}

function intervalMs() { return 1000 / (Number(settings.rate) || 1); }

function beginSession() {
  const set = selectedSet();
  const playlist = [...set.cards];
  if (settings.order === 'shuffle') shuffleArr(playlist);
  const limit = settings.limit > 0 ? Math.min(settings.limit, playlist.length) : playlist.length;
  session = { playlist, limit, pointer: 0, shown: 0, playing: true, nextTime: 0 };
  $('#barTitle').textContent = set.title;
  $('#barPause').textContent = '⏸';
  $('#topbar').classList.remove('hidden');
  renderNext();           // первая карточка сразу
  pokeBar();
  if (settings.mode === 'auto') startTicker();
}

/* Ф-15: таймер на rAF + performance.now, без дрейфа */
function startTicker() {
  cancelAnimationFrame(rafId);
  if (!session) return;
  session.nextTime = performance.now() + intervalMs();
  const step = (now) => {
    if (!session || !session.playing || settings.mode !== 'auto') return;
    if (now >= session.nextTime) {
      renderNext();
      if (!session || !session.playing) return;
      session.nextTime += intervalMs();
      if (session.nextTime < now) session.nextTime = now + intervalMs();
    }
    rafId = requestAnimationFrame(step);
  };
  rafId = requestAnimationFrame(step);
}

function renderNext() {
  if (!session) return;
  const s = session;
  if (!settings.loop && s.shown >= s.limit) { finishSession(); return; }
  const idx = s.pointer % s.playlist.length;
  displayCard(s.playlist[idx]);
  s.pointer++; s.shown++;
  updateBar();
}
function renderPrev() {
  if (!session || session.shown <= 1) return;
  const s = session;
  const len = s.playlist.length;
  s.pointer = ((s.pointer - 2) % len + len) % len;
  s.shown--;
  const idx = s.pointer % len;
  displayCard(s.playlist[idx]);
  s.pointer++; s.shown++;
  updateBar();
}

function displayCard(text) {
  let out = text;
  if (settings.dupLower && text.length <= 4 && text === text.toUpperCase() && /[А-ЯЁ]/.test(text)) {
    out = text + '  ' + text.toLowerCase();
  }
  const el = $('#cardText');
  el.textContent = out;
  fitCardText();
}

/* Д-2: авторазмер шрифта */
function fitCardText() {
  const el = $('#cardText'), area = $('#cardArea');
  if (!el.textContent) return;
  const maxW = area.clientWidth * 0.92;
  const maxH = area.clientHeight * 0.62;
  el.style.maxWidth = maxW + 'px';
  let lo = 12, hi = 600, best = 12;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    el.style.fontSize = mid + 'px';
    const r = el.getBoundingClientRect();
    if (r.width <= maxW && r.height <= maxH) { best = mid; lo = mid + 1; }
    else hi = mid - 1;
  }
  el.style.fontSize = best + 'px';
}

function updateBar() {
  if (!session) return;
  const s = session;
  if (settings.loop) {
    const len = s.playlist.length;
    const pos = ((s.pointer - 1) % len + len) % len + 1;
    $('#barCounter').textContent = `${pos} / ${len} ⟳`;
  } else {
    $('#barCounter').textContent = `${Math.min(s.shown, s.limit)} / ${s.limit}`;
  }
}

function togglePause() {
  if (!session) return;
  if (session.playing) {
    session.playing = false;
    cancelAnimationFrame(rafId);
    $('#barPause').textContent = '▶';
    const bar = $('#topbar');
    bar.classList.remove('faded');
    clearTimeout(barTimer);
  } else {
    session.playing = true;
    $('#barPause').textContent = '⏸';
    if (settings.mode === 'auto') startTicker();
    pokeBar();
  }
}
function pokeBar() {
  const bar = $('#topbar');
  bar.classList.remove('faded');
  clearTimeout(barTimer);
  if (session && session.playing) barTimer = setTimeout(() => bar.classList.add('faded'), 2000);
}

function finishSession() {
  cancelAnimationFrame(rafId);
  const shown = session ? session.shown : 0;
  session = null;
  $('#topbar').classList.add('hidden');
  $('#finishText').textContent = `Показано: ${shown} ${plural(shown, 'карточка', 'карточки', 'карточек')}`;
  $('#finish').classList.remove('hidden');
  releaseWakeLock();
}

function exitPlayer() {
  cancelAnimationFrame(rafId);
  clearInterval(cdTimer);
  clearTimeout(barTimer);
  clearTimeout(longPressTimer);
  pressInfo = null;
  session = null;
  $('#player').classList.add('hidden');
  $('#countdown').classList.add('hidden');
  $('#finish').classList.add('hidden');
  document.body.classList.remove('player-open');
  releaseWakeLock();
  exitFullscreen();
  renderHome();
}

/* Wake Lock (Ф-20) */
async function requestWakeLock() {
  try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); }
  catch (e) { wakeLock = null; }
}
function releaseWakeLock() {
  try { if (wakeLock) wakeLock.release(); } catch (e) {}
  wakeLock = null;
}

/* Fullscreen (Ф-21; на iOS не поддерживается — компенсируется standalone-режимом) */
function enterFullscreen() {
  try {
    const el = document.documentElement;
    if (el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
  } catch (e) {}
}
function exitFullscreen() {
  try {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else if (document.webkitFullscreenElement) document.webkitExitFullscreen();
  } catch (e) {}
}

/* Жесты (Ф-17) */
function initPlayerGestures() {
  const p = $('#player');
  p.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    pressInfo = { x: e.clientX, y: e.clientY };
    clearTimeout(longPressTimer);
    longPressTimer = setTimeout(() => {
      if (pressInfo) { pressInfo.long = true; exitPlayer(); }
    }, 650);
  });
  p.addEventListener('pointermove', e => {
    if (!pressInfo) return;
    if (Math.abs(e.clientX - pressInfo.x) > 14 || Math.abs(e.clientY - pressInfo.y) > 14) {
      clearTimeout(longPressTimer);
    }
  });
  p.addEventListener('pointerup', e => {
    clearTimeout(longPressTimer);
    const info = pressInfo; pressInfo = null;
    if (!info || info.long) return;
    if (!$('#countdown').classList.contains('hidden')) return;
    if (!$('#finish').classList.contains('hidden')) return;

    const dx = e.clientX - info.x, dy = e.clientY - info.y;
    if (Math.abs(dx) > 48 && Math.abs(dy) < 90) {           // свайп
      if (settings.mode === 'auto' && session && session.playing) togglePause();
      if (dx < 0) renderNext(); else renderPrev();
      pokeBar();
      return;
    }
    if (Math.abs(dx) > 14 || Math.abs(dy) > 14) return;
    if (info.y < 96) { pokeBar(); return; }                 // тап по верхней зоне → панель
    if (settings.mode === 'auto') togglePause();            // тап по центру
    else renderNext();
    pokeBar();
  });
  p.addEventListener('pointercancel', () => { clearTimeout(longPressTimer); pressInfo = null; });
}

/* ================= СОБЫТИЯ ================= */
function wireEvents() {
  $('#themeToggle').addEventListener('click', () => {
    settings.theme = settings.theme === 'dark' ? 'light' : 'dark';
    saveSettings(); renderHome();
  });
  $('#setPickerBtn').addEventListener('click', () => { renderSets(); showScreen('screen-sets'); });
  $('#startBtn').addEventListener('click', startPlayer);
  $('#rulesBtn').addEventListener('click', () => showScreen('screen-rules'));
  $('#setsBtn').addEventListener('click', () => { renderSets(); showScreen('screen-sets'); });
  $('#setsBack').addEventListener('click', () => { renderHome(); showScreen('screen-home'); });
  $('#rulesBack').addEventListener('click', () => showScreen('screen-home'));
  $('#editorBack').addEventListener('click', () => { renderSets(); showScreen('screen-sets'); });
  $('#newSetBtn').addEventListener('click', () => openEditor(null));
  $('#fileBtn').addEventListener('click', () => $('#fileInput').click());
  $('#fileInput').addEventListener('change', async () => {
    const f = $('#fileInput').files[0];
    $('#fileInput').value = '';
    if (f) await importFile(f);
  });

  $('#rate').addEventListener('input', () => {
    const v = parseFloat($('#rate').value);
    if (isFinite(v) && v > 0) { settings.rate = Math.min(10, v); saveSettings(); updateRateHint(); }
  });
  $('#rate').addEventListener('change', () => {
    let v = parseFloat($('#rate').value);
    if (!isFinite(v) || v <= 0) v = 1;
    v = Math.min(10, Math.max(0.1, Math.round(v * 10) / 10));
    settings.rate = v; $('#rate').value = v; saveSettings(); updateRateHint();
  });
  $('#limit').addEventListener('change', () => {
    let v = parseInt($('#limit').value, 10);
    if (!isFinite(v) || v < 0) v = 0;
    v = Math.min(100000, v);
    settings.limit = v; $('#limit').value = v; saveSettings();
  });
  $('#loop').addEventListener('change', () => { settings.loop = $('#loop').checked; saveSettings(); });
  $('#dupLower').addEventListener('change', () => { settings.dupLower = $('#dupLower').checked; saveSettings(); });

  $('#editorSave').addEventListener('click', saveEditor);
  $('#editorDelete').addEventListener('click', deleteEditor);
  $('#editorExport').addEventListener('click', exportEditor);

  $('#barPause').addEventListener('click', e => { e.stopPropagation(); togglePause(); });
  $('#barExit').addEventListener('click', e => { e.stopPropagation(); exitPlayer(); });
  $('#countCancel').addEventListener('click', () => { clearInterval(cdTimer); exitPlayer(); });
  $('#againBtn').addEventListener('click', () => { requestWakeLock(); beginCountdown(); });
  $('#homeBtn').addEventListener('click', exitPlayer);

  initSeg('segOrder', 'order');
  initSeg('segMode', 'mode');
  initPlayerGestures();

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (session && session.playing && settings.mode === 'auto') togglePause();
    } else if (!$('#player').classList.contains('hidden')) {
      requestWakeLock();
    }
  });

  window.addEventListener('resize', () => {
    if (!$('#player').classList.contains('hidden') && session) fitCardText();
  });
}

/* ================= СТАРТ ================= */
(async function init() {
  wireEvents();
  try { await refreshUserSets(); } catch (e) { userSets = []; }
  renderHome();
  renderSets();
  renderRules();
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();