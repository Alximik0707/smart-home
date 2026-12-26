'use strict';

/* ================= утилиты ================= */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* иконки — те же, что в прошивке платы (source_v26.cpp) */
const ICON_NAMES = [
  'лампа', 'термометр', 'вода', 'вентиляция', 'розетка', 'дверь', 'шторы', 'замок',
  'звонок', 'расписание', 'таймер', 'обогрев', 'мороз', 'растение', 'солнце', 'ночь',
];
const ICON_PATHS = [
  "<path d='M9 18h6'/><path d='M10 21h4'/><path d='M12 3a6 6 0 0 0-4 10.4c.7.7 1.3 1.4 1.4 2.6h5.2c.1-1.2.7-1.9 1.4-2.6A6 6 0 0 0 12 3z'/>",
  "<path d='M14 14.5V5a2 2 0 0 0-4 0v9.5a4 4 0 1 0 4 0z'/><path d='M12 10v6'/>",
  "<path d='M12 3s6 6.4 6 10.5a6 6 0 0 1-12 0C6 9.4 12 3 12 3z'/>",
  "<path d='M3 8h9.5a2.5 2.5 0 1 0-2.5-2.5'/><path d='M3 12h13.5a2.5 2.5 0 1 1-2.5 2.5'/><path d='M3 16h6a2 2 0 1 1-2 2'/>",
  "<rect x='4' y='4' width='16' height='16' rx='4'/><path d='M9 9v2'/><path d='M15 9v2'/><path d='M9 15h6'/>",
  "<rect x='6' y='3' width='12' height='18' rx='1.5'/><path d='M14.5 12h.01'/>",
  "<rect x='4' y='3' width='16' height='18' rx='1.5'/><path d='M12 3v18'/><path d='M8 3v5'/><path d='M16 3v5'/>",
  "<rect x='5' y='11' width='14' height='9' rx='2'/><path d='M8 11V7a4 4 0 0 1 8 0v4'/>",
  "<path d='M6 9a6 6 0 0 1 12 0c0 6 1.5 7 1.5 7h-15S6 15 6 9z'/><path d='M10.5 20a1.8 1.8 0 0 0 3 0'/>",
  "<rect x='3' y='5' width='18' height='16' rx='2'/><path d='M8 3v4'/><path d='M16 3v4'/><path d='M3 10h18'/>",
  "<circle cx='12' cy='13' r='8'/><path d='M12 9v4l3 2'/><path d='M9 2h6'/>",
  "<path d='M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 3z'/>",
  "<path d='M12 3v18'/><path d='M5 7.5l14 9'/><path d='M19 7.5l-14 9'/>",
  "<path d='M12 21v-8'/><path d='M12 13c0-4 3-6.5 7-6.5 0 4-3 6.5-7 6.5z'/><path d='M12 13c0-3.2-2.4-5.2-6-5.2 0 3.2 2.4 5.2 6 5.2z'/>",
  "<circle cx='12' cy='12' r='4'/><path d='M12 2v2'/><path d='M12 20v2'/><path d='M4.9 4.9l1.4 1.4'/><path d='M17.7 17.7l1.4 1.4'/><path d='M2 12h2'/><path d='M20 12h2'/><path d='M4.9 19.1l1.4-1.4'/><path d='M17.7 6.3l1.4-1.4'/>",
  "<path d='M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z'/>",
];

function iconSvg(ix) {
  const k = Number.isInteger(Number(ix)) && Number(ix) >= 0 && Number(ix) < ICON_PATHS.length ? Number(ix) : 0;
  return `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[k]}</svg>`;
}

function iconPickerHtml(current) {
  const cur = Number(current) || 0;
  return `<div class="icon-grid" data-iconpick data-value="${cur}">${ICON_NAMES.map(
    (n, k) =>
      `<button type="button" data-icon="${k}" title="${esc(n)}" class="${k === cur ? 'sel' : ''}">${iconSvg(k)}</button>`,
  ).join('')}</div>`;
}

/* иконки интерфейса (SVG вместо эмодзи) */
const UI_ICONS = {
  home: "<path d='M3 11l9-8 9 8'/><path d='M5 10v10h14V10'/><path d='M9 20v-6h6v6'/>",
  tiles: "<rect x='4' y='4' width='7' height='7' rx='1.5'/><rect x='13' y='4' width='7' height='7' rx='1.5'/><rect x='4' y='13' width='7' height='7' rx='1.5'/><rect x='13' y='13' width='7' height='7' rx='1.5'/>",
  sensors: "<path d='M12 3v18'/><path d='M5 8l7-5 7 5'/><path d='M5 16l7 5 7-5'/>",
  scenes: "<path d='M13 2L4 14h7l-1 8 9-12h-7l1-8z'/>",
  rules: "<circle cx='12' cy='12' r='9'/><path d='M12 7v5l3 3'/>",
  all: "<rect x='3' y='3' width='7' height='7' rx='1'/><rect x='14' y='3' width='7' height='7' rx='1'/><rect x='3' y='14' width='7' height='7' rx='1'/><rect x='14' y='14' width='7' height='7' rx='1'/>",
  room: "<path d='M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16'/><path d='M9 21v-6h6v6'/><path d='M9 9h.01M15 9h.01M9 13h.01M15 13h.01'/>",
  box: "<path d='M3 7l9-4 9 4-9 4-9-4z'/><path d='M3 7v10l9 4 9-4V7'/>",
  weather: "<path d='M4 14a4 4 0 0 1 1.2-7.8 6 6 0 0 1 11.6 1.6A4.5 4.5 0 0 1 18 16H6a2 2 0 0 1-2-2z'/>",
  humidity: "<path d='M12 3s6 6.4 6 10.5a6 6 0 0 1-12 0C6 9.4 12 3 12 3z'/>",
  wind: "<path d='M3 8h9.5a2.5 2.5 0 1 0-2.5-2.5'/><path d='M3 12h13.5a2.5 2.5 0 1 1-2.5 2.5'/><path d='M3 16h6a2 2 0 1 1-2 2'/>",
  greenhouse: "<path d='M5 20V8l7-5 7 5v12'/><path d='M9 20v-6h6v6'/><path d='M12 3v5'/>",
  sensor: "<path d='M4 12h4l2-6 4 12 2-6h4'/>",
  sd: "<path d='M6 3h9l4 4v14H6z'/><path d='M10 3v5h5V3'/>",
  empty: "<rect x='4' y='4' width='16' height='16' rx='4'/><path d='M9 9v2'/><path d='M15 9v2'/><path d='M9 15h6'/>",
};
function uiSvg(name, cls = 'ic') {
  const p = UI_ICONS[name] || UI_ICONS.home;
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
}

/* ================= состояние ================= */

const S = {
  view: 'panel', // panel | devices | sensors | scenes | rules
  selectedRoom: 'all', // 'all' | 'none' | номер комнаты строкой
  connected: false,
  finding: false,
  editMode: false,
  sidebarCollapsed: false,
  roomsCollapsed: false,
  appVersion: (window.appVersion || '1.0.0'),
  searched: false,
  manualIp: '',
  manualIpFocused: false,
  scanInfo: null,
  ip: '',
  savedIp: '',
  status: null,
  config: null,
  failCount: 0,
  lastError: null,
  lastAlarm: null,
};

let drag = null;
let toastTimer = null;
try { const bv = document.getElementById('brandVersion'); if (bv) bv.textContent = 'v' + (window.appVersion || '1.0.0'); } catch { /* ignore */ }
let pollTimer = null;
let pollBusy = false;
let retryTimer = null;

const NAV = [
  { id: 'panel', ic: uiSvg('home'), title: 'Панель' },
  { id: 'devices', ic: uiSvg('tiles'), title: 'Плитки' },
  { id: 'sensors', ic: uiSvg('sensors'), title: 'Датчики' },
  { id: 'scenes', ic: uiSvg('scenes'), title: 'Сценарии' },
  { id: 'rules', ic: uiSvg('rules'), title: 'Правила' },
];

async function api(name, ...args) {
  if (!window.espApi || typeof window.espApi[name] !== 'function') {
    throw new Error('Нет доступа к API программы');
  }
  const res = await window.espApi[name](...args);
  if (!res || res.ok !== true) throw new Error((res && res.error) || 'Ошибка связи с платой');
  return res.data;
}

function friendlyErr(err) {
  const m = String((err && err.message) || err || '');
  if (/timeout|ECONN|EHOST|ENETUNREACH|ENOTFOUND|EAI_AGAIN|socket hang up|fetch failed|network|не отвечает/i.test(m)) {
    return 'Плата не отвечает. Проверьте, что она включена и в той же сети.';
  }
  return m || 'Ошибка связи с платой';
}

function toast(msg, kind = '') {
  const el = $('#toast');
  if (!el) return;
  const icon = kind === 'ok' ? '✓ ' : kind === 'warn' ? '! ' : '';
  el.textContent = icon + msg;
  el.className = 'toast show' + (kind === 'ok' ? ' ok' : '') + (kind === 'warn' ? ' warn' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3400);
}

/* ================= данные-помощники ================= */

function liveDev(slot) {
  if (!S.status || !Array.isArray(S.status.dev)) return null;
  return S.status.dev.find((d) => d.i === slot) || null;
}

function devBySlot(slot) {
  if (!S.config) return null;
  return S.config.devices.find((d) => d.slot === slot) || null;
}

function namedRooms() {
  if (!S.config) return [];
  return S.config.rooms.filter((r) => r.name);
}

function roomNameOf(slot) {
  const r = S.config && S.config.rooms[slot];
  return r && r.name ? r.name : '';
}

function deviceRoom(d) {
  return d.room >= 0 && roomNameOf(d.room) ? d.room : -1;
}

function autoCmdTopic(topic) {
  const p = String(topic || '').lastIndexOf('/');
  return p > 0 ? topic.slice(0, p) + '/Set' : topic;
}

/* ================= отрисовка: каркас ================= */

function render() {
  renderNav();
  renderSidebar();
  updateFindingProgress();
  renderTopbar();
  renderPills();
  renderSideStatus();
  renderContent();
  renderBrand();
  try { document.querySelector('.app').classList.toggle('collapsed', !!S.sidebarCollapsed); } catch { /* ignore */ }
  if (!S.connected) {
    const inp = document.getElementById('manualIp');
    if (inp && S.manualIpFocused) {
      inp.focus();
      try { const l = inp.value.length; inp.setSelectionRange(l, l); } catch { /* ignore */ }
    }
  }
}

function renderBrand() {
  const sub = $('#brandSub');
  if (!sub) return;
  if (S.connected) sub.textContent = 'плата ' + (S.ip || '') + ' · на связи';
  else if (S.finding) sub.textContent = 'поиск платы в сети…';
  else sub.textContent = 'плата не найдена';
}

function renderNav() {
  const c = S.config;
  const counts = {};
  if (c) {
    counts.panel = c.devices.length;
    counts.devices = c.devices.length;
    counts.sensors = (c.espnow.slots || []).filter((s) => s && (s.name || s.node >= 0)).length;
    counts.scenes = c.scenes.filter((s) => s.name).length;
    counts.rules = c.rules.filter((r) => r.en).length;
  }
  $('#nav').innerHTML = NAV.map(
    (n) => `<button class="nav-item ${S.view === n.id ? 'active' : ''}" type="button" data-nav="${n.id}">
      <span class="nav-ic">${n.ic}</span><span class="nav-txt">${n.title}</span>
      ${c && counts[n.id] !== undefined ? `<span class="nav-count">${counts[n.id]}</span>` : ''}
    </button>`,
  ).join('');
}

function renderSidebar() {
  const head = $('#roomsHead');
  const list = $('#roomList');
  if (!S.connected || !S.config) {
    head.classList.add('hidden');
    list.classList.add('hidden');
    list.innerHTML = '';
    return;
  }
  head.classList.remove('hidden');
  head.classList.toggle('rooms-collapsed', !!S.roomsCollapsed);
  if (S.roomsCollapsed) list.classList.add('hidden'); else list.classList.remove('hidden');

  const c = S.config;
  const rooms = namedRooms();
  const total = c.devices.length;
  const unassigned = c.devices.filter((d) => deviceRoom(d) === -1).length;
  const addRoomBtn = $('#btnAddRoom');
  if (addRoomBtn) addRoomBtn.classList.toggle('hidden', !S.editMode);

  let html = `<div class="room-item ${S.selectedRoom === 'all' ? 'active' : ''}" data-room-filter="all">
    <span class="room-ic">${uiSvg('all', 'ic')}</span><span class="room-name">Все устройства</span><span class="room-count">${total}</span>
  </div>`;

  for (const r of rooms) {
    const count = c.devices.filter((d) => deviceRoom(d) === r.slot).length;
    html += `<div class="room-item ${S.selectedRoom === String(r.slot) ? 'active' : ''}" data-room-filter="${r.slot}" draggable="true">
      <span class="drag-dot" title="Перетащите, чтобы изменить порядок комнат">⋮⋮</span>
      <span class="room-ic">${uiSvg('room', 'ic')}</span>
      <span class="room-name" title="${esc(r.name)}">${esc(r.name)}</span>
      <span class="room-count">${count}</span>
      ${S.editMode ? `<button class="mini-btn" type="button" data-edit-room="${r.slot}" title="Изменить комнату">✎</button>` : ''}
    </div>`;
  }

  if (unassigned || S.selectedRoom === 'none') {
    html += `<div class="room-item ${S.selectedRoom === 'none' ? 'active' : ''}" data-room-filter="none">
      <span class="room-ic">${uiSvg('box', 'ic')}</span><span class="room-name">Без комнаты</span><span class="room-count">${unassigned}</span>
    </div>`;
  }
  list.innerHTML = html;
}

function renderTopbar() {
  const c = S.config;
  let title = 'Панель';
  let sub = '';
  if (!S.connected || !c) {
    title = 'Подключение';
    sub = S.finding ? 'Ищу плату SunnyDisplay в локальной сети…' : 'Плата не найдена';
  } else if (S.view === 'panel') {
    const rooms = namedRooms();
    if (S.selectedRoom === 'all') {
      title = 'Панель';
    } else if (S.selectedRoom === 'none') {
      title = 'Без комнаты';
    } else {
      const r = c.rooms.find((x) => String(x.slot) === S.selectedRoom);
      title = r && r.name ? r.name : 'Панель';
    }
    sub = `${c.devices.length} плиток · ${rooms.length} комнат · плата ${S.ip}`;
  } else if (S.view === 'devices') {
    title = 'Плитки';
    sub = `Реле и датчики по MQTT · занято ${c.devices.length} из ${c.limits.devices} слотов`;
  } else if (S.view === 'sensors') {
    title = 'Датчики';
    sub = 'Крупные плитки на экране платы и датчики ESP-NOW';
  } else if (S.view === 'scenes') {
    title = 'Сценарии';
    sub = 'Автоматизации платы по расписанию и условиям';
  } else if (S.view === 'rules') {
    title = 'Правила';
    sub = 'Датчик вышел за порог — плата переключает устройство';
  }
  $('#viewTitle').textContent = title;
  $('#viewSub').textContent = sub;
  $('#btnAddDevice').classList.toggle('hidden', !S.connected || !S.editMode);
  $('#btnSettings').classList.toggle('hidden', !S.connected || !S.editMode);
  const editBtn = $('#btnEditMode');
  if (editBtn) {
    editBtn.textContent = S.editMode ? '🔓 Настройка вкл' : '🔒 Настройка';
    editBtn.classList.toggle('primary', S.editMode);
  }
  $('#btnFind').classList.toggle('spin', S.finding);
}

function renderPills() {
  const c = S.config;
  const st = S.status;
  const setPill = (id, cls, text, title) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.className = 'pill' + (cls ? ' ' + cls : '');
    el.textContent = text;
    el.title = title || '';
  };

  if (S.connected) setPill('pillBoard', 'ok', 'Плата на связи', S.ip);
  else setPill('pillBoard', 'bad', S.finding ? 'Ищу плату…' : 'Плата не найдена', S.ip || S.savedIp || '');

  if (!S.connected || !st) {
    setPill('pillWifi', '', 'Wi-Fi', '');
  } else if (st.lost) {
    setPill('pillWifi', 'bad', 'Wi-Fi потерян', 'Плата не может подключиться к роутеру');
  } else if (st.wifi) {
    setPill('pillWifi', 'ok', 'Wi-Fi есть', 'Плата подключена к сети');
  } else {
    setPill('pillWifi', 'bad', 'Wi-Fi нет', 'Плата не подключена к Wi-Fi');
  }

  if (!c) {
    setPill('pillMqtt', '', 'MQTT', '');
    setPill('pillEsp', '', 'ESP-NOW', '');
    updateStatusButton();
    return;
  }
  if (c.mqtt.server) {
    const netOk = !!(st && st.wifi && !st.lost);
    const mqttUp = (st && (st.mqttConnected !== undefined ? !!st.mqttConnected : (st.mqtt === undefined ? true : !!st.mqtt)));
    if (netOk && mqttUp) setPill('pillMqtt', 'ok', 'MQTT: ' + c.mqtt.server, `Брокер ${c.mqtt.server}:${c.mqtt.port}`);
    else setPill('pillMqtt', 'bad', 'MQTT: нет связи', 'Брокер недоступен');
  }
  else setPill('pillMqtt', 'warn', 'MQTT не настроен', 'Укажите брокер в настройках');

  if (c.espnow.on) setPill('pillEsp', 'ok', 'ESP-NOW вкл', 'Приём датчиков ESP-NOW включён');
  else setPill('pillEsp', '', 'ESP-NOW выкл', 'Приём датчиков ESP-NOW выключен');

  updateStatusButton();
}

function updateStatusButton() {
  const btnStatus = document.getElementById('btnStatus');
  if (!btnStatus) return;
  const pills = ['pillBoard', 'pillWifi', 'pillMqtt', 'pillEsp'].map((id) => document.getElementById(id));
  const bad = pills.some((p) => p && p.classList.contains('bad'));
  const warn = pills.some((p) => p && p.classList.contains('warn'));
  btnStatus.classList.remove('status-ok', 'status-bad', 'status-warn');
  btnStatus.classList.add(bad ? 'status-bad' : warn ? 'status-warn' : 'status-ok');
}

function renderSideStatus() {
  const el = $('#sideStatus');
  if (!S.connected || !S.config) {
    el.innerHTML = `<div class="st-row"><span class="dot bad"></span><span>Плата SunnyDisplay не найдена</span></div>`;
    return;
  }
  const c = S.config;
  const st = S.status || {};
  const mqttUp = (st && (st.mqttConnected !== undefined ? !!st.mqttConnected : (st.mqtt === undefined ? true : !!st.mqtt)));
  const mqOk = !!(c.mqtt.server && st.wifi && !st.lost && mqttUp);
  const mq = c.mqtt.server ? (mqOk ? `настроен · ${c.mqtt.server}` : `нет связи · ${c.mqtt.server}`) : 'не настроен';
  const esp = c.espnow.on ? 'приём включён' : 'выключен';
  el.innerHTML = `
    <div class="st-row"><span class="dot ok"></span><span>Плата: ${esc(S.ip)}</span></div>
    <div class="st-row"><span class="dot ${st.wifi && !st.lost ? 'ok' : 'bad'}"></span><span>Wi-Fi: ${st.wifi && !st.lost ? 'есть' : 'нет'}</span></div>
    <div class="st-row"><span class="dot ${c.mqtt.server ? ((st.wifi && !st.lost && mqttUp) ? 'ok' : 'bad') : 'warn'}"></span><span>MQTT: ${esc(mq)}</span></div>
    <div class="st-row"><span class="dot ${c.espnow.on ? 'ok' : ''}"></span><span>ESP-NOW: ${esp}</span></div>`;
}

/* ================= отрисовка: содержимое ================= */

function renderContent() {
  const el = $('#content');
  if (!el) return;
  el.classList.add('is-swapping');
  void el.offsetWidth;
  if (!S.connected || !S.config) {
    el.innerHTML = connectViewHtml();
  } else if (S.view === 'panel') el.innerHTML = panelHtml();
  else if (S.view === 'devices') el.innerHTML = devicesViewHtml();
  else if (S.view === 'sensors') el.innerHTML = sensorsViewHtml();
  else if (S.view === 'scenes') el.innerHTML = scenesViewHtml();
  else if (S.view === 'rules') el.innerHTML = rulesViewHtml();
  refreshLive();
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('is-swapping')));
}

function updateFindingProgress() {
  if (!S.finding || !S.scanInfo) return;
  const el = document.getElementById('findProgress');
  if (el) el.textContent = `Проверено ${S.scanInfo.done} из ${S.scanInfo.total} адресов…`;
}

function connectFindingHtml() {
  return `<div class="connect-card">
    <div class="spinner"></div>
    <h3>Ищу плату SunnyDisplay…</h3>
    <p>Проверяю адреса в локальной сети. Обычно это занимает несколько секунд.</p>
    <p class="muted" id="findProgress">${S.scanInfo ? `Проверено ${S.scanInfo.done} из ${S.scanInfo.total} адресов…` : '…'}</p>
  </div>`;
}

function connectViewHtml() {
  const known = S.manualIp || S.savedIp || S.ip || '';
  const title = S.finding ? 'Подключение к плате' : (S.searched ? 'Плата не найдена' : 'Подключение к плате');
  return `<div class="connect-card">
    <img class="big-logo" src="logo.png" alt="Умный дом">
    <h3>${title}</h3>
    <p>${S.searched && !S.finding ? 'Плата SunnyDisplay не ответила в сети. Проверьте, что она включена и что компьютер подключён к той же сети Wi-Fi, что и плата.' : 'Укажите адрес платы или дождитесь автопоиска. Панель остаётся открытой, пока плата не подключится.'}</p>
    ${S.lastError ? `<p class="err">${esc(S.lastError)}</p>` : ''}
    ${S.savedIp ? `<p class="muted">Последний известный адрес платы: ${esc(S.savedIp)}</p>` : ''}
    ${S.finding ? `<div class="find-status"><span class="spinner sm"></span> Ищу плату в сети… ${S.scanInfo ? `Проверено ${S.scanInfo.done} из ${S.scanInfo.total} адресов` : ''}</div>` : (S.searched ? '<p class="muted">Автопоиск остановлен. Нажмите «Искать снова» или введите адрес вручную.</p>' : '')}
    <form id="manualConnectForm" class="manual-form" autocomplete="off">
      <input id="manualIp" placeholder="IP платы, например 192.168.1.50" value="${esc(known)}">
      <button class="btn primary" type="submit">Подключиться</button>
    </form>
    <div class="connect-actions">
      <button class="btn ghost" id="btnFindRetry" type="button" ${S.finding ? 'disabled' : ''}>${S.finding ? 'Идёт поиск…' : '⟳ Искать снова'}</button>
    </div>
    <p class="hint">Плата ищется сама: сначала по последнему адресу, затем по всей сети. Если плата в режиме настройки (точка доступа <b>SunnyDisplay</b>, пароль 12345678), подключитесь к её Wi-Fi — адрес 192.168.4.1 программа проверит автоматически. Повторный поиск идёт каждые 15 секунд. Время для смены адреса не ограничено.</p>
  </div>`;
}

/* ---------- панель ---------- */

function homeSummaryHtml() {
  const c = S.config;
  const st = S.status || {};
  const devs = (c && c.devices) || [];
  const relays = devs.filter((d) => {
    const l = liveDev(d.slot);
    return !!(l && (l.s === 0 || l.s === 1));
  });
  const onCount = relays.filter((d) => {
    const l = liveDev(d.slot);
    return !!(l && l.s === 1);
  }).length;
  const sensorCount =
    ((c && c.sensors) || []).filter((s) => s.name).length +
    ((c && c.espnow && c.espnow.slots) || []).filter((s) => s && (s.name || s.node >= 0)).length +
    ((c && c.espnow && c.espnow.relays) || []).filter((r) => r && (r.name || r.node >= 0)).length;
  const scenesActive = ((c && c.scenes) || []).filter((s) => s.name && s.enabled).length;
  const roomsCount = namedRooms().length;

  let alert = '';
  if (!S.connected) alert = '⚠ Плата не подключена';
  else if (st.lost) alert = '⚠ Плата потеряла Wi-Fi';
  else if (st.gal === 1) alert = '⚠ Теплица: ХОЛОД!';
  else if (st.gal === 2) alert = '⚠ Теплица: ЖАРА!';

  const namedScenes = ((c && c.scenes) || []).filter((s) => s.name);
  const quickScenes = namedScenes.length
    ? `<div class="quick-scenes"><span class="quick-title">Сценарии:</span>${namedScenes
        .map((s) => `<button class="btn ghost sm" type="button" data-run-scene="${s.slot}">${esc(s.name)}</button>`)
        .join('')}</div>`
    : '';

  return `${alert ? `<div class="home-alert">${esc(alert)}</div>` : ''}`;
}

function heroHtml() {
  const st = S.status || {};
  const c = S.config;
  const wxOk = Number.isFinite(Number(st.hum)) && Number(st.hum) >= 0;
  const gh = st.gh && st.gh !== '--' ? esc(st.gh) + '°' : '--';
  const sdKnown = typeof st.sd !== 'undefined';
  const sdOk = !!st.sd;
  const sdFree = Number(st.sdFree) || 0;
  const sdTotal = Number(st.sdTotal) || 0;
  const sdVal = sdOk ? `${sdFree} МБ` : '--';
  const sdLbl = sdOk ? `SD-карта, всего ${sdTotal} МБ` : sdKnown ? 'SD-карта не вставлена' : 'SD-карта';
  let h = `<div class="hero">
    <div class="hero-card clock"><div class="hero-val" id="heroClock">${esc(st.hm || '--:--:--')}</div><div class="hero-lbl" id="heroDate">${esc(st.dt || '')}</div></div>
    <div class="hero-card wx"><span class="hero-ic">${uiSvg('weather', 'ic')}</span><div><div class="hero-val" id="heroTemp">${wxOk ? esc(st.temp) + '°' : '--'}</div><div class="hero-lbl">На улице</div></div></div>
    <div class="hero-card wx"><span class="hero-ic">${uiSvg('humidity', 'ic')}</span><div><div class="hero-val" id="heroHum">${wxOk ? esc(st.hum) + '%' : '--'}</div><div class="hero-lbl">Влажность</div></div></div>
    <div class="hero-card wx"><span class="hero-ic">${uiSvg('wind', 'ic')}</span><div><div class="hero-val" id="heroWind">${wxOk ? esc(st.wind) : '--'}</div><div class="hero-lbl">Ветер, м/с</div></div></div>
    <div class="hero-card wx ${st.gal ? 'alarm' : ''}" id="heroGhCard"><span class="hero-ic">${uiSvg('greenhouse', 'ic')}</span><div><div class="hero-val" id="heroGh">${gh}</div><div class="hero-lbl" id="heroGhLbl">${st.gal === 1 ? 'Теплица: ХОЛОД!' : st.gal === 2 ? 'Теплица: ЖАРА!' : 'Теплица'}</div></div></div>`;
  (c.sensors || []).forEach((s) => {
    if (!s.name) return;
    const sv = st.sen && st.sen[s.slot];
    const val = sv && sv.v ? esc(sv.v) + esc(sv.u || '') : '--';
    h += `<div class="hero-card sen"><span class="hero-ic">${uiSvg('sensor', 'ic')}</span><div><div class="hero-val" id="heroSen${s.slot}">${val}</div><div class="hero-lbl">${esc(s.name)}</div></div></div>`;
  });
  h += `<div class="hero-card sd"><span class="hero-ic">${uiSvg('sd', 'ic')}</span><div><div class="hero-val" id="heroSd">${sdVal}</div><div class="hero-lbl" id="heroSdLbl">${sdLbl}</div></div></div>`;
  h += '</div>';
  return h;
}

function timerText(tm) {
  if (!tm) return '';
  const act = tm.a ? 'вкл' : 'выкл';
  if (tm.on) {
    if (Number(tm.l) > 0) return `${act} через ${tm.l} мин`;
    if (tm.w) return `${act} ждёт условие`;
    return `${act} сейчас`;
  }
  return `${act} через ${tm.m} мин`;
}

function tileBodyHtml(d) {
  const l = liveDev(d.slot);
  const tm = l && l.tm;
  const tmHtml = tm ? `<div class="tile-timer" title="Таймер плитки">⏱ ${esc(timerText(tm))}</div>` : '';
  if (l && (l.s === 0 || l.s === 1)) {
    const on = l.s === 1;
    return `<div class="tile-body">
      <div class="switch-row">
        <button class="switch ${on ? 'on' : ''}" type="button" role="switch" aria-checked="${on}" data-toggle="${d.slot}" aria-label="${esc(d.label)}"><span class="knob"></span></button>
        <span class="switch-label">${on ? 'Вкл' : 'Выкл'}</span>
      </div>
      ${tmHtml}
    </div>`;
  }
  const v = l && l.s < 0 && l.v ? esc(l.v) : '--';
  return `<div class="tile-body"><div class="tile-value">${v}</div>${tmHtml}</div>`;
}

function tileHtml(d) {
  const l = liveDev(d.slot);
  const relay = !!(l && (l.s === 0 || l.s === 1));
  const on = relay && l.s === 1;
  const key = deviceRoom(d) === -1 ? 'none' : String(deviceRoom(d));
  return `<div class="tile ${relay ? 'is-relay' : ''} ${on ? 'is-on' : ''}" draggable="true" data-tile="${d.slot}" data-room="${key}" tabindex="0">
    <div class="tile-top">
      <span class="tile-icon">${iconSvg(d.icon)}</span>
      <span class="tile-actions">
        <button class="tile-tmr" type="button" data-devset="${d.slot}" title="Настройки плитки">⚙</button>
        ${S.editMode ? `<button class="tile-menu" type="button" data-edit="${d.slot}" title="Изменить плитку">⋯</button>` : ''}
      </span>
    </div>
    <div class="tile-name" title="${esc(d.label)}">${esc(d.label || 'Плитка ' + (d.slot + 1))}</div>
    ${tileBodyHtml(d)}
    ${d.show ? '' : '<span class="tile-off" title="Не показывается на экране платы">не на экране</span>'}
  </div>`;
}

function panelHtml() {
  const c = S.config;
  let html = homeSummaryHtml();
  html += heroHtml();

  const rooms = namedRooms();
  const groups = [];
  for (const r of rooms) groups.push({ key: String(r.slot), slot: r.slot, name: r.name, real: true });
  const hasUnassigned = c.devices.some((d) => deviceRoom(d) === -1);
  if (hasUnassigned || S.selectedRoom === 'none') groups.push({ key: 'none', slot: -1, name: 'Без комнаты', real: false });

  const filter = S.selectedRoom;

  // вкладки комнат на самой панели
  let tabsHtml = '<div class="room-tabs">';
  tabsHtml += `<button class="room-tab ${filter === 'all' ? 'active' : ''}" type="button" data-room-tab="all">Все</button>`;
  for (const g of groups) {
    const count = c.devices.filter((d) => (g.real ? deviceRoom(d) === g.slot : deviceRoom(d) === -1)).length;
    tabsHtml += `<button class="room-tab ${filter === g.key ? 'active' : ''}" type="button" data-room-tab="${g.key}">${esc(g.name)} <span class="room-tab-count">${count}</span></button>`;
  }
  tabsHtml += '</div>';
  html += tabsHtml;

  const visibleRooms = groups.filter((g) => g.real && (filter === 'all' || g.key === filter));
  const noneGroup = groups.find((g) => !g.real);
  const showNone = !!noneGroup && (filter === 'all' || filter === 'none');

  let sections = '';
  for (const g of visibleRooms) {
    const devs = c.devices
      .filter((d) => deviceRoom(d) === g.slot)
      .sort((a, b) => a.slot - b.slot);
    sections += `<section class="room-section">
      <div class="room-head">
        <h3><span class="ic">${uiSvg('room', 'ic')}</span> ${esc(g.name)} <span class="muted count">${devs.length}</span></h3>
        ${S.editMode ? `<button class="mini-btn" type="button" data-edit-room="${g.slot}" title="Изменить комнату">✎</button>` : ''}
      </div>
      <div class="grid ${devs.length ? '' : 'empty'}" data-room="${g.key}">
        ${devs.map(tileHtml).join('')}
        ${devs.length ? '' : `<div class="drop-hint">Перетащите сюда плитку или нажмите «＋ Плитка»</div>`}
      </div>
    </section>`;
  }
  html += `<div class="room-grid">${sections}</div>`;

  if (showNone) {
    const devs = c.devices
      .filter((d) => deviceRoom(d) === -1)
      .sort((a, b) => a.slot - b.slot);
    if (!(filter === 'all' && !devs.length)) {
      html += `<section class="room-section room-none-row">
        <div class="room-head">
          <h3><span class="ic">${uiSvg('box', 'ic')}</span> Без комнаты <span class="muted count">${devs.length}</span></h3>
        </div>
        <div class="grid ${devs.length ? '' : 'empty'}" data-room="none">
          ${devs.map(tileHtml).join('')}
          ${devs.length ? '' : `<div class="drop-hint">Все плитки распределены по комнатам</div>`}
        </div>
      </section>`;
    }
  }

  if (!c.devices.length) {
    html += `<div class="empty-state">
      <div class="empty-ic">${uiSvg('empty', 'ic')}</div>
      <h3>На плате пока нет плиток</h3>
      <p>Добавьте плитку-реле или датчик. Плата будет читать его по MQTT-топику и переключать реле. Ещё можно создать комнаты и разложить плитки по ним.</p>
      <div class="empty-actions">
        <button class="btn primary" type="button" id="emptyAddDevice">＋ Добавить плитку</button>
        <button class="btn ghost" type="button" id="emptyAddRoom">＋ Комната</button>
      </div>
    </div>`;
  }
  return html;
}

/* ---------- вкладка «Плитки» ---------- */

function devicesViewHtml() {
  const c = S.config;
  const list = c.devices.slice().sort((a, b) => a.slot - b.slot);
  let h = `<div class="card intro">Плитка — это реле или датчик, которым управляет плата по MQTT. <b>Реле</b> плата узнаёт по значению <b>1/0, on/off</b> и показывает переключатель, <b>датчик</b> — по числу или тексту. Отмеченные «на экране» плитки видны на дисплее платы (до 9 штук). Занято <b>${list.length} из ${c.limits.devices}</b> слотов.</div>`;
  if (!list.length) {
    h += `<div class="empty-state"><div class="empty-ic">${uiSvg('empty', 'ic')}</div><h3>Плиток пока нет</h3><p>Нажмите «＋ Плитка», укажите название и MQTT-топик состояния.</p></div>`;
    return h;
  }
  h += '<div class="list">';
  for (const d of list) {
    const room = roomNameOf(d.room);
    h += `<div class="item-card">
      <div class="item-ic">${iconSvg(d.icon)}</div>
      <div class="item-main">
        <div class="item-title">${esc(d.label || 'Без названия')}
          ${room ? `<span class="badge">${esc(room)}</span>` : ''}
          ${d.show ? '' : '<span class="badge">не на экране</span>'}
        </div>
        <div class="item-sub">Состояние: <span class="mono">${esc(d.topic || '—')}</span></div>
        <div class="item-sub">Команда: <span class="mono">${esc(d.cmd || (d.topic ? autoCmdTopic(d.topic) : '—'))}</span> · ВКЛ|ВЫКЛ: <span class="mono">${esc(d.pay || '1|0')}</span></div>
      </div>
      <div class="item-actions">
        ${S.editMode ? `<button class="btn ghost" type="button" data-edit-device="${d.slot}">Изменить</button>
        <button class="btn danger ghost" type="button" data-del-device="${d.slot}" title="Удалить плитку">✕</button>` : ''}
      </div>
    </div>`;
  }
  h += '</div>';
  return h;
}

/* ---------- вкладка «Датчики» ---------- */

function sensorsViewHtml() {
  const c = S.config;
  const st = S.status || {};
  let h = `<div class="card intro">Здесь датчики самой платы. <b>Крупные плитки</b> показываются на дисплее платы и получают значение из MQTT-топика. <b>ESP-NOW датчики</b> — другие платы ESP32: они передают показания прямо на SunnyDisplay по радио, без роутера и брокера.</div>`;

  h += `<h3 class="sec-title">Крупные датчики на экране</h3><div class="cards2">`;
  for (const s of c.sensors) {
    const sv = st.sen && st.sen[s.slot];
    const val = s.name && sv && sv.v ? `${sv.v}${sv.u || ''}` : '--';
    h += `<div class="panel-card ${s.name ? '' : 'dim'}">
      <div class="panel-card-head">
        <div class="item-ic">${iconSvg(1)}</div>
        <div class="item-main">
          <div class="item-title">${esc(s.name || `Датчик ${s.slot + 1}`)}</div>
          <div class="item-sub">${s.name ? 'Топик: <span class="mono">' + esc(s.topic || '—') + '</span>' + (s.unit ? ' · ' + esc(s.unit) : '') : 'не настроен'}</div>
        </div>
      </div>
      <div class="big-val" id="senVal${s.slot}">${esc(val)}</div>
      <div class="item-actions">
        ${S.editMode ? `<button class="btn ghost" type="button" data-edit-sensor="${s.slot}">${s.name ? 'Изменить' : 'Настроить'}</button>
        ${s.name ? `<button class="btn danger ghost" type="button" data-del-sensor="${s.slot}">Убрать</button>` : ''}` : ''}
      </div>
    </div>`;
  }
  h += `</div>`;

  const e = c.espnow;
  h += `<h3 class="sec-title">ESP-NOW датчики
    <label class="toggle-inline" title="Включить или выключить приём ESP-NOW">
      <span class="tgl"><input type="checkbox" id="espOnToggle" ${e.on ? 'checked' : ''} ${S.editMode ? '' : 'disabled'}><span class="tgl-track"></span></span>
      <span>${e.on ? 'приём включён' : 'приём выключен'}</span>
    </label>
  </h3><div class="cards2">`;
  for (const s of e.slots) {
    const empty = !s.name && s.node < 0;
    let liveTxt = 'нет данных';
    if (e.on && s.node >= 0 && s.live) {
      liveTxt = `сейчас: <b>${s.live.value.toFixed(1)} ${s.live.unit === 'C' ? '°C' : '%'}</b>`
        + (s.live.age != null ? `, ${s.live.age} с назад` : '')
        + (s.live.batt != null ? `, батарея ${s.live.batt}%` : '');
    } else if (!e.on) {
      liveTxt = 'приём выключен';
    }
    h += `<div class="panel-card ${empty ? 'dim' : ''}">
      <div class="panel-card-head">
        <div class="item-ic">${iconSvg(s.metric === 2 ? 2 : 1)}</div>
        <div class="item-main">
          <div class="item-title">${esc(s.name || `Слот ${s.slot + 1}`)}</div>
          <div class="item-sub">${s.node >= 0 ? `Узел ${s.node} · ${s.metric === 2 ? 'влажность, %' : 'температура, °C'}` : 'не настроен'}</div>
        </div>
      </div>
      <div class="esp-live">${liveTxt}</div>
      <div class="item-actions">
        ${S.editMode ? `<button class="btn ghost" type="button" data-edit-espnow="${s.slot}">${empty ? 'Настроить' : 'Изменить'}</button>
        ${empty ? '' : `<button class="btn danger ghost" type="button" data-del-espnow="${s.slot}">Убрать</button>`}` : ''}
      </div>
    </div>`;
  }
  h += `</div>`;

  const rly = c.espnow.relays || [];
  h += `<h3 class="sec-title">ESP-NOW реле (исполнители 200+)</h3><div class="cards2">`;
  for (const r of rly) {
    const empty = !r.name && r.node < 0;
    let liveTxt = 'нет данных';
    if (r.node >= 0) {
      const st = S.status && Array.isArray(S.status.rly) ? S.status.rly.find((x) => x.i === r.slot) : null;
      if (st) {
        if (r.gate) liveTxt = `сейчас: <b>${st.p === 2 ? 'открыто' : st.p === 0 ? 'закрыто' : 'движение'}</b>, ${st.c >= 0 ? st.c + ' с назад' : ''}`;
        else liveTxt = `сейчас: <b>${st.s === 1 ? 'вкл' : 'выкл'}</b>${st.c >= 0 ? ', ' + st.c + ' с назад' : ''}`;
      } else liveTxt = 'нет связи';
    }
    h += `<div class="panel-card ${empty ? 'dim' : ''}">
      <div class="panel-card-head">
        <div class="item-ic">${iconSvg(4)}</div>
        <div class="item-main">
          <div class="item-title">${esc(r.name || `Реле ${r.slot + 1}`)}</div>
          <div class="item-sub">${r.node >= 0 ? `Узел ${r.node}, выход ${r.idx + 1}${r.gate ? ' · ворота' : ''}` : 'не настроено'}</div>
        </div>
      </div>
      <div class="esp-live">${liveTxt}</div>
      <div class="item-actions">
        ${S.editMode ? `<button class="btn ghost" type="button" data-edit-relay="${r.slot}">${empty ? 'Настроить' : 'Изменить'}</button>
        ${empty ? '' : `<button class="btn danger ghost" type="button" data-del-relay="${r.slot}">Убрать</button>`}` : ''}
      </div>
    </div>`;
  }
  h += `</div>`;
  return h;
}

/* ---------- вкладка «Сценарии» ---------- */

function sceneInfo(s) {
  let inf = '';
  const st = /^\d{2}:\d{2}/.test(s.start || '') ? s.start.slice(0, 5) : '';
  if (st) {
    const [h, m] = st.split(':').map(Number);
    let stop = '';
    if (/^\d{2}:\d{2}/.test(s.stop || '')) stop = s.stop.slice(0, 5);
    else if (Number(s.dur) > 0) {
      const t = (h * 60 + m + Number(s.dur)) % 1440;
      stop = String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
    }
    inf = st + (stop ? '–' + stop : '');
  }
  if (s.condT) inf += inf ? ' + условие' : 'по условию';
  return inf || 'без триггера';
}

function scenesViewHtml() {
  const c = S.config;
  let h = `<div class="card intro">Сценарий отправляет команды по MQTT: по расписанию, по условию на датчик или вручную кнопкой «Запустить». Команды пишутся по одной в строке в виде <b>топик=значение</b>. Включённый сценарий работает сам; выключенный можно запустить вручную.</div>`;
  h += '<div class="list">';
  for (const s of c.scenes) {
    h += `<div class="scene-card ${s.enabled ? '' : 'off'}">
      <div class="item-ic">${iconSvg(s.icon)}</div>
      <div class="item-main">
        <div class="item-title">${esc(s.name || `Сценарий ${s.slot + 1}`)}${s.name ? '' : '<span class="badge">пустой слот</span>'}</div>
        <div class="item-sub">${s.name ? esc(sceneInfo(s)) : 'Нажмите «Изменить», чтобы настроить'}</div>
      </div>
      <label class="tgl" title="Включить или выключить сценарий">
        <input type="checkbox" data-scene-en="${s.slot}" ${s.enabled ? 'checked' : ''} ${S.editMode ? '' : 'disabled'}><span class="tgl-track"></span>
      </label>
      <button class="btn ghost" type="button" data-run-scene="${s.slot}">▶ Запустить</button>
      ${S.editMode ? `<button class="btn ghost" type="button" data-edit-scene="${s.slot}">Изменить</button>` : ''}
    </div>`;
  }
  h += '</div>';
  return h;
}

/* ---------- вкладка «Правила» ---------- */

function ruleSensorOptions(r) {
  const c = S.config;
  const opts = [];
  c.sensors.forEach((s) => opts.push({ v: s.slot, t: s.name || `Датчик ${s.slot + 1}` }));
  c.espnow.slots.forEach((s) => {
    if (s.name || s.node >= 0) opts.push({ v: 100 + s.slot, t: s.name || `ESP-NOW ${s.slot + 1}` });
  });
  if (!opts.some((o) => o.v === r.sen)) opts.push({ v: r.sen, t: `Датчик ${r.sen}` });
  return opts
    .map((o) => `<option value="${o.v}" ${o.v === r.sen ? 'selected' : ''}>${esc(o.t)}</option>`)
    .join('');
}

function ruleDeviceOptions(r) {
  const c = S.config;
  let o = `<option value="-1" ${r.act < 0 ? 'selected' : ''}>— не выбрано —</option>`;
  for (const d of c.devices.slice().sort((a, b) => a.slot - b.slot)) {
    if (Number(d.src) !== 0) continue;
    o += `<option value="${d.slot}" ${r.act === d.slot ? 'selected' : ''}>${esc(d.label || 'Плитка ' + (d.slot + 1))}</option>`;
  }
  for (const rl of (c.espnow.relays || [])) {
    if (rl.node < 0 && !rl.name) continue;
    const ix = 200 + rl.slot;
    o += `<option value="${ix}" ${r.act === ix ? 'selected' : ''}>${esc(rl.name || 'Реле ' + (rl.slot + 1))}</option>`;
  }
  return o;
}

function rulesViewHtml() {
  const c = S.config;
  let h = `<div class="card intro">Правило следит за датчиком на плате: значение ушло за порог — плата включает или выключает устройство (команда идёт через MQTT), вернулось за порог с запасом (гистерезис) — обратное действие. Проверка каждые 15 секунд. Без работающего MQTT-брокера правила не сработают.</div>`;
  h += '<form id="rulesForm" class="list" autocomplete="off">';
  c.rules.forEach((r, i) => {
    h += `<div class="rule-card">
      <div class="rule-top">
        <label class="check-row"><input type="checkbox" data-rule="${i}" data-f="en" ${r.en ? 'checked' : ''} ${S.editMode ? '' : 'disabled'}> Правило ${i + 1} включено</label>
      </div>
      <div class="rule-grid">
        <label class="field"><span>Датчик</span><select data-rule="${i}" data-f="sen" ${S.editMode ? '' : 'disabled'}>${ruleSensorOptions(r)}</select></label>
        <label class="field"><span>Условие</span><select data-rule="${i}" data-f="dir" ${S.editMode ? '' : 'disabled'}>
          <option value="0" ${r.dir === 0 ? 'selected' : ''}>ниже порога</option>
          <option value="1" ${r.dir === 1 ? 'selected' : ''}>выше порога</option>
        </select></label>
        <label class="field"><span>Порог</span><input type="number" step="0.1" data-rule="${i}" data-f="thr" value="${Number(r.thr)}" ${S.editMode ? '' : 'disabled'}></label>
        <label class="field"><span>Гистерезис</span><input type="number" step="0.1" min="0" data-rule="${i}" data-f="hys" value="${Number(r.hys)}" ${S.editMode ? '' : 'disabled'}></label>
        <label class="field"><span>Устройство</span><select data-rule="${i}" data-f="act" ${S.editMode ? '' : 'disabled'}>${ruleDeviceOptions(r)}</select></label>
        <label class="field"><span>Действие</span><select data-rule="${i}" data-f="actOn" ${S.editMode ? '' : 'disabled'}>
          <option value="1" ${r.actOn !== 0 ? 'selected' : ''}>включить</option>
          <option value="0" ${r.actOn === 0 ? 'selected' : ''}>выключить</option>
        </select></label>
      </div>
    </div>`;
  });
  h += `<div class="rules-foot">${S.editMode ? '<button class="btn primary" type="submit">Сохранить правила</button>' : ''}<span class="hint">Правила хранятся на плате и работают, даже когда программа закрыта.</span></div></form>`;
  return h;
}

/* ================= обновление живых значений ================= */

function refreshLive() {
  if (!S.connected || !S.config) return;
  const st = S.status || {};

  // плитки
  $$('.tile[data-tile]').forEach((el) => {
    const d = devBySlot(Number(el.dataset.tile));
    if (!d) return;
    const l = liveDev(d.slot);
    const relay = !!(l && (l.s === 0 || l.s === 1));
    const on = relay && l.s === 1;
    el.classList.toggle('is-relay', relay);
    el.classList.toggle('is-on', on);
    const body = el.querySelector('.tile-body');
    if (body) body.outerHTML = tileBodyHtml(d);
  });

  // погодная панель
  const setText = (id, text) => {
    const el = document.getElementById(id);
    if (el && el.textContent !== text) el.textContent = text;
  };
  setText('heroClock', st.hm || '--:--:--');
  setText('heroDate', st.dt || '');
  const wxOk = Number.isFinite(Number(st.hum)) && Number(st.hum) >= 0;
  setText('heroTemp', wxOk ? `${st.temp}°` : '--');
  setText('heroHum', wxOk ? `${st.hum}%` : '--');
  setText('heroWind', wxOk ? String(st.wind) : '--');
  setText('heroGh', st.gh && st.gh !== '--' ? `${st.gh}°` : '--');
  setText('heroGhLbl', st.gal === 1 ? 'Теплица: ХОЛОД!' : st.gal === 2 ? 'Теплица: ЖАРА!' : 'Теплица');
  const ghCard = document.getElementById('heroGhCard');
  if (ghCard) ghCard.classList.toggle('alarm', !!st.gal);
  const sdKnownLive = typeof st.sd !== 'undefined';
  const sdOkLive = !!st.sd;
  setText('heroSd', sdOkLive ? `${Number(st.sdFree) || 0} МБ` : '--');
  setText(
    'heroSdLbl',
    sdOkLive ? `SD-карта, всего ${Number(st.sdTotal) || 0} МБ` : sdKnownLive ? 'SD-карта не вставлена' : 'SD-карта',
  );
  (S.config.sensors || []).forEach((s) => {
    if (!s.name) return;
    const sv = st.sen && st.sen[s.slot];
    setText('heroSen' + s.slot, sv && sv.v ? `${sv.v}${sv.u || ''}` : '--');
    setText('senVal' + s.slot, s.name && sv && sv.v ? `${sv.v}${sv.u || ''}` : '--');
  });

  renderPills();
  renderSideStatus();
  refreshHomeSummary();
}

function refreshHomeSummary() {
  if (!S.connected || !S.config || S.view !== 'panel') return;
  const c = S.config;
  const devs = c.devices || [];
  const relays = devs.filter((d) => {
    const l = liveDev(d.slot);
    return !!(l && (l.s === 0 || l.s === 1));
  });
  const onCount = relays.filter((d) => {
    const l = liveDev(d.slot);
    return !!(l && l.s === 1);
  }).length;
  const el = document.getElementById('homeOnCount');
  if (el) el.textContent = String(onCount);
  const totalEl = document.getElementById('homeRelayTotal');
  if (totalEl) totalEl.textContent = String(relays.length);
}

/* ================= подключение и опрос ================= */

async function poll() {
  if (pollBusy || !S.connected || S.finding) return;
  pollBusy = true;
  try {
    const st = await api('status');
    S.status = st;
    S.failCount = 0;
    refreshLive();
    maybeNotifyAlarm();
  } catch {
    S.failCount++;
    if (S.failCount >= 2) onLost();
  } finally {
    pollBusy = false;
  }
}

function onLost() {
  if (!S.connected) return;
  const prevIp = S.ip || S.savedIp || S.manualIp || '';
  S.connected = false;
  S.config = null;
  S.finding = false;
  S.searched = false;
  if (prevIp) {
    if (!S.manualIp) S.manualIp = prevIp;
    if (!S.savedIp) S.savedIp = prevIp;
  }
  render();
  toast('Связь с платой потеряна. Панель подключения остаётся открытой.');
  maybeNotifyAlarm();
  clearTimeout(retryTimer);
  retryTimer = setTimeout(() => {
    if (!S.connected) {
      if (S.manualIpFocused) {
        retryTimer = setTimeout(() => { if (!S.connected) doFind(true); }, 5000);
      } else {
        doFind(true);
      }
    }
  }, 8000);
}

function currentAlarm() {
  if (!S.connected) return 'Плата не подключена';
  const st = S.status || {};
  if (st.lost) return 'Плата потеряла Wi-Fi';
  if (st.gal === 1) return 'Теплица: ХОЛОД!';
  if (st.gal === 2) return 'Теплица: ЖАРА!';
  return '';
}

function maybeNotifyAlarm() {
  const alarm = currentAlarm();
  if (alarm && alarm !== S.lastAlarm) {
    S.lastAlarm = alarm;
    try { window.espApi && window.espApi.notify && window.espApi.notify({ title: 'Умный дом', body: alarm }); } catch { /* ignore */ }
  }
  if (!alarm) S.lastAlarm = null;
}

async function loadConfig() {
  const c = await api('config');
  S.config = c;
  if (S.selectedRoom !== 'all' && S.selectedRoom !== 'none') {
    const r = c.rooms.find((x) => String(x.slot) === S.selectedRoom);
    if (!r || !r.name) S.selectedRoom = 'all';
  }
  render();
}

async function reloadAfterChange() {
  try {
    await loadConfig();
  } catch (e) {
    toast(e.message);
    onLost();
  }
}

async function doFind(auto = false) {
  if (S.finding) return;
  clearTimeout(retryTimer);
  retryTimer = null;
  S.finding = true;
  S.searched = false;
  S.scanInfo = null;
  S.lastError = null;
  render();

  let found = false;
  try {
    const r = await api('find');
    S.savedIp = r.savedIp || S.savedIp || '';
    if (r.found) {
      found = true;
      S.ip = r.ip;
      S.status = r.status;
      S.connected = true;
      S.failCount = 0;
      await loadConfig();
      if (!auto) toast('Плата найдена: ' + r.ip, 'ok');
    } else {
      S.connected = false;
      S.ip = '';
      S.config = null;
    }
  } catch (e) {
    S.connected = false;
    S.config = null;
    S.lastError = e.message;
  }
  S.finding = false;
  S.searched = true;
  render();
  if (!found) {
    retryTimer = setTimeout(() => {
      if (!S.connected) {
        if (S.manualIpFocused) {
          retryTimer = setTimeout(() => { if (!S.connected) doFind(true); }, 5000);
        } else {
          doFind(true);
        }
      }
    }, 15000);
  }
}

async function connectManual(ip) {
  const addr = String(ip || '').trim();
  if (!addr) {
    toast('Введите IP-адрес платы');
    return false;
  }
  S.manualIp = addr;
  try {
    const r = await api('connect', addr);
    S.ip = r.ip;
    S.status = r.status;
    S.connected = true;
    S.failCount = 0;
    S.finding = false;
    S.searched = true;
    clearTimeout(retryTimer);
    await loadConfig();
    await poll();
    toast('Подключено к плате ' + r.ip, 'ok');
    return true;
  } catch (e) {
    toast(e.message);
    return false;
  }
}

/* ================= перезагрузка платы ================= */

function showBusy(title, text) {
  $('#busyRoot').innerHTML = `<div class="busy-overlay"><div class="busy-card">
    <div class="spinner"></div><h3>${esc(title)}</h3><p>${esc(text)}</p>
  </div></div>`;
}

function hideBusy() {
  $('#busyRoot').innerHTML = '';
}

async function recoverAfterReboot() {
  try {
    S.status = await api('status');
    S.connected = true;
    await loadConfig();
    return true;
  } catch {
    onLost();
    return false;
  }
}

async function withReboot(title, text, fn) {
  showBusy(title, text);
  let ok = false;
  try {
    await fn();
    await loadConfig();
    await poll();
    ok = true;
  } catch (e) {
    toast(e.message);
    await recoverAfterReboot();
  } finally {
    hideBusy();
  }
  return ok;
}

/* ================= модальные окна ================= */

function openModal(html, onMount, wide = false) {
  const root = $('#modalRoot');
  root.innerHTML = `<div class="modal-overlay"><div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div></div>`;
  const overlay = $('.modal-overlay', root);
  const modal = $('.modal', root);
  overlay.addEventListener('mousedown', (e) => {
    if (e.target === overlay) closeModal();
  });
  modal.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) closeModal();
  });
  modal.addEventListener('click', (e) => {
    const b = e.target.closest('[data-icon]');
    if (!b) return;
    const grid = b.closest('.icon-grid');
    if (!grid) return;
    grid.dataset.value = b.dataset.icon;
    $$('button', grid).forEach((x) => x.classList.toggle('sel', x === b));
  });
  if (onMount) onMount(modal);
  const first = modal.querySelector('input:not([type=checkbox]):not([type=hidden]):not([type=range]), select, textarea');
  if (first) setTimeout(() => { try { first.focus(); } catch { /* ignore */ } }, 40);
}

function closeModal() {
  $('#modalRoot').innerHTML = '';
}

/* ---------- плитка ---------- */

function openDeviceModal(slot) {
  const c = S.config;
  if (!c) return;
  const existing = slot !== null && slot !== undefined ? devBySlot(slot) : null;
  const presetRoom = S.selectedRoom !== 'all' && S.selectedRoom !== 'none' && roomNameOf(Number(S.selectedRoom)) ? Number(S.selectedRoom) : -1;
  const d = existing
    ? { ...existing, src: existing.src ?? 0, link: existing.link ?? -1 }
    : { slot: null, label: '', topic: '', cmd: '', pay: '1|0', icon: 0, show: true, room: presetRoom, src: 0, link: -1 };

  const roomOpts = `<option value="-1" ${d.room < 0 ? 'selected' : ''}>— без комнаты —</option>` +
    namedRooms().map((r) => `<option value="${r.slot}" ${d.room === r.slot ? 'selected' : ''}>${esc(r.name)}</option>`).join('');

  const html = `
  <div class="modal-head">
    <h3>${existing ? 'Изменить плитку' : 'Новая плитка'}</h3>
    <button class="icon-btn" type="button" data-close title="Закрыть">✕</button>
  </div>
  <form class="modal-body" id="devForm" autocomplete="off">
    <div class="field"><span>Иконка</span>${iconPickerHtml(d.icon)}</div>
    <label class="field"><span>Название</span>
      <input id="fLabel" maxlength="40" required placeholder="Например, Свет в кухне" value="${esc(d.label)}">
    </label>
    <label class="field"><span>Источник плитки</span>
      <select id="fSrc">
        <option value="0" ${Number(d.src) === 0 ? 'selected' : ''}>MQTT (брокер)</option>
        <option value="1" ${Number(d.src) === 1 ? 'selected' : ''}>ESP-NOW датчик</option>
        <option value="2" ${Number(d.src) === 2 ? 'selected' : ''}>ESP-NOW реле</option>
      </select>
    </label>
    <div id="mqttFields">
      <label class="field"><span>Топик состояния (откуда плата читает значение)</span>
        <input id="fTopic" placeholder="например, home/kitchen/light/status" value="${esc(d.topic)}">
      </label>
      <label class="field"><span>Топик команды (можно пусто)</span>
        <input id="fCmd" placeholder="пусто — плата сама возьмёт …/Set" value="${esc(d.cmd)}">
      </label>
      <label class="field"><span>Команды ВКЛ|ВЫКЛ, например 1|0 или ON|OFF</span>
        <input id="fPay" placeholder="1|0" value="${esc(d.pay || '1|0')}">
      </label>
    </div>
    <div id="espSensorField" style="display:none">
      <label class="field"><span>Слот ESP-NOW датчика</span>
        <select id="fEspSlot">
          <option value="-1" ${Number(d.link) < 0 ? 'selected' : ''}>— не выбран —</option>
          ${(c.espnow.slots || []).map((s) => `<option value="${s.slot}" ${Number(d.link) === s.slot ? 'selected' : ''}>${esc(s.name || 'Слот ' + (s.slot + 1))}${s.node >= 0 ? ' (узел ' + s.node + ')' : ''}</option>`).join('')}
        </select>
      </label>
    </div>
    <div id="espRelayField" style="display:none">
      <label class="field"><span>Слот ESP-NOW реле</span>
        <select id="fRlySlot">
          <option value="-1" ${Number(d.link) < 0 ? 'selected' : ''}>— не выбран —</option>
          ${(c.espnow.relays || []).map((s) => `<option value="${s.slot}" ${Number(d.link) === s.slot ? 'selected' : ''}>${esc(s.name || 'Реле ' + (s.slot + 1))}${s.node >= 0 ? ' (узел ' + s.node + ')' : ''}</option>`).join('')}
        </select>
      </label>
    </div>
    <div class="row2">
      <label class="field"><span>Комната</span>
        <select id="fRoom">${roomOpts}</select>
      </label>
      <div class="field"><span>Экран платы</span>
        <label class="check-row" style="padding:8px 0"><input type="checkbox" id="fShow" ${d.show ? 'checked' : ''}> Показывать на экране</label>
      </div>
    </div>
    <p class="hint">Если значение в топике — <b>1/0, on/off, true/false</b>, плитка станет переключателем реле. Любое другое значение (число, текст) плитка покажет как датчик. На дисплее платы помещается до 9 плиток с галочкой «Показывать на экране».</p>
    <div class="modal-foot">
      ${existing ? '<button type="button" class="btn danger ghost" id="devDelete">Удалить</button>' : ''}
      <span class="spacer"></span>
      <button type="button" class="btn ghost" data-close>Отмена</button>
      <button type="submit" class="btn primary">${existing ? 'Сохранить' : 'Создать'}</button>
    </div>
  </form>`;

  openModal(html, (modal) => {
    const toggleSrc = () => {
      const v = Number($('#fSrc', modal).value);
      $('#mqttFields', modal).style.display = v === 0 ? '' : 'none';
      $('#espSensorField', modal).style.display = v === 1 ? '' : 'none';
      $('#espRelayField', modal).style.display = v === 2 ? '' : 'none';
      const topicInp = $('#fTopic', modal);
      if (topicInp) topicInp.required = v === 0;
    };
    $('#fSrc', modal).addEventListener('change', toggleSrc);
    toggleSrc();

    $('#devForm', modal).addEventListener('submit', async (e) => {
      e.preventDefault();
      const src = Number($('#fSrc', modal).value);
      let link = -1;
      if (src === 1) link = Number($('#fEspSlot', modal).value);
      else if (src === 2) link = Number($('#fRlySlot', modal).value);
      const payload = {
        slot: existing ? existing.slot : null,
        label: $('#fLabel', modal).value.trim(),
        topic: src === 0 ? $('#fTopic', modal).value.trim() : '',
        cmd: src === 0 ? $('#fCmd', modal).value.trim() : '',
        pay: src === 0 ? ($('#fPay', modal).value.trim() || '1|0') : '1|0',
        icon: Number($('.icon-grid', modal).dataset.value) || 0,
        show: $('#fShow', modal).checked,
        room: Number($('#fRoom', modal).value),
        src,
        link,
      };
      if (!payload.label) return toast('Введите название плитки');
      if (src === 0 && !payload.topic) return toast('Введите топик состояния');
      if ((src === 1 || src === 2) && !(link >= 0)) return toast('Выберите слот ESP-NOW');
      try {
        await api('saveDevice', payload);
        closeModal();
        await reloadAfterChange();
        toast(existing ? 'Плитка сохранена' : 'Плитка создана', 'ok');
      } catch (err) {
        toast(err.message);
      }
    });
    const del = $('#devDelete', modal);
    if (del) {
      del.addEventListener('click', async () => {
        if (!confirm(`Удалить плитку «${existing.label || 'Без названия'}» с платы?`)) return;
        try {
          await api('deleteDevice', existing.slot);
          closeModal();
          await reloadAfterChange();
          toast('Плитка удалена', 'ok');
        } catch (err) {
          toast(err.message);
        }
      });
    }
  });
}

/* ---------- комната ---------- */

function openRoomModal(slot) {
  const c = S.config;
  if (!c) return;
  const existing = slot !== null && slot !== undefined ? c.rooms.find((r) => r.slot === slot) : null;
  const r = existing ? { ...existing } : { slot: null, name: '' };
  const n = existing ? c.devices.filter((d) => deviceRoom(d) === r.slot).length : 0;

  const html = `
  <div class="modal-head">
    <h3>${existing ? 'Изменить комнату' : 'Новая комната'}</h3>
    <button class="icon-btn" type="button" data-close title="Закрыть">✕</button>
  </div>
  <form class="modal-body" id="roomForm" autocomplete="off">
    <label class="field"><span>Название комнаты</span>
      <input id="rName" maxlength="40" required placeholder="Например, Спальня" value="${esc(r.name)}">
    </label>
    <p class="hint">Порядок комнат меняется перетаскиванием в списке слева. Плитки перетаскиваются между комнатами на панели. Комнат на плате может быть до 8.</p>
    <div class="modal-foot">
      ${existing ? '<button type="button" class="btn danger ghost" id="roomDelete">Удалить комнату</button>' : ''}
      <span class="spacer"></span>
      <button type="button" class="btn ghost" data-close>Отмена</button>
      <button type="submit" class="btn primary">${existing ? 'Сохранить' : 'Создать'}</button>
    </div>
  </form>`;

  openModal(html, (modal) => {
    $('#roomForm', modal).addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = $('#rName', modal).value.trim();
      if (!name) return toast('Введите название комнаты');
      try {
        await api('saveRoom', { slot: existing ? existing.slot : null, name });
        closeModal();
        await reloadAfterChange();
        toast(existing ? 'Комната сохранена' : 'Комната создана', 'ok');
      } catch (err) {
        toast(err.message);
      }
    });
    const del = $('#roomDelete', modal);
    if (del) {
      del.addEventListener('click', async () => {
        const msg = n
          ? `Удалить комнату «${r.name}»? Плитки (${n}) перейдут в «Без комнаты».`
          : `Удалить комнату «${r.name}»?`;
        if (!confirm(msg)) return;
        try {
          await api('deleteRoom', existing.slot);
          if (S.selectedRoom === String(existing.slot)) S.selectedRoom = 'all';
          closeModal();
          await reloadAfterChange();
          toast('Комната удалена', 'ok');
        } catch (err) {
          toast(err.message);
        }
      });
    }
  });
}

/* ---------- крупный датчик ---------- */

function openSensorModal(slot) {
  const c = S.config;
  if (!c) return;
  const existing = c.sensors.find((s) => s.slot === slot) || { slot, name: '', topic: '', unit: '' };
  const s = { ...existing };

  const html = `
  <div class="modal-head">
    <h3>Крупный датчик ${slot + 1}</h3>
    <button class="icon-btn" type="button" data-close title="Закрыть">✕</button>
  </div>
  <form class="modal-body" id="senForm" autocomplete="off">
    <label class="field"><span>Название на экране</span>
      <input id="sName" maxlength="30" placeholder="Например, Влажность" value="${esc(s.name)}">
    </label>
    <label class="field"><span>Топик состояния (MQTT)</span>
      <input id="sTopic" placeholder="например, esp/soil/hum" value="${esc(s.topic)}">
    </label>
    <label class="field"><span>Единица измерения</span>
      <input id="sUnit" maxlength="8" placeholder="°C, %, Вт" value="${esc(s.unit)}">
    </label>
    <p class="hint">Крупная плитка показывается на дисплее платы. Значение приходит по MQTT-топику. Пустое название убирает плитку с экрана.</p>
    <div class="modal-foot">
      ${s.name ? '<button type="button" class="btn danger ghost" id="senDelete">Убрать</button>' : ''}
      <span class="spacer"></span>
      <button type="button" class="btn ghost" data-close>Отмена</button>
      <button type="submit" class="btn primary">Сохранить</button>
    </div>
  </form>`;

  openModal(html, (modal) => {
    $('#senForm', modal).addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        slot,
        name: $('#sName', modal).value.trim(),
        topic: $('#sTopic', modal).value.trim(),
        unit: $('#sUnit', modal).value.trim(),
      };
      if (payload.name && !payload.topic) return toast('Введите топик состояния');
      try {
        await api('saveSensor', payload);
        closeModal();
        await reloadAfterChange();
        toast('Датчик сохранён', 'ok');
      } catch (err) {
        toast(err.message);
      }
    });
    const del = $('#senDelete', modal);
    if (del) {
      del.addEventListener('click', async () => {
        if (!confirm(`Убрать датчик «${s.name}» с экрана платы?`)) return;
        try {
          await api('saveSensor', { slot, name: '', topic: '', unit: '' });
          closeModal();
          await reloadAfterChange();
          toast('Датчик убран', 'ok');
        } catch (err) {
          toast(err.message);
        }
      });
    }
  });
}

/* ---------- ESP-NOW ---------- */

async function saveEspNow(slots, enabled) {
  return withReboot(
    'Плата перезагружается…',
    'Настройки ESP-NOW сохраняются. Это займёт до 20 секунд.',
    async () => {
      await api('saveEspNow', {
        enabled: !!enabled,
        slots: slots.map((s) => ({ name: s.name || '', node: s.node === '' || s.node === undefined || s.node === null ? -1 : Number(s.node), metric: Number(s.metric) === 2 ? 2 : 1 })),
      });
    },
  );
}

function openEspNowModal(slot) {
  const c = S.config;
  if (!c) return;
  const existing = c.espnow.slots.find((s) => s.slot === slot) || { slot, name: '', node: -1, metric: 1 };
  const s = { ...existing };

  const html = `
  <div class="modal-head">
    <h3>ESP-NOW датчик, слот ${slot + 1}</h3>
    <button class="icon-btn" type="button" data-close title="Закрыть">✕</button>
  </div>
  <form class="modal-body" id="espForm" autocomplete="off">
    <label class="field"><span>Название</span>
      <input id="eName" maxlength="24" placeholder="Например, Теплица" value="${esc(s.name)}">
    </label>
    <div class="row2">
      <label class="field"><span>Номер узла (0–255)</span>
        <input id="eNode" type="number" min="0" max="255" step="1" placeholder="пусто — не используется" value="${s.node >= 0 ? s.node : ''}">
      </label>
      <label class="field"><span>Что измеряет</span>
        <select id="eMetric">
          <option value="1" ${s.metric !== 2 ? 'selected' : ''}>температура, °C</option>
          <option value="2" ${s.metric === 2 ? 'selected' : ''}>влажность, %</option>
        </select>
      </label>
    </div>
    <p class="hint">Номер узла и вид измерения задаются в прошивке ESP32-датчика. Датчик передаёт показания прямо на плату по радио (ESP-NOW) — роутер и интернет не нужны. Канал Wi-Fi датчика должен совпадать с каналом роутера. Сохранение перезагрузит плату.</p>
    <div class="modal-foot">
      ${s.name || s.node >= 0 ? '<button type="button" class="btn danger ghost" id="espDelete">Убрать слот</button>' : ''}
      <span class="spacer"></span>
      <button type="button" class="btn ghost" data-close>Отмена</button>
      <button type="submit" class="btn primary">Сохранить</button>
    </div>
  </form>`;

  openModal(html, (modal) => {
    $('#espForm', modal).addEventListener('submit', async (e) => {
      e.preventDefault();
      const raw = $('#eNode', modal).value.trim();
      let node = -1;
      if (raw !== '') {
        node = Number(raw);
        if (!Number.isInteger(node) || node < 0 || node > 255) return toast('Номер узла — целое число от 0 до 255');
      }
      const name = $('#eName', modal).value.trim();
      const metric = Number($('#eMetric', modal).value) === 2 ? 2 : 1;
      const slots = c.espnow.slots.map((x) => ({ slot: x.slot, name: x.name, node: x.node, metric: x.metric }));
      slots[slot] = { slot, name, node, metric };
      closeModal();
      const ok = await saveEspNow(slots, c.espnow.on);
      if (ok) toast('Настройки ESP-NOW сохранены', 'ok');
    });
    const del = $('#espDelete', modal);
    if (del) {
      del.addEventListener('click', async () => {
        if (!confirm(`Убрать ESP-NOW датчик «${s.name || 'слот ' + (slot + 1)}»?`)) return;
        const slots = c.espnow.slots.map((x) => ({ slot: x.slot, name: x.name, node: x.node, metric: x.metric }));
        slots[slot] = { slot, name: '', node: -1, metric: 1 };
        closeModal();
        const ok = await saveEspNow(slots, c.espnow.on);
        if (ok) toast('Слот ESP-NOW очищен', 'ok');
      });
    }
  });
}

/* ---------- ESP-NOW реле ---------- */

async function saveRelays(slots) {
  return withReboot(
    'Плата перезагружается…',
    'Настройки ESP-NOW реле сохраняются. Это займёт до 20 секунд.',
    async () => {
      await api('saveRelays', {
        slots: slots.map((s) => ({
          slot: s.slot,
          name: s.name || '',
          node: s.node === '' || s.node === undefined || s.node === null ? -1 : Number(s.node),
          idx: Number(s.idx) === 1 ? 1 : 0,
          gate: !!s.gate,
          thermEn: !!s.thermEn,
          thermInv: !!s.thermInv,
          thermThr: Number(s.thermThr) || 0,
          thermHys: Number(s.thermHys) || 0.5,
        })),
      });
    },
  );
}

function openRelayModal(slot) {
  const c = S.config;
  if (!c) return;
  const existing = (c.espnow.relays || []).find((s) => s.slot === slot) || { slot, name: '', node: -1, idx: 0, gate: false, thermEn: false, thermInv: false, thermThr: 0, thermHys: 0.5 };
  const r = { ...existing };

  const html = `
  <div class="modal-head">
    <h3>ESP-NOW реле, слот ${slot + 1}</h3>
    <button class="icon-btn" type="button" data-close title="Закрыть">✕</button>
  </div>
  <form class="modal-body" id="rlyForm" autocomplete="off">
    <label class="field"><span>Название</span>
      <input id="rName" maxlength="24" placeholder="Например, Ворота 1" value="${esc(r.name)}">
    </label>
    <div class="row2">
      <label class="field"><span>Номер узла (0–255)</span>
        <input id="rNode" type="number" min="0" max="255" step="1" placeholder="пусто — не используется" value="${r.node >= 0 ? r.node : ''}">
      </label>
      <label class="field"><span>Выход на узле</span>
        <select id="rIdx">
          <option value="0" ${r.idx !== 1 ? 'selected' : ''}>выход 1</option>
          <option value="1" ${r.idx === 1 ? 'selected' : ''}>выход 2</option>
        </select>
      </label>
    </div>
    <label class="check-row"><input type="checkbox" id="rGate" ${r.gate ? 'checked' : ''}> Это ворота (открыть/закрыть/стоп)</label>
    <div id="rTherm" style="${r.gate ? 'display:none' : ''}">
      <label class="check-row"><input type="checkbox" id="rThEn" ${r.thermEn ? 'checked' : ''}> Термостат по датчику</label>
      <div class="row2">
        <label class="field"><span>Режим</span>
          <select id="rThInv">
            <option value="0" ${!r.thermInv ? 'selected' : ''}>нагрев (вкл при холоде)</option>
            <option value="1" ${r.thermInv ? 'selected' : ''}>охлаждение (вкл при жаре)</option>
          </select>
        </label>
        <label class="field"><span>Порог, °C</span>
          <input id="rThThr" type="number" step="0.1" value="${Number(r.thermThr)}">
        </label>
      </div>
      <label class="field"><span>Гистерезис, °C</span>
        <input id="rThHys" type="number" step="0.1" min="0" value="${Number(r.thermHys)}">
      </label>
    </div>
    <p class="hint">Номер узла и выход задаются в прошивке ESP32-реле. Сохранение перезагрузит плату.</p>
    <div class="modal-foot">
      ${r.name || r.node >= 0 ? '<button type="button" class="btn danger ghost" id="rlyDelete">Убрать слот</button>' : ''}
      <span class="spacer"></span>
      <button type="button" class="btn ghost" data-close>Отмена</button>
      <button type="submit" class="btn primary">Сохранить</button>
    </div>
  </form>`;

  openModal(html, (modal) => {
    const gateCb = $('#rGate', modal);
    const therm = $('#rTherm', modal);
    gateCb.addEventListener('change', () => { therm.style.display = gateCb.checked ? 'none' : ''; });

    $('#rlyForm', modal).addEventListener('submit', async (e) => {
      e.preventDefault();
      const raw = $('#rNode', modal).value.trim();
      let node = -1;
      if (raw !== '') {
        node = Number(raw);
        if (!Number.isInteger(node) || node < 0 || node > 255) return toast('Номер узла — целое число от 0 до 255');
      }
      const name = $('#rName', modal).value.trim();
      const idx = Number($('#rIdx', modal).value) === 1 ? 1 : 0;
      const gate = $('#rGate', modal).checked;
      const thermEn = $('#rThEn', modal).checked;
      const thermInv = $('#rThInv', modal).value === '1';
      const thermThr = Number($('#rThThr', modal).value) || 0;
      const thermHys = Number($('#rThHys', modal).value) || 0.5;
      const slots = (c.espnow.relays || []).map((x) => ({ slot: x.slot, name: x.name, node: x.node, idx: x.idx, gate: x.gate, thermEn: x.thermEn, thermInv: x.thermInv, thermThr: x.thermThr, thermHys: x.thermHys }));
      slots[slot] = { slot, name, node, idx, gate, thermEn, thermInv, thermThr, thermHys };
      closeModal();
      const ok = await saveRelays(slots);
      if (ok) toast('Настройки ESP-NOW реле сохранены', 'ok');
    });
    const del = $('#rlyDelete', modal);
    if (del) {
      del.addEventListener('click', async () => {
        if (!confirm(`Убрать ESP-NOW реле «${r.name || 'слот ' + (slot + 1)}»?`)) return;
        const slots = (c.espnow.relays || []).map((x) => ({ slot: x.slot, name: x.name, node: x.node, idx: x.idx, gate: x.gate, thermEn: x.thermEn, thermInv: x.thermInv, thermThr: x.thermThr, thermHys: x.thermHys }));
        slots[slot] = { slot, name: '', node: -1, idx: 0, gate: false, thermEn: false, thermInv: false, thermThr: 0, thermHys: 0.5 };
        closeModal();
        const ok = await saveRelays(slots);
        if (ok) toast('Слот ESP-NOW реле очищен', 'ok');
      });
    }
  });
}

/* ---------- сценарий ---------- */

function openSceneModal(slot) {
  const c = S.config;
  if (!c) return;
  const existing = c.scenes.find((s) => s.slot === slot) || {
    slot, name: '', cmds: '', off: '', start: '', stop: '', dur: 0, wday: 127, condT: '', condV: '', condCmp: 0, icon: 0, enabled: true,
  };
  const s = { ...existing };
  const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
  const tval = (v) => (/^\d{2}:\d{2}/.test(v || '') ? v.slice(0, 5) : '');
  const days = WD.map((w, k) => `<label class="day-chip"><input type="checkbox" data-day="${k}" ${(s.wday === 0 || s.wday & (1 << k)) ? 'checked' : ''}>${w}</label>`).join('');

  const html = `
  <div class="modal-head">
    <h3>Сценарий ${slot + 1}</h3>
    <button class="icon-btn" type="button" data-close title="Закрыть">✕</button>
  </div>
  <form class="modal-body" id="scenForm" autocomplete="off">
    <label class="field"><span>Название</span>
      <input id="scName" maxlength="30" placeholder="Например, Утро" value="${esc(s.name)}">
    </label>
    <div class="field"><span>Иконка</span>${iconPickerHtml(s.icon)}</div>
    <label class="field"><span>Команды включения (топик=значение, каждая с новой строки)</span>
      <textarea id="scCmds" rows="3" placeholder="home/kitchen/light/set=ON">${esc(s.cmds)}</textarea>
    </label>
    <label class="field"><span>Команды отключения (можно пусто)</span>
      <textarea id="scOff" rows="2" placeholder="home/kitchen/light/set=OFF">${esc(s.off)}</textarea>
    </label>
    <div class="field"><span>Дни недели (ничего не отмечено — каждый день)</span><div class="days">${days}</div></div>
    <div class="row3">
      <label class="field"><span>Старт</span><input id="scStart" type="time" value="${esc(tval(s.start))}"></label>
      <label class="field"><span>Остановка</span><input id="scStop" type="time" value="${esc(tval(s.stop))}"></label>
      <label class="field"><span>Или длительность, мин</span><input id="scDur" type="number" min="0" max="1439" value="${Number(s.dur) || 0}"></label>
    </div>
    <div class="row3">
      <label class="field"><span>Условие: топик датчика</span><input id="scCondT" placeholder="пусто — без условия" value="${esc(s.condT)}"></label>
      <label class="field"><span>Сравнение</span>
        <select id="scCondCmp">
          <option value="0" ${s.condCmp === 0 ? 'selected' : ''}>= равно</option>
          <option value="1" ${s.condCmp === 1 ? 'selected' : ''}>&lt; меньше</option>
          <option value="2" ${s.condCmp === 2 ? 'selected' : ''}>&gt; больше</option>
        </select>
      </label>
      <label class="field"><span>Значение</span><input id="scCondV" placeholder="например, 25" value="${esc(s.condV)}"></label>
    </div>
    <p class="hint">Команды уходят через MQTT-брокер платы. Сценарий с условием срабатывает, когда значение в топике подходит под сравнение, и отключается, когда перестаёт подходить (если заданы команды отключения).</p>
    <div class="modal-foot">
      ${s.name || s.cmds ? '<button type="button" class="btn danger ghost" id="scClear">Очистить</button>' : ''}
      <span class="spacer"></span>
      <button type="button" class="btn ghost" data-close>Отмена</button>
      <button type="submit" class="btn primary">Сохранить</button>
    </div>
  </form>`;

  openModal(html, (modal) => {
    $('#scenForm', modal).addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = $('#scName', modal).value.trim();
      const cmds = $('#scCmds', modal).value.trim();
      if (!name) return toast('Введите название сценария');
      if (!cmds && !$('#scCondT', modal).value.trim()) return toast('Добавьте команды или условие');
      let wday = 0;
      $$('[data-day]', modal).forEach((cb) => {
        if (cb.checked) wday |= 1 << Number(cb.dataset.day);
      });
      const payload = {
        slot,
        name,
        cmds,
        off: $('#scOff', modal).value.trim(),
        start: $('#scStart', modal).value.trim(),
        stop: $('#scStop', modal).value.trim(),
        dur: Math.max(0, Math.min(1439, Number($('#scDur', modal).value) || 0)),
        wday,
        condT: $('#scCondT', modal).value.trim(),
        condV: $('#scCondV', modal).value.trim(),
        condCmp: Number($('#scCondCmp', modal).value) || 0,
        icon: Number($('.icon-grid', modal).dataset.value) || 0,
        enabled: s.enabled,
      };
      try {
        await api('saveScene', payload);
        closeModal();
        await reloadAfterChange();
        toast('Сценарий сохранён', 'ok');
      } catch (err) {
        toast(err.message);
      }
    });
    const clr = $('#scClear', modal);
    if (clr) {
      clr.addEventListener('click', async () => {
        if (!confirm(`Очистить сценарий «${s.name || 'Сценарий ' + (slot + 1)}»?`)) return;
        try {
          await api('saveScene', {
            slot, name: '', cmds: '', off: '', start: '', stop: '', dur: 0, wday: 0, condT: '', condV: '', condCmp: 0, icon: 0, enabled: false,
          });
          closeModal();
          await reloadAfterChange();
          toast('Сценарий очищен', 'ok');
        } catch (err) {
          toast(err.message);
        }
      });
    }
  });
}

/* ---------- настройки плитки: таймер и правила ---------- */

function ruleBlank() {
  return { en: false, sen: 0, dir: 0, thr: 0, hys: 0, act: -1, actOn: 1 };
}

function ruleIsBlank(r) {
  return !r.en && (r.act === -1 || r.act === undefined || r.act === null);
}

function allRulesArray() {
  const src = (S.config && S.config.rules) || [];
  const out = [];
  for (let i = 0; i < 8; i++) {
    const r = src.find((x) => Number(x.slot) === i) || src[i] || {};
    out.push({
      en: !!r.en,
      sen: Number(r.sen) || 0,
      dir: Number(r.dir) === 1 ? 1 : 0,
      thr: Number(r.thr) || 0,
      hys: Number(r.hys) || 0,
      act: r.act === undefined || r.act === null ? -1 : Number(r.act),
      actOn: Number(r.actOn) === 0 ? 0 : 1,
    });
  }
  return out;
}

function deviceRuleMatch(d) {
  const c = S.config;
  const src = Number(d.src) || 0;
  let devKey = null;
  const senKeys = [];
  if (src === 0) {
    devKey = d.slot;
    (c.sensors || []).forEach((s) => {
      if (s.topic && d.topic && s.topic === d.topic) senKeys.push(Number(s.slot));
    });
  } else if (src === 2 && Number(d.link) >= 0) {
    devKey = 200 + Number(d.link);
  } else if (src === 1 && Number(d.link) >= 0) {
    senKeys.push(100 + Number(d.link));
  }
  const idx = [];
  (c.rules || []).forEach((r, i) => {
    const actMatch = devKey !== null && Number(r.act) === devKey;
    const senMatch = senKeys.includes(Number(r.sen));
    if (actMatch || senMatch) idx.push(i);
  });
  return { idx, devKey };
}

function ruleFieldsHtml(i, r, opts = {}) {
  const pre = 'r' + i;
  const a = (f, extra = '') => `id="${pre}-${f}" data-rulepart="${i}" data-f="${f}"${extra}`;
  return `<div class="rule-card" data-rule-card="${i}">
    <div class="rule-top">
      <label class="check-row"><input type="checkbox" ${a('en')} ${r.en ? 'checked' : ''}> ${opts.title || 'Правило ' + (i + 1)}</label>
      ${opts.del ? `<span class="spacer"></span><button type="button" class="btn danger ghost sm" data-del-rule="${i}">Убрать</button>` : ''}
    </div>
    ${opts.del ? `<div class="rule-confirm" data-del-confirm="${i}" hidden>
      <span>Убрать правило ${i + 1}?</span>
      <span class="spacer"></span>
      <button type="button" class="btn danger sm" data-del-yes="${i}">Убрать</button>
      <button type="button" class="btn ghost sm" data-del-no="${i}">Отменить</button>
    </div>` : ''}
    <div class="rule-grid">
      <label class="field"><span>Датчик</span><select ${a('sen')}>${ruleSensorOptions(r)}</select></label>
      <label class="field"><span>Условие</span><select ${a('dir')}>
        <option value="0" ${Number(r.dir) === 0 ? 'selected' : ''}>ниже порога</option>
        <option value="1" ${Number(r.dir) === 1 ? 'selected' : ''}>выше порога</option>
      </select></label>
      <label class="field"><span>Порог</span><input type="number" step="0.1" ${a('thr', ` value="${Number(r.thr)}"`)}></label>
      <label class="field"><span>Гистерезис</span><input type="number" step="0.1" min="0" ${a('hys', ` value="${Number(r.hys)}"`)}></label>
      <label class="field"><span>Устройство</span><select ${a('act')}>${ruleDeviceOptions(r)}</select></label>
      <label class="field"><span>При срабатывании</span><select ${a('actOn')}>
        <option value="1" ${Number(r.actOn) !== 0 ? 'selected' : ''}>включить</option>
        <option value="0" ${Number(r.actOn) === 0 ? 'selected' : ''}>выключить</option>
      </select></label>
    </div>
    <p class="hint">«Порог» — значение датчика, при котором срабатывает правило. «Ниже порога» — когда значение меньше порога, «выше порога» — когда больше. «Гистерезис» — запас для обратного действия, чтобы правило не переключалось туда-сюда.</p>
  </div>`;
}

function ruleConflicts(arr, changed) {
  const out = [];
  const add = (m) => { if (!out.includes(m)) out.push(m); };
  for (const i of changed) {
    const a = arr[i];
    if (!a || !a.en) continue;
    for (let j = 0; j < arr.length; j++) {
      if (j === i) continue;
      const b = arr[j];
      if (!b || !b.en) continue;
      if (Number(a.act) >= 0 && Number(a.act) === Number(b.act)) add(`правила ${i + 1} и ${j + 1} управляют одним устройством`);
      if (Number(a.sen) === Number(b.sen)) add(`правила ${i + 1} и ${j + 1} следят за одним датчиком`);
    }
  }
  return out;
}

function readRuleFields(i) {
  const q = (f) => document.getElementById('r' + i + '-' + f);
  const thr = Number(q('thr').value);
  const hys = Number(q('hys').value);
  if (!Number.isFinite(thr)) return { err: 'Порог должен быть числом' };
  if (!Number.isFinite(hys) || hys < 0) return { err: 'Гистерезис должен быть числом не меньше 0' };
  return {
    rule: {
      en: q('en').checked,
      sen: Number(q('sen').value) || 0,
      dir: Number(q('dir').value) === 1 ? 1 : 0,
      thr,
      hys,
      act: Number(q('act').value),
      actOn: Number(q('actOn').value) === 0 ? 0 : 1,
    },
  };
}

function openDeviceSettings(slot) {
  const c = S.config;
  const d = devBySlot(slot);
  if (!c || !d) return;
  const l = liveDev(slot);
  const tm = (l && l.tm) || { a: 0, m: 30, ct: '', cv: '', cc: 0, on: 0, w: 0, l: 0 };
  const src = Number(d.src) || 0;
  const canTimer = src !== 1;
  const rel = deviceRuleMatch(d);
  const rules = c.rules || [];
  const arr0 = allRulesArray();
  let freeIdx = arr0.findIndex(ruleIsBlank);
  const bySlot = (i) => rules.find((x) => Number(x.slot) === i) || rules[i] || ruleBlank();

  const curTopic = String(tm.ct || '');
  const topicSeen = new Set();
  let topicOpts = '<option value="">— без условия —</option>';
  const addTopic = (t, n) => {
    if (!t || topicSeen.has(t)) return;
    topicSeen.add(t);
    topicOpts += `<option value="${esc(t)}" ${curTopic === t ? 'selected' : ''}>${esc(n)} (${esc(t)})</option>`;
  };
  (c.sensors || []).forEach((x) => { if (x.topic) addTopic(x.topic, x.name || x.topic); });
  (c.devices || []).forEach((x) => {
    if (Number(x.src) === 0 && x.topic && x.slot !== slot) addTopic(x.topic, x.label || x.topic);
  });
  if (curTopic && !topicSeen.has(curTopic)) {
    topicSeen.add(curTopic);
    topicOpts += `<option value="${esc(curTopic)}" selected>${esc(curTopic)}</option>`;
  }
  const topicEmpty = topicSeen.size === 0;

  const room = roomNameOf(d.room);
  const info = [];
  if (room) info.push('Комната: ' + esc(room));
  if (src === 0 && d.topic) info.push('Топик: ' + esc(d.topic));
  if (src === 1) info.push('Радиодатчик ESP-NOW');
  if (src === 2) info.push('Радиореле ESP-NOW');

  const newRule = { en: true, sen: 0, dir: 0, thr: 0, hys: 0.5, act: rel.devKey !== null ? rel.devKey : -1, actOn: 1 };
  if (src === 1 && Number(d.link) >= 0) newRule.sen = 100 + Number(d.link);
  else {
    const firstSen = (c.sensors || []).find((s) => s.name && s.topic);
    if (firstSen) newRule.sen = Number(firstSen.slot);
  }

  let rulesHtml = '';
  if (rel.idx.length) {
    rulesHtml = rel.idx.map((i) => ruleFieldsHtml(i, bySlot(i), { del: true })).join('');
  } else {
    rulesHtml = '<p class="hint">Для этой плитки правил пока нет.</p>';
  }

  const timerHtml = canTimer
    ? `<form class="modal-form" id="devTmrForm" autocomplete="off">
        <div class="tp-block">
          <h4>⏱ Таймер</h4>
          <div class="row2">
            <label class="field"><span>Действие</span>
              <select id="tmrAct">
                <option value="0" ${Number(tm.a) === 0 ? 'selected' : ''}>Выключить</option>
                <option value="1" ${Number(tm.a) === 1 ? 'selected' : ''}>Включить</option>
              </select>
            </label>
            <label class="field"><span>Через, минут (1–1440)</span>
              <input id="tmrMin" type="number" min="1" max="1440" value="${Number(tm.m) > 0 ? Number(tm.m) : 30}">
            </label>
          </div>
          <div class="field"><span>Быстрый выбор минут</span>
            <div class="days">
              <button type="button" class="btn ghost sm" data-quick-min="15">15</button>
              <button type="button" class="btn ghost sm" data-quick-min="30">30</button>
              <button type="button" class="btn ghost sm" data-quick-min="60">60</button>
              <button type="button" class="btn ghost sm" data-quick-min="120">120</button>
            </div>
          </div>
          <label class="field"><span>Условие: датчик (без условия — не выбирать)</span>
            <select id="tmrCondT">${topicOpts}</select>
            ${topicEmpty ? '<span class="hint">Датчиков с топиком пока нет. Добавьте датчик на вкладке «Датчики».</span>' : ''}
          </label>
          <div class="row2">
            <label class="field"><span>Сравнение</span>
              <select id="tmrCmp">
                <option value="0" ${Number(tm.cc) === 0 ? 'selected' : ''}>= равно</option>
                <option value="1" ${Number(tm.cc) === 1 ? 'selected' : ''}>&lt; меньше</option>
                <option value="2" ${Number(tm.cc) === 2 ? 'selected' : ''}>&gt; больше</option>
              </select>
            </label>
            <label class="field"><span>Значение</span>
              <input id="tmrCondV" placeholder="например, 25" value="${esc(tm.cv || '')}">
            </label>
          </div>
          <p class="hint">Плата включит или выключит плитку через выбранное время. Если задано условие, плата подождёт, пока оно станет выполнено. Таймер хранится на плате и работает без ПК.</p>
          ${tm.on ? `<p class="hint">Сейчас: ${esc(timerText(tm))}.</p>` : ''}
          <div class="modal-foot">
            ${tm.on ? '<button type="button" class="btn danger ghost" id="tmrCancel">Отменить таймер</button>' : ''}
            <span class="spacer"></span>
            <button type="submit" class="btn primary">Запустить таймер</button>
          </div>
        </div>
      </form>`
    : '<p class="hint">Таймер доступен для реле и плиток MQTT.</p>';

  const html = `
  <div class="modal-head">
    <h3>Настройки плитки: ${esc(d.label || 'Плитка ' + (slot + 1))}</h3>
    <button class="icon-btn" type="button" data-close title="Закрыть">✕</button>
  </div>
  <div class="modal-body">
    <div class="modal-err" id="devErr" hidden>
      <span id="devErrMsg"></span>
      <span class="spacer"></span>
      <button type="button" class="btn ghost sm" id="devErrRetry">Повторить</button>
    </div>
    ${info.length ? `<p class="hint">${info.join(' · ')}</p>` : ''}
    ${timerHtml}
    <form class="modal-form" id="devRulesForm" autocomplete="off">
      <div class="tp-block">
        <h4>Правила</h4>
        <p class="hint">Правило следит за датчиком: значение уходит за порог — плата включает или выключает устройство, возвращается за порог с запасом (гистерезис) — обратное действие. Проверка каждые 15 секунд.</p>
        ${rulesHtml}
        ${rel.idx.length ? '<div class="modal-foot"><button type="submit" class="btn primary">Сохранить правила</button></div>' : ''}
      </div>
      ${freeIdx >= 0
        ? `<div class="tp-block">
            <h4>Добавить правило</h4>
            ${ruleFieldsHtml(freeIdx, newRule, { title: 'Правило ' + (freeIdx + 1) + ' (новое)' })}
            <div class="modal-foot"><button type="button" class="btn ghost" id="devRuleAdd">Добавить правило</button></div>
          </div>`
        : '<p class="hint">Все 8 правил уже заняты. Уберите ненужное на вкладке «Правила».</p>'}
    </form>
    <div class="modal-foot">
      <button type="button" class="btn ghost" id="devEditBtn">Изменить плитку</button>
      <span class="spacer"></span>
      <button type="button" class="btn ghost" data-close>Закрыть</button>
    </div>
  </div>`;

  openModal(html, (modal) => {
    let retryAction = null;
    const errBox = $('#devErr', modal);
    const hideErr = () => { retryAction = null; errBox.hidden = true; };
    const showErr = (err, fn) => {
      retryAction = typeof fn === 'function' ? fn : null;
      $('#devErrMsg', modal).textContent = friendlyErr(err);
      $('#devErrRetry', modal).hidden = !retryAction;
      errBox.hidden = false;
      errBox.scrollIntoView({ block: 'nearest' });
      toast(friendlyErr(err), 'warn');
    };
    $('#devErrRetry', modal).addEventListener('click', async () => {
      if (!retryAction) return;
      const fn = retryAction;
      hideErr();
      await fn();
    });

    $$('[data-quick-min]', modal).forEach((b) => {
      b.addEventListener('click', () => {
        $('#tmrMin', modal).value = b.dataset.quickMin;
      });
    });

    const tmrForm = $('#devTmrForm', modal);
    if (tmrForm) {
      tmrForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const min = Math.round(Number($('#tmrMin', modal).value) || 0);
        if (!(min >= 1 && min <= 1440)) return toast('Укажите время от 1 до 1440 минут');
        const condT = $('#tmrCondT', modal).value.trim();
        const condV = $('#tmrCondV', modal).value.trim();
        if (condT && !condV) return toast('Укажите значение условия');
        const payload = {
          slot,
          act: Number($('#tmrAct', modal).value) ? 1 : 0,
          min,
          condT,
          condV: condT ? condV : '',
          condCmp: Number($('#tmrCmp', modal).value) || 0,
          go: 1,
        };
        const runTimer = async () => {
          hideErr();
          try {
            await api('setTimer', payload);
            closeModal();
            setTimeout(poll, 300);
            toast('Таймер запущен', 'ok');
          } catch (err) {
            showErr(err, runTimer);
          }
        };
        await runTimer();
      });
    }
    const cancel = $('#tmrCancel', modal);
    if (cancel) {
      const runCancel = async () => {
        hideErr();
        try {
          await api('setTimer', { slot, act: tm.a, min: tm.m, condT: tm.ct, condV: tm.cv, condCmp: tm.cc, go: 2 });
          closeModal();
          setTimeout(poll, 300);
          toast('Таймер отменён', 'ok');
        } catch (err) {
          showErr(err, runCancel);
        }
      };
      cancel.addEventListener('click', runCancel);
    }

    const collectRules = (withNew) => {
      const arr = allRulesArray();
      const changed = rel.idx.slice();
      for (const i of rel.idx) {
        const res = readRuleFields(i);
        if (res.err) { toast(res.err); return null; }
        arr[i] = res.rule;
      }
      if (withNew) {
        if (freeIdx < 0) { toast('Все 8 правил заняты'); return null; }
        const res = readRuleFields(freeIdx);
        if (res.err) { toast(res.err); return null; }
        arr[freeIdx] = res.rule;
        changed.push(freeIdx);
      }
      const conflicts = ruleConflicts(arr, changed);
      if (conflicts.length && !confirm('Внимание: ' + conflicts.join('; ') + '.\nВсё равно сохранить?')) return null;
      return arr;
    };
    const saveRulesNow = async (arr, msg) => {
      hideErr();
      try {
        await api('saveRules', arr);
        await reloadAfterChange();
        toast(msg, 'ok');
        openDeviceSettings(slot);
      } catch (err) {
        showErr(err, () => saveRulesNow(arr, msg));
      }
    };

    $('#devRulesForm', modal).addEventListener('submit', async (e) => {
      e.preventDefault();
      const arr = collectRules(false);
      if (arr) await saveRulesNow(arr, 'Правила сохранены');
    });
    const addBtn = $('#devRuleAdd', modal);
    if (addBtn) {
      addBtn.addEventListener('click', async () => {
        const arr = collectRules(true);
        if (arr) await saveRulesNow(arr, 'Правило добавлено');
      });
    }
    $$('[data-del-rule]', modal).forEach((b) => {
      b.addEventListener('click', () => {
        const i = Number(b.dataset.delRule);
        const card = b.closest('.rule-card');
        if (card) b.hidden = true;
        const conf = card && card.querySelector(`[data-del-confirm="${i}"]`);
        if (conf) conf.hidden = false;
      });
    });
    $$('[data-del-no]', modal).forEach((b) => {
      b.addEventListener('click', () => {
        const i = Number(b.dataset.delNo);
        const card = b.closest('.rule-card');
        const conf = card && card.querySelector(`[data-del-confirm="${i}"]`);
        if (conf) conf.hidden = true;
        const delBtn = card && card.querySelector(`[data-del-rule="${i}"]`);
        if (delBtn) delBtn.hidden = false;
      });
    });
    $$('[data-del-yes]', modal).forEach((b) => {
      b.addEventListener('click', async () => {
        const i = Number(b.dataset.delYes);
        const arr = allRulesArray();
        arr[i] = ruleBlank();
        await saveRulesNow(arr, 'Правило убрано');
      });
    });
    $('#devEditBtn', modal).addEventListener('click', () => {
      openDeviceModal(slot);
    });
  }, true);
}

/* ---------- настройки ---------- */

function fmtBytes(n) {
  const v = Number(n) || 0;
  if (v < 1024) return v + ' Б';
  if (v < 1048576) return (v / 1024).toFixed(1) + ' КБ';
  return (v / 1048576).toFixed(1) + ' МБ';
}

function openSettingsModal() {
  const c = S.config;
  if (!c) return;
  const st = S.status || {};
  const tz = [];
  for (let z = -11; z <= 12; z++) tz.push(`<option value="${z}" ${Number(c.net.tz) === z ? 'selected' : ''}>UTC${z >= 0 ? '+' + z : z}</option>`);
  const br = Number(c.net.brt) || 60;
  const nbr = Math.max(1, Math.min(50, Number(c.net.nbr) || 6));
  let sdCardText = 'не определяется — плата не прислала статус SD';
  if (typeof st.sd !== 'undefined') {
    sdCardText = st.sd ? 'вставлена' : 'не вставлена';
    if (st.sd && typeof st.sdFree !== 'undefined') {
      sdCardText += `, свободно ${Number(st.sdFree) || 0} МБ из ${Number(st.sdTotal) || 0} МБ`;
    }
  }

  const html = `
  <div class="modal-head">
    <h3>Настройки</h3>
    <button class="icon-btn" type="button" data-close title="Закрыть">✕</button>
  </div>
  <div class="modal-body">
    <div class="tp-block">
      <h4>Плата SunnyDisplay</h4>
      <div class="hint">Адрес: <b>${esc(S.ip || '—')}</b> · Wi-Fi: <b>${st.wifi && !st.lost ? 'есть' : 'нет'}</b> · MQTT: <b>${c.mqtt.server ? esc(c.mqtt.server + ':' + c.mqtt.port) : 'не настроен'}</b> · ESP-NOW: <b>${c.espnow.on ? 'включён' : 'выключен'}</b></div>
      <form class="manual-form" id="setConnectForm" style="max-width:none" autocomplete="off">
        <input id="setIp" placeholder="IP платы, например 192.168.1.50" value="${esc(S.ip || '')}">
        <button class="btn ghost" type="submit">Подключиться</button>
        <button class="btn ghost" type="button" id="setFindBtn">Найти в сети</button>
      </form>
    </div>

    <div class="tp-block">
      <h4>Wi-Fi</h4>
      <p class="hint">Сеть, к которой подключается плата. Пустые поля не меняют сохранённые значения.</p>
      <div class="row2">
        <label class="field"><span>SSID</span><input id="setWifiSsid" placeholder="имя сети"></label>
        <label class="field"><span>Пароль</span><input id="setWifiPass" type="password" placeholder="не менять" autocomplete="new-password"></label>
      </div>
      <div class="form-actions">
        <button class="btn ghost" type="button" id="setWifiSave">Сохранить Wi-Fi</button>
        <span class="hint">плата переподключится</span>
      </div>
    </div>

    <div class="tp-block">
      <h4>Экран</h4>
      <div class="field"><span>Яркость</span>
        <div class="range-row">
          <input type="range" id="setBright" min="5" max="100" value="${br}">
          <span class="range-val" id="setBrightVal">${br}%</span>
        </div>
      </div>
      <div class="field"><span>Яркость ночных часов, % (1–50)</span>
        <div class="range-row">
          <input type="range" id="setNightBr" min="1" max="50" value="${nbr}">
          <span class="range-val" id="setNightBrVal">${nbr}%</span>
        </div>
      </div>
      <p class="hint">Ночные часы, ночной режим и ночная пауза автояркости светят с этой яркостью. Применяется сразу, без перезагрузки платы.</p>
      <label class="check-row"><input type="checkbox" id="setNight" ${st.noct ? 'checked' : ''}> Ночной режим (приглушённая яркость)</label>
    </div>

    <div class="tp-block">
      <h4>MQTT-брокер</h4>
      <p class="hint">Через брокер плата читает датчики и переключает реле. Пустой адрес — MQTT выключен.</p>
      <div class="row2">
        <label class="field"><span>Адрес брокера</span><input id="setMqSrv" placeholder="192.168.1.10" value="${esc(c.mqtt.server || '')}"></label>
        <label class="field"><span>Порт</span><input id="setMqPort" type="number" min="1" max="65535" value="${Number(c.mqtt.port) || 1883}"></label>
      </div>
      <div class="row2">
        <label class="field"><span>Логин</span><input id="setMqUser" value="${esc(c.mqtt.user || '')}"></label>
        <label class="field"><span>Пароль</span><input id="setMqPass" type="password" placeholder="не менять" autocomplete="new-password"></label>
      </div>
      <div class="form-actions">
        <button class="btn primary" type="button" id="setMqSave">Сохранить MQTT</button>
        <span class="hint">плата перезагрузится</span>
      </div>
    </div>

    <div class="tp-block">
      <h4>Погода и время</h4>
      <div class="row2">
        <label class="field"><span>Широта</span><input id="setLat" value="${esc(c.net.lat)}"></label>
        <label class="field"><span>Долгота</span><input id="setLon" value="${esc(c.net.lon)}"></label>
      </div>
      <div class="row3">
        <label class="field"><span>Часовой пояс</span><select id="setTz">${tz.join('')}</select></label>
        <label class="field"><span>Сдвиг заката, мин</span><input id="setShift" type="number" value="${Number(c.net.shift) || 0}"></label>
        <label class="field"><span>Автояркость</span>
          <label class="check-row" style="padding:8px 0"><input type="checkbox" id="setAuto" ${c.net.auto ? 'checked' : ''}> Автояркость: день — полная, закат..+2ч — плавно к 30%, после — 30% до полуночи; в выходные ночь до 11:00</label>
        </label>
      </div>
      <div class="form-actions">
        <button class="btn ghost" type="button" id="setNetSave">Сохранить погоду и время</button>
        <span class="hint">плата перезагрузится</span>
      </div>
    </div>

    <div class="tp-block">
      <h4>Обновление прошивки дисплея</h4>
      <p class="hint">Текущая версия прошивки SunnyDisplay: <b>${esc((S.status && S.status.fw) || 'не определяется — на плате старая прошивка')}</b>. Кнопка «Обновить дисплей из релиза» скачает свежую прошивку из последнего релиза GitHub и зальёт её по Wi-Fi. Или выберите файл firmware.bin вручную. После загрузки плата перезагрузится.</p>
      <div class="form-actions">
        <button class="btn primary" type="button" id="setFwRelease">Обновить дисплей из релиза</button>
        <button class="btn ghost" type="button" id="setFwUpdate">Выбрать файл и обновить</button>
        <span class="hint" id="setFwStatus"></span>
      </div>
    </div>

    <div class="tp-block">
      <h4>Обновление прошивки ворот</h4>
      <p class="hint">Плата ворот (ESP32 Relay X4) обновляется по Wi-Fi: укажите её IP-адрес, и программа зальёт свежую прошивку из последнего релиза GitHub. Настройки платы сохранятся. Батарейный узел ворот обновляется только по проводу — у него нет Wi-Fi.</p>
      <div class="form-actions">
        <label class="field" style="max-width:220px;margin:0"><span>IP платы ворот</span><input id="setGatesIp" placeholder="192.168.1.50" autocomplete="off"></label>
        <button class="btn primary" type="button" id="setGatesRelease">Обновить ворота из релиза</button>
        <span class="hint" id="setGatesFwStatus"></span>
      </div>
    </div>

    <div class="tp-block">
      <h4>SD-карта</h4>
      <p class="hint">Статус: <b>${sdCardText}</b>. Здесь же список файлов карты, скачивание, удаление, бэкап и обновление прошивки файлом firmware.bin с карты.</p>
      <div class="form-actions">
        <button class="btn ghost" type="button" id="setSdRefresh">Обновить список файлов</button>
        <button class="btn ghost" type="button" id="setSdBackup">Сохранить настройки на SD</button>
        <button class="btn ghost" type="button" id="setSdRestore">Восстановить настройки с SD</button>
        <button class="btn ghost" type="button" id="setSdFlash">Прошить с SD (firmware.bin)</button>
        <button class="btn ghost danger" type="button" id="setSdRmAll">Удалить все файлы</button>
        <span class="hint" id="setSdStatus"></span>
      </div>
      <div id="setSdFiles" class="sd-files"><p class="hint">Чтение списка файлов…</p></div>
    </div>

    <div class="tp-block">
      <h4>Настройки в файл</h4>
      <p class="hint">Экспорт сохраняет в понятный файл JSON комнаты, плитки, сценарии, правила, датчики, сеть, MQTT, ESP-NOW, реле и имя Wi-Fi. Пароли в файл не попадают и при импорте не меняются. Импорт заменяет настройки на плате данными из файла.</p>
      <div class="form-actions">
        <button class="btn ghost" type="button" id="setExport">Экспорт настроек в файл</button>
        <button class="btn ghost" type="button" id="setImport">Импорт настроек из файла</button>
        <span class="hint" id="setFileStatus"></span>
      </div>
    </div>

    <div class="tp-block">
      <h4>Программа</h4>
      <label class="check-row" style="padding:6px 0"><input type="checkbox" id="setAutostart"> Запускать с Windows (сворачивается в трей)</label>
      <label class="check-row" style="padding:6px 0"><input type="checkbox" id="setNotify"> Уведомления Windows о тревогах</label>
      <p class="hint">Окно закрывается в трей. Выход — через меню значка в трее. Эти настройки хранятся у программы и не меняют плату.</p>
    </div>

    <div class="modal-foot"><span class="spacer"></span><button class="btn ghost" type="button" data-close>Закрыть</button></div>
  </div>`;

  openModal(html, (modal) => {
    const prefAutostart = $('#setAutostart', modal);
    const prefNotify = $('#setNotify', modal);
    const prefGatesIp = $('#setGatesIp', modal);
    api('getPrefs')
      .then((prefs) => {
        if (prefAutostart) prefAutostart.checked = !!(prefs && prefs.autostart);
        if (prefNotify) prefNotify.checked = !prefs || prefs.notifications !== false;
        if (prefGatesIp) prefGatesIp.value = (prefs && prefs.gatesIp) || '';
      })
      .catch(() => { if (prefNotify) prefNotify.checked = true; });
    const savePref = async (patch, msg) => {
      try {
        await api('setPrefs', patch);
        toast(msg, 'ok');
      } catch (err) {
        toast(err.message);
      }
    };
    if (prefAutostart) prefAutostart.addEventListener('change', () => savePref({ autostart: prefAutostart.checked }, prefAutostart.checked ? 'Автозапуск с Windows включён' : 'Автозапуск с Windows выключен'));
    if (prefNotify) prefNotify.addEventListener('change', () => savePref({ notifications: prefNotify.checked }, prefNotify.checked ? 'Уведомления о тревогах включены' : 'Уведомления о тревогах выключены'));

    $('#setConnectForm', modal).addEventListener('submit', async (e) => {
      e.preventDefault();
      const ok = await connectManual($('#setIp', modal).value);
      if (ok) closeModal();
    });
    $('#setFindBtn', modal).addEventListener('click', () => {
      closeModal();
      doFind(false);
    });

    $('#setWifiSave', modal).addEventListener('click', async () => {
      const ssid = $('#setWifiSsid', modal).value;
      const pass = $('#setWifiPass', modal).value;
      try {
        await api('saveWifi', { ssid, pass });
        toast('Настройки Wi-Fi сохранены', 'ok');
      } catch (err) {
        toast(err.message);
      }
    });

    $('#setFwUpdate', modal).addEventListener('click', async () => {
      const status = $('#setFwStatus', modal);
      status.textContent = 'Выбор файла…';
      try {
        const res = await api('pickAndUploadFirmware');
        if (res && res.canceled) { status.textContent = ''; return; }
        status.textContent = 'Прошивка загружена, плата перезагружается…';
        toast('Прошивка обновлена', 'ok');
      } catch (err) {
        status.textContent = '';
        toast(err.message);
      }
    });

    const releaseFirmware = async (target, status, btn) => {
      const gatesInput = target === 'gates' ? $('#setGatesIp', modal) : null;
      if (gatesInput) {
        try {
          await api('setPrefs', { gatesIp: gatesInput.value.trim() });
        } catch (err) {
          toast(err.message);
          return;
        }
      }
      btn.disabled = true;
      status.textContent = 'Поиск прошивки в последнем релизе…';
      const off =
        window.espApi && typeof window.espApi.onFwProgress === 'function'
          ? window.espApi.onFwProgress((p) => {
              if (!p) return;
              if (p.phase === 'download') status.textContent = `Скачивание прошивки… ${p.percent || 0}%`;
              else if (p.phase === 'flash') status.textContent = 'Заливка прошивки на плату… не выключайте питание';
            })
          : () => {};
      try {
        const res = await api('updateFirmware', { target });
        status.textContent = `Прошивка ${res && res.name ? res.name : ''} залита, плата перезагружается…`;
        toast(target === 'gates' ? 'Прошивка ворот обновлена' : 'Прошивка дисплея обновлена', 'ok');
      } catch (err) {
        status.textContent = '';
        toast(err.message);
      } finally {
        off();
        btn.disabled = false;
      }
    };
    const fwReleaseBtn = $('#setFwRelease', modal);
    if (fwReleaseBtn) {
      fwReleaseBtn.addEventListener('click', () => releaseFirmware('display', $('#setFwStatus', modal), fwReleaseBtn));
    }
    const gatesReleaseBtn = $('#setGatesRelease', modal);
    if (gatesReleaseBtn) {
      gatesReleaseBtn.addEventListener('click', () => releaseFirmware('gates', $('#setGatesFwStatus', modal), gatesReleaseBtn));
    }

    const sdFiles = $('#setSdFiles', modal);
    const sdRefresh = async () => {
      sdFiles.innerHTML = '<p class="hint">Чтение списка файлов…</p>';
      try {
        const list = await api('sdList');
        if (!list.sd) {
          sdFiles.innerHTML = '<p class="hint">SD-карта не найдена.</p>';
          return;
        }
        const info = `<p class="hint">Свободно: <b>${list.free} МБ</b> из ${list.total} МБ (занято ${list.used} МБ)</p>`;
        const rows = list.files
          .map(
            (f) => `<div class="sd-file"><span class="sd-file-name">${esc(f.name)}</span><span class="hint">${fmtBytes(f.size)}</span><button class="btn ghost sm" type="button" data-sd-dl="${esc(f.name)}">Скачать</button><button class="btn ghost sm danger" type="button" data-sd-rm="${esc(f.name)}">Удалить</button></div>`,
          )
          .join('');
        sdFiles.innerHTML = info + (rows || '<p class="hint">На карте нет файлов.</p>');
        sdFiles.querySelectorAll('[data-sd-dl]').forEach((b) => {
          b.addEventListener('click', async () => {
            const name = b.getAttribute('data-sd-dl');
            const prev = b.textContent;
            b.disabled = true;
            b.textContent = 'Скачивание…';
            try {
              const res = await api('sdDownload', name);
              if (res && res.canceled) {
                b.disabled = false;
                b.textContent = prev;
                return;
              }
              b.disabled = false;
              b.textContent = prev;
              toast('Файл сохранён: ' + res.path, 'ok');
            } catch (err) {
              b.disabled = false;
              b.textContent = prev;
              toast(err.message);
            }
          });
        });
        sdFiles.querySelectorAll('[data-sd-rm]').forEach((b) => {
          b.addEventListener('click', async () => {
            const name = b.getAttribute('data-sd-rm');
            if (!confirm(`Удалить файл ${name} с SD-карты?`)) return;
            b.disabled = true;
            try {
              await api('sdDelete', name);
              toast('Файл удалён: ' + name, 'ok');
              await sdRefresh();
            } catch (err) {
              b.disabled = false;
              toast(err.message);
            }
          });
        });
      } catch (err) {
        sdFiles.innerHTML = `<p class="hint">${esc(err.message)}</p>`;
      }
    };
    $('#setSdRefresh', modal).addEventListener('click', sdRefresh);
    sdRefresh();

    $('#setSdRmAll', modal).addEventListener('click', async () => {
      if (!confirm('Удалить все файлы с SD-карты? Лог, бэкап настроек и прошивка на карте тоже удалятся.')) return;
      const status = $('#setSdStatus', modal);
      status.textContent = 'Удаление…';
      try {
        const res = await api('sdDeleteAll');
        status.textContent = String(res || 'Готово');
        toast('Файлы удалены с SD', 'ok');
        await sdRefresh();
      } catch (err) {
        status.textContent = '';
        toast(err.message);
      }
    });

    $('#setSdBackup', modal).addEventListener('click', async () => {
      const status = $('#setSdStatus', modal);
      status.textContent = 'Сохранение…';
      try {
        const res = await api('sdBackup');
        status.textContent = (res && res.text) || 'Готово';
        toast('Бэкап настроек сохранён на SD', 'ok');
        sdRefresh();
      } catch (err) {
        status.textContent = '';
        toast(err.message);
      }
    });
    $('#setSdRestore', modal).addEventListener('click', async () => {
      if (!confirm('Восстановить настройки с SD? Плата перезагрузится.')) return;
      const status = $('#setSdStatus', modal);
      status.textContent = 'Восстановление…';
      try {
        await api('sdRestore');
        status.textContent = 'Готово, плата перезагружается…';
        toast('Настройки восстановлены', 'ok');
      } catch (err) {
        status.textContent = '';
        toast(err.message);
      }
    });
    $('#setSdFlash', modal).addEventListener('click', async () => {
      if (!confirm('Прошить плату файлом firmware.bin с SD-карты? Плата перезагрузится.')) return;
      const status = $('#setSdStatus', modal);
      status.textContent = 'Прошивка с SD…';
      try {
        await api('sdFlash');
        status.textContent = 'Прошивка обновлена, плата перезагрузилась';
        toast('Прошивка обновлена с SD', 'ok');
        await reloadAfterChange();
      } catch (err) {
        status.textContent = '';
        toast(err.message);
      }
    });

    $('#setExport', modal).addEventListener('click', async () => {
      const status = $('#setFileStatus', modal);
      status.textContent = 'Экспорт…';
      try {
        const res = await api('exportConfig');
        if (res && res.canceled) {
          status.textContent = '';
          return;
        }
        status.textContent = 'Сохранено: ' + res.path;
        toast('Настройки экспортированы', 'ok');
      } catch (err) {
        status.textContent = '';
        toast(err.message);
      }
    });
    $('#setImport', modal).addEventListener('click', async () => {
      if (!confirm('Заменить настройки на плате (комнаты, плитки, сценарии, правила, датчики, сеть, MQTT, ESP-NOW, реле, Wi-Fi) данными из файла? Плата может несколько раз перезагрузиться.')) return;
      const status = $('#setFileStatus', modal);
      status.textContent = 'Импорт…';
      try {
        const res = await api('importConfig');
        if (res && res.canceled) {
          status.textContent = '';
          return;
        }
        status.textContent = 'Готово';
        toast('Настройки импортированы', 'ok');
        closeModal();
        await reloadAfterChange();
      } catch (err) {
        status.textContent = '';
        toast(err.message);
      }
    });

    const bright = $('#setBright', modal);
    bright.addEventListener('input', () => {
      $('#setBrightVal', modal).textContent = bright.value + '%';
    });
    bright.addEventListener('change', async () => {
      const v = Number(bright.value);
      try {
        await api('setBrightness', v);
        if (S.config && S.config.net) S.config.net.brt = v;
        toast('Яркость: ' + v + '%', 'ok');
      } catch (err) {
        toast(err.message);
      }
    });

    const nightBr = $('#setNightBr', modal);
    nightBr.addEventListener('input', () => {
      $('#setNightBrVal', modal).textContent = nightBr.value + '%';
    });
    nightBr.addEventListener('change', async () => {
      const v = Number(nightBr.value) || 6;
      try {
        await api('setNightBrightness', v);
        if (S.config && S.config.net) S.config.net.nbr = v;
        toast('Яркость ночных часов: ' + v + '%', 'ok');
      } catch (err) {
        toast(err.message);
      }
    });

    $('#setNight', modal).addEventListener('change', async (e) => {
      const on = e.target.checked;
      try {
        const res = await api('toggleNight');
        S.status = S.status || {};
        S.status.noct = res ? 1 : 0;
        e.target.checked = !!res;
        toast(res ? 'Ночной режим включён' : 'Ночной режим выключен', 'ok');
      } catch (err) {
        e.target.checked = !on;
        toast(err.message);
      }
    });

    $('#setMqSave', modal).addEventListener('click', async () => {
      const server = $('#setMqSrv', modal).value.trim();
      const port = Number($('#setMqPort', modal).value) || 1883;
      if (port < 1 || port > 65535) return toast('Порт должен быть от 1 до 65535');
      const payload = { server, port, user: $('#setMqUser', modal).value.trim(), pass: $('#setMqPass', modal).value };
      const ok = await withReboot('Плата перезагружается…', 'Настройки MQTT сохраняются. Это займёт до 20 секунд.', () => api('saveMqtt', payload));
      if (ok) {
        closeModal();
        toast('Настройки MQTT сохранены', 'ok');
      }
    });

    $('#setNetSave', modal).addEventListener('click', async () => {
      const payload = {
        lat: $('#setLat', modal).value.trim(),
        lon: $('#setLon', modal).value.trim(),
        tz: Number($('#setTz', modal).value) || 0,
        shift: Number($('#setShift', modal).value) || 0,
        auto: $('#setAuto', modal).checked,
        brt: Number(bright.value) || 60,
        nbr: Number(nightBr.value) || 6,
      };
      const ok = await withReboot('Плата перезагружается…', 'Погода и время сохраняются. Это займёт до 20 секунд.', () => api('saveNet', payload));
      if (ok) {
        closeModal();
        toast('Погода и время сохранены', 'ok');
      }
    });
  }, true);
}

/* ================= действия ================= */

async function toggleDevice(slot) {
  const d = devBySlot(slot);
  if (!d || !S.connected) return;
  const l = liveDev(slot);
  const cur = l && l.s === 1;
  const want = !cur;
  if (l) l.s = want ? 1 : 0; // сразу показываем новое состояние
  refreshLive();
  try {
    await api('command', slot, want);
    setTimeout(poll, 350);
  } catch (e) {
    if (l) l.s = cur ? 1 : 0;
    refreshLive();
    toast(e.message);
  }
}

async function moveDevice(slot, room, beforeSlot) {
  if (!S.connected) return;
  if (beforeSlot === slot) return;
  try {
    await api('moveDevice', { slot, room, beforeSlot: beforeSlot === undefined ? null : beforeSlot });
    await reloadAfterChange();
  } catch (e) {
    toast(e.message);
    await reloadAfterChange();
  }
}

async function moveRoom(slot, beforeSlot) {
  if (!S.connected) return;
  if (beforeSlot === slot) return;
  try {
    await api('moveRoom', { slot, beforeSlot: beforeSlot === undefined ? null : beforeSlot });
    await reloadAfterChange();
  } catch (e) {
    toast(e.message);
    await reloadAfterChange();
  }
}

/* ================= перетаскивание ================= */

function clearDropMarks() {
  $$('.drop-before, .drop-after, .drop-into').forEach((el) => el.classList.remove('drop-before', 'drop-after', 'drop-into'));
}

function nextTileSlot(el) {
  let n = el.nextElementSibling;
  while (n) {
    if (n.classList && n.classList.contains('tile')) return Number(n.dataset.tile);
    n = n.nextElementSibling;
  }
  return null;
}

function nextRoomSlot(el) {
  let n = el.nextElementSibling;
  while (n) {
    if (n.classList && n.classList.contains('room-item')) {
      const f = n.dataset.roomFilter;
      if (f && f !== 'all' && f !== 'none') return Number(f);
    }
    n = n.nextElementSibling;
  }
  return null;
}

function roomFromKey(key) {
  return key === 'none' || key === '' || key === undefined || key === null ? -1 : Number(key);
}

function bindDragEvents() {
  document.addEventListener('dragstart', (e) => {
    if (e.target.closest && e.target.closest('.modal')) return;
    const tile = e.target.closest ? e.target.closest('.tile[data-tile]') : null;
    const room = e.target.closest ? e.target.closest('.room-item[draggable="true"]') : null;
    if (tile) {
      drag = { type: 'device', slot: Number(tile.dataset.tile), target: null };
      tile.classList.add('dragging');
    } else if (room) {
      drag = { type: 'room', slot: Number(room.dataset.roomFilter), target: null };
      room.classList.add('dragging');
    } else {
      return;
    }
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', String(drag.slot)); } catch { /* ignore */ }
  });

  document.addEventListener('dragend', () => {
    $$('.dragging').forEach((el) => el.classList.remove('dragging'));
    clearDropMarks();
    drag = null;
  });

  document.addEventListener('dragover', (e) => {
    if (!drag || !S.connected || (e.target.closest && e.target.closest('.modal'))) return;
    const t = e.target;

    if (drag.type === 'device') {
      const tile = t.closest ? t.closest('.tile[data-tile]') : null;
      const grid = t.closest ? t.closest('.grid[data-room]') : null;
      const roomItem = t.closest ? t.closest('.room-item[data-room-filter]') : null;
      if (tile && Number(tile.dataset.tile) !== drag.slot) {
        e.preventDefault();
        clearDropMarks();
        const r = tile.getBoundingClientRect();
        const after = e.clientX > r.left + r.width / 2;
        tile.classList.add(after ? 'drop-after' : 'drop-before');
        drag.target = { kind: 'tile', slot: Number(tile.dataset.tile), room: roomFromKey(tile.dataset.room), after };
      } else if (grid && !tile) {
        e.preventDefault();
        clearDropMarks();
        grid.classList.add('drop-into');
        drag.target = { kind: 'room-end', room: roomFromKey(grid.dataset.room) };
      } else if (roomItem && roomItem.dataset.roomFilter !== 'all') {
        e.preventDefault();
        clearDropMarks();
        roomItem.classList.add('drop-into');
        drag.target = { kind: 'room-end', room: roomFromKey(roomItem.dataset.roomFilter) };
      }
    } else if (drag.type === 'room') {
      const roomItem = t.closest ? t.closest('.room-item[draggable="true"]') : null;
      if (roomItem && Number(roomItem.dataset.roomFilter) !== drag.slot) {
        e.preventDefault();
        clearDropMarks();
        const r = roomItem.getBoundingClientRect();
        const after = e.clientY > r.top + r.height / 2;
        roomItem.classList.add(after ? 'drop-after' : 'drop-before');
        drag.target = { kind: 'room-item', slot: Number(roomItem.dataset.roomFilter), after };
      }
    }
  });

  document.addEventListener('drop', (e) => {
    if (!drag || !drag.target || !S.connected || (e.target.closest && e.target.closest('.modal'))) return;
    e.preventDefault();
    const d = drag;
    const tg = d.target;
    drag = null;
    clearDropMarks();

    if (d.type === 'device') {
      if (tg.kind === 'tile') {
        const tileEl = document.querySelector(`.tile[data-tile="${tg.slot}"]`);
        const beforeSlot = tg.after ? (tileEl ? nextTileSlot(tileEl) : null) : tg.slot;
        moveDevice(d.slot, tg.room, beforeSlot);
      } else if (tg.kind === 'room-end') {
        moveDevice(d.slot, tg.room, null);
      }
    } else if (d.type === 'room') {
      const roomEl = document.querySelector(`.room-item[data-room-filter="${tg.slot}"]`);
      const beforeSlot = tg.after ? (roomEl ? nextRoomSlot(roomEl) : null) : tg.slot;
      moveRoom(d.slot, beforeSlot);
    }
  });
}

/* ================= тема ================= */

function updateThemeBtn() {
  const btn = $('#btnTheme');
  if (btn) btn.textContent = document.documentElement.dataset.theme === 'light' ? '☀️' : '🌙';
}

function toggleTheme() {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('theme', next); } catch { /* ignore */ }
  updateThemeBtn();
}

function toggleSidebar() {
  S.sidebarCollapsed = !S.sidebarCollapsed;
  try { localStorage.setItem('sidebarCollapsed', S.sidebarCollapsed ? '1' : '0'); } catch { /* ignore */ }
  render();
}

function toggleEditMode() {
  if (S.editMode) {
    S.editMode = false;
    render();
    return;
  }
  const html = `
    <div class="modal-head">
      <h3>Режим настройки</h3>
      <button class="icon-btn" type="button" data-close title="Закрыть">✕</button>
    </div>
    <div class="modal-body">
      <label class="field"><span>Пароль</span><input type="password" id="editPass" placeholder="Введите пароль" autocomplete="off"></label>
      <p class="hint">Пароль даёт доступ к изменению плиток, комнат, сценариев и правил.</p>
    </div>
    <div class="modal-foot"><span class="spacer"></span><button class="btn primary" type="button" id="editPassOk">Включить</button></div>
  `;
  openModal(html, (modal) => {
    const check = () => {
      const p = $('#editPass', modal).value;
      if (p === '3048') {
        S.editMode = true;
        closeModal();
        render();
        toast('Режим настройки включён', 'ok');
      } else {
        toast('Неверный пароль');
        const inp = $('#editPass', modal);
        inp.value = '';
        inp.focus();
      }
    };
    $('#editPassOk', modal).addEventListener('click', check);
    $('#editPass', modal).addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); check(); }
    });
  });
}

/* ================= события ================= */

function bindEvents() {
  $('#btnTheme').addEventListener('click', toggleTheme);
  const sbToggle = $('#btnSidebarToggle');
  if (sbToggle) sbToggle.addEventListener('click', toggleSidebar);
  const emToggle = $('#btnEditMode');
  if (emToggle) emToggle.addEventListener('click', toggleEditMode);
  $('#btnFind').addEventListener('click', () => { if (!S.finding) doFind(false); });
  const btnStatus = $('#btnStatus');
  if (btnStatus) {
    btnStatus.addEventListener('click', (e) => {
      e.stopPropagation();
      const dd = $('#statusDropdown');
      if (dd) dd.classList.toggle('open');
    });
  }
  document.addEventListener('click', (e) => {
    const dd = $('#statusDropdown');
    if (dd && !dd.contains(e.target)) dd.classList.remove('open');
  });
  $('#btnSettings').addEventListener('click', openSettingsModal);
  $('#btnAddDevice').addEventListener('click', () => openDeviceModal(null));
  $('#btnAddRoom').addEventListener('click', (e) => { e.stopPropagation(); openRoomModal(null); });
  $('#roomsHead').addEventListener('click', (e) => {
    if (e.target.closest('#btnAddRoom')) return;
    S.roomsCollapsed = !S.roomsCollapsed;
    try { localStorage.setItem('roomsCollapsed', S.roomsCollapsed ? '1' : '0'); } catch { /* ignore */ }
    renderSidebar();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });

  // сохранение введённого адреса и фокуса
  $('#content').addEventListener('input', (e) => {
    if (e.target && e.target.id === 'manualIp') S.manualIp = e.target.value;
  });
  $('#content').addEventListener('focusin', (e) => {
    if (e.target && e.target.id === 'manualIp') S.manualIpFocused = true;
  });
  $('#content').addEventListener('focusout', (e) => {
    if (e.target && e.target.id === 'manualIp') S.manualIpFocused = false;
  });

  // клики по кнопкам внутри содержимого
  $('#content').addEventListener('click', (e) => {
    const t = e.target;

    if (t.closest('#manualConnectForm') || t.closest('#rulesForm')) return;
    if (t.closest('#btnFindRetry')) { if (!S.finding) doFind(false); return; }

    if (t.closest('#emptyAddDevice')) { openDeviceModal(null); return; }
    if (t.closest('#emptyAddRoom')) { openRoomModal(null); return; }

    if (!S.connected) return;

    const roomTab = t.closest('[data-room-tab]');
    if (roomTab) { S.selectedRoom = roomTab.dataset.roomTab; if (S.view !== 'panel') S.view = 'panel'; render(); return; }

    const editRoom = t.closest('[data-edit-room]');
    if (editRoom) { openRoomModal(Number(editRoom.dataset.editRoom)); return; }

    const editDev = t.closest('[data-edit-device]');
    if (editDev) { openDeviceModal(Number(editDev.dataset.editDevice)); return; }
    const delDev = t.closest('[data-del-device]');
    if (delDev) { deleteDeviceConfirm(Number(delDev.dataset.delDevice)); return; }

    const editSen = t.closest('[data-edit-sensor]');
    if (editSen) { openSensorModal(Number(editSen.dataset.editSensor)); return; }
    const delSen = t.closest('[data-del-sensor]');
    if (delSen) { deleteSensorConfirm(Number(delSen.dataset.delSensor)); return; }

    const editEsp = t.closest('[data-edit-espnow]');
    if (editEsp) { openEspNowModal(Number(editEsp.dataset.editEspnow)); return; }
    const delEsp = t.closest('[data-del-espnow]');
    if (delEsp) { deleteEspNowConfirm(Number(delEsp.dataset.delEspnow)); return; }

    const editRly = t.closest('[data-edit-relay]');
    if (editRly) { openRelayModal(Number(editRly.dataset.editRelay)); return; }
    const delRly = t.closest('[data-del-relay]');
    if (delRly) { deleteRelayConfirm(Number(delRly.dataset.delRelay)); return; }

    const editScen = t.closest('[data-edit-scene]');
    if (editScen) { openSceneModal(Number(editScen.dataset.editScene)); return; }
    const runScen = t.closest('[data-run-scene]');
    if (runScen) { runScene(Number(runScen.dataset.runScene)); return; }

    const devSetBtn = t.closest('[data-devset]');
    if (devSetBtn) { openDeviceSettings(Number(devSetBtn.dataset.devset)); return; }

    const tile = t.closest('.tile[data-tile]');
    if (tile) {
      const slot = Number(tile.dataset.tile);
      if (t.closest('[data-edit]')) { openDeviceModal(slot); return; }
      const l = liveDev(slot);
      if (l && (l.s === 0 || l.s === 1)) toggleDevice(slot);
      else openDeviceModal(slot);
      return;
    }
  });

  $('#content').addEventListener('submit', async (e) => {
    if (e.target.id === 'manualConnectForm') {
      e.preventDefault();
      await connectManual($('#manualIp').value);
      return;
    }
    if (e.target.id === 'rulesForm') {
      e.preventDefault();
      await saveRulesFromForm(e.target);
    }
  });

  $('#content').addEventListener('change', async (e) => {
    const t = e.target;
    if (t.id === 'espOnToggle') {
      const c = S.config;
      if (!c) return;
      const slots = c.espnow.slots.map((s) => ({ slot: s.slot, name: s.name, node: s.node, metric: s.metric }));
      const ok = await saveEspNow(slots, t.checked);
      if (ok) toast(t.checked ? 'Приём ESP-NOW включён' : 'Приём ESP-NOW выключен', 'ok');
      else render();
      return;
    }
    if (t.dataset && t.dataset.sceneEn !== undefined) {
      const slot = Number(t.dataset.sceneEn);
      const on = t.checked;
      try {
        await api('setSceneEnabled', slot, on);
        if (S.config && S.config.scenes[slot]) S.config.scenes[slot].enabled = on;
        render();
        toast(on ? 'Сценарий включён' : 'Сценарий выключен', 'ok');
      } catch (err) {
        t.checked = !on;
        toast(err.message);
      }
    }
  });

  // боковая панель: навигация, комнаты, редактирование
  $('#nav').addEventListener('click', (e) => {
    const b = e.target.closest('[data-nav]');
    if (!b) return;
    S.view = b.dataset.nav;
    render();
  });

  $('#roomList').addEventListener('click', (e) => {
    const edit = e.target.closest('[data-edit-room]');
    if (edit) {
      e.stopPropagation();
      if (S.connected) openRoomModal(Number(edit.dataset.editRoom));
      return;
    }
    const item = e.target.closest('[data-room-filter]');
    if (!item || !S.connected) return;
    S.selectedRoom = item.dataset.roomFilter;
    if (S.view !== 'panel') S.view = 'panel';
    render();
  });

  const brandVersion = document.getElementById('brandVersion');
  if (brandVersion) {
    brandVersion.style.cursor = 'pointer';
    brandVersion.title = 'О программе';
    brandVersion.addEventListener('click', () => {
      openModal(`
        <div class="modal-head"><h3>О программе</h3></div>
        <div class="modal-body">
          <p>Программа «Умный дом» для панели SunnyDisplay.</p>
          <p><b>Версия программы:</b> ${esc(S.appVersion)}</p>
          <p><b>Совместимая прошивка SunnyDisplay:</b> ${esc((S.status && S.status.fw) || 'не определяется — на плате старая прошивка')}</p>
          <p class="muted">Папка прошивки дисплея: sunny-display (готовая прошивка — firmware/display/v1.30).</p>
          <p class="muted">Автор: Alximik, Нижнеудинск.</p>
          <div class="form-actions">
            <button class="btn ghost" type="button" id="aboutUpdate">Проверить обновления</button>
            <span class="hint" id="aboutUpdateStatus"></span>
          </div>
          <div class="modal-actions"><button class="btn primary" type="button" data-close>Закрыть</button></div>
        </div>
      `, (modal) => {
        const btn = modal.querySelector('#aboutUpdate');
        const status = modal.querySelector('#aboutUpdateStatus');
        if (!btn || !status) return;
        btn.addEventListener('click', async () => {
          btn.disabled = true;
          status.textContent = 'Проверка…';
          try {
            const info = await api('checkUpdate');
            if (!info || !info.configured) {
              status.textContent = 'Проверка обновлений не настроена: укажите репозиторий GitHub в поле updateRepo файла package.json.';
              return;
            }
            if (!info.available) {
              status.textContent = `Установлена последняя версия (${info.latest}).`;
              return;
            }
            if (!info.installer) {
              status.textContent = `Доступна новая версия ${info.latest}, но в релизе нет файла установщика. Скачайте установщик со страницы релиза вручную.`;
              return;
            }
            /* Новая версия есть — сразу скачиваем установщик и запускаем его. */
            status.textContent = `Доступна новая версия ${info.latest}. Скачивание обновления… 0%`;
            const off =
              window.espApi && typeof window.espApi.onUpdateProgress === 'function'
                ? window.espApi.onUpdateProgress((p) => {
                    if (!p) return;
                    if (p.phase === 'download') status.textContent = `Доступна новая версия ${info.latest}. Скачивание обновления… ${p.percent || 0}%`;
                    else if (p.phase === 'install') status.textContent = 'Установщик запущен. Программа закроется и обновится.';
                  })
                : () => {};
            try {
              const res = await api('downloadUpdate');
              status.textContent = `Установщик ${res && res.name ? res.name : ''} запущен. Программа закроется и обновится до версии ${res && res.version ? res.version : info.latest}.`;
            } finally {
              off();
            }
          } catch (err) {
            status.textContent = err.message;
          } finally {
            btn.disabled = false;
          }
        });
      });
    });
  }

  bindDragEvents();
}

async function deleteDeviceConfirm(slot) {
  const d = devBySlot(slot);
  if (!d) return;
  if (!confirm(`Удалить плитку «${d.label || 'Без названия'}» с платы?`)) return;
  try {
    await api('deleteDevice', slot);
    await reloadAfterChange();
    toast('Плитка удалена', 'ok');
  } catch (e) {
    toast(e.message);
  }
}

async function deleteSensorConfirm(slot) {
  const s = S.config.sensors.find((x) => x.slot === slot);
  if (!s || !s.name) return;
  if (!confirm(`Убрать датчик «${s.name}» с экрана платы?`)) return;
  try {
    await api('saveSensor', { slot, name: '', topic: '', unit: '' });
    await reloadAfterChange();
    toast('Датчик убран', 'ok');
  } catch (e) {
    toast(e.message);
  }
}

async function deleteEspNowConfirm(slot) {
  const c = S.config;
  if (!c) return;
  const s = c.espnow.slots.find((x) => x.slot === slot);
  if (!s) return;
  if (!confirm(`Убрать ESP-NOW датчик «${s.name || 'слот ' + (slot + 1)}»?`)) return;
  const slots = c.espnow.slots.map((x) => ({ slot: x.slot, name: x.name, node: x.node, metric: x.metric }));
  slots[slot] = { slot, name: '', node: -1, metric: 1 };
  const ok = await saveEspNow(slots, c.espnow.on);
  if (ok) toast('Слот ESP-NOW очищен', 'ok');
}

async function deleteRelayConfirm(slot) {
  const c = S.config;
  if (!c) return;
  const r = (c.espnow.relays || []).find((x) => x.slot === slot);
  if (!r) return;
  if (!confirm(`Убрать ESP-NOW реле «${r.name || 'слот ' + (slot + 1)}»?`)) return;
  const slots = (c.espnow.relays || []).map((x) => ({ slot: x.slot, name: x.name, node: x.node, idx: x.idx, gate: x.gate, thermEn: x.thermEn, thermInv: x.thermInv, thermThr: x.thermThr, thermHys: x.thermHys }));
  slots[slot] = { slot, name: '', node: -1, idx: 0, gate: false, thermEn: false, thermInv: false, thermThr: 0, thermHys: 0.5 };
  const ok = await saveRelays(slots);
  if (ok) toast('Слот ESP-NOW реле очищен', 'ok');
}

async function runScene(slot) {
  try {
    await api('runScene', slot);
    toast('Сценарий запущен', 'ok');
    setTimeout(poll, 500);
  } catch (e) {
    toast(e.message);
  }
}

async function saveRulesFromForm(form) {
  const rules = [];
  for (let i = 0; i < 8; i++) {
    const q = (f) => form.querySelector(`[data-rule="${i}"][data-f="${f}"]`);
    const thrRaw = q('thr').value.trim();
    const hysRaw = q('hys').value.trim();
    const thr = thrRaw === '' ? 0 : Number(thrRaw);
    const hys = hysRaw === '' ? 0 : Number(hysRaw);
    if (!Number.isFinite(thr)) return toast(`Правило ${i + 1}: порог должен быть числом`);
    if (!Number.isFinite(hys) || hys < 0) return toast(`Правило ${i + 1}: гистерезис должен быть числом не меньше 0`);
    rules.push({
      en: q('en').checked,
      sen: Number(q('sen').value) || 0,
      dir: Number(q('dir').value) === 1 ? 1 : 0,
      thr,
      hys,
      act: Number(q('act').value),
      actOn: Number(q('actOn').value) === 0 ? 0 : 1,
    });
  }
  try {
    await api('saveRules', rules);
    await reloadAfterChange();
    toast('Правила сохранены', 'ok');
  } catch (e) {
    toast(e.message);
  }
}

/* ================= запуск ================= */

async function init() {
  try {
    const t = localStorage.getItem('theme');
    if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  } catch { /* ignore */ }
  updateThemeBtn();
  try { S.sidebarCollapsed = localStorage.getItem('sidebarCollapsed') === '1'; } catch { /* ignore */ }
  try { S.roomsCollapsed = localStorage.getItem('roomsCollapsed') === '1'; } catch { /* ignore */ }

  if (window.espApi && typeof window.espApi.onProgress === 'function') {
    window.espApi.onProgress((p) => {
      if (!S.finding || !p || p.phase !== 'scan') return;
      S.scanInfo = p;
      updateFindingProgress();
    });
  }

  bindEvents();
  render();

  try {
    const saved = await api('saved');
    S.savedIp = (saved && saved.savedIp) || '';
    S.ip = (saved && saved.ip) || '';
  } catch { /* ignore */ }

  await doFind(true);
  pollTimer = setInterval(poll, 2000);
}

init();
