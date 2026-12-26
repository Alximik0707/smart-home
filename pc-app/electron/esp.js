'use strict';

/*
 * Клиент панели SunnyDisplay (ESP32, прошивка из source_v26.cpp).
 * Программа общается с платой напрямую по локальной сети (HTTP-порт 80):
 *   /jstatus              — живые значения (JSON)
 *   /dev, /set, /scen, /rules — страницы настроек, из которых читается конфигурация
 *   /saveDev, /clearDev, /saveRooms, /saveSen, /saveScen, /scenEn, /runScen,
 *   /saveRules, /save, /cmd, /bright, /noct — изменение настроек и команды
 */

const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');

const NDEV = 20;
const NROOM = 8;
const NSEN = 2;
const NESP = 8;
const NRLY = 8;
const NSCEN = 6;
const NRULE = 8;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/* ================= HTTP ================= */

function httpRequest({ host, port = 80, path, method = 'GET', body = null, timeout = 3000, headers = {} }) {
  return new Promise((resolve, reject) => {
    const data = body != null ? (Buffer.isBuffer(body) ? body : Buffer.from(body, 'utf8')) : null;
    const req = http.request(
      {
        host,
        port,
        path,
        method,
        agent: false,
        headers: {
          Connection: 'close',
          Accept: '*/*',
          ...(data ? { 'Content-Length': data.length } : {}),
          ...headers,
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString('utf8') }));
        res.on('error', reject);
      },
    );
    req.setTimeout(timeout, () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

/* Заливка прошивки файлом .bin на плату по адресу и порту (POST /update). */
async function uploadFirmwareTo(host, port, filePath, { timeout = 300000 } = {}) {
  const data = await fs.promises.readFile(filePath);
  const boundary = '----SmartHomeBoundary' + Math.random().toString(36).slice(2);
  const fileName = path.basename(filePath);
  const head = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="update"; filename="${fileName}"\r\nContent-Type: application/octet-stream\r\n\r\n`,
    'utf8',
  );
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8');
  const body = Buffer.concat([head, data, tail]);
  const r = await httpRequest({
    host,
    port: port || 80,
    path: '/update',
    method: 'POST',
    body,
    timeout,
    headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}` },
  });
  const text = String(r.text || '').trim();
  if (r.status !== 200) throw new Error(text || `Плата ответила кодом ${r.status}`);
  if (!/^ok\b/i.test(text)) throw new Error('Плата не приняла прошивку: ' + (text || 'нет ответа'));
  return text;
}

/* ================= разбор HTML платы ================= */

function reEsc(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function decodeHtml(s) {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|#39);/gi, (m, e) => {
    const k = e.toLowerCase();
    if (k === 'amp') return '&';
    if (k === 'lt') return '<';
    if (k === 'gt') return '>';
    if (k === 'quot') return '"';
    if (k === '#39') return "'";
    if (k[1] === 'x') return String.fromCodePoint(parseInt(k.slice(2), 16));
    return String.fromCodePoint(parseInt(k.slice(1), 10));
  });
}

function hasChecked(tag) {
  return /\schecked(?=[\s/>])/i.test(tag || '');
}

function getAttr(tag, name) {
  const m = String(tag).match(new RegExp(`\\b${reEsc(name)}\\s*=\\s*(?:'([^']*)'|"([^"]*)"|([^\\s>]+))`, 'i'));
  if (!m) return '';
  return decodeHtml(m[1] ?? m[2] ?? m[3] ?? '');
}

function findInput(html, attr, value) {
  const re = new RegExp(`<input\\b[^>]*\\b${attr}\\s*=\\s*(?:'${reEsc(value)}'|"${reEsc(value)}")[^>]*>`, 'i');
  const m = html.match(re);
  return m ? m[0] : null;
}

function inputBy(html, attr, value) {
  const tag = findInput(html, attr, value);
  if (!tag) return null;
  return { tag, value: getAttr(tag, 'value'), checked: hasChecked(tag) };
}

const inputById = (html, id) => inputBy(html, 'id', id);
const inputByName = (html, name) => inputBy(html, 'name', name);

function selectBy(html, attr, value) {
  const re = new RegExp(
    `<select\\b[^>]*\\b${attr}\\s*=\\s*(?:'${reEsc(value)}'|"${reEsc(value)}")[^>]*>([\\s\\S]*?)<\\/select>`,
    'i',
  );
  const m = html.match(re);
  if (!m) return null;
  const opt = m[1].match(/<option\b[^>]*\bselected\b[^>]*>/i);
  if (!opt) return null;
  return getAttr(opt[0], 'value');
}

const selectById = (html, id) => selectBy(html, 'id', id);
const selectByName = (html, name) => selectBy(html, 'name', name);

function textareaById(html, id) {
  const re = new RegExp(
    `<textarea\\b[^>]*\\bid\\s*=\\s*(?:'${reEsc(id)}'|"${reEsc(id)}")[^>]*>([\\s\\S]*?)<\\/textarea>`,
    'i',
  );
  const m = html.match(re);
  return m ? decodeHtml(m[1]) : null;
}

function parseDevPage(html) {
  const rooms = [];
  for (let r = 0; r < NROOM; r++) {
    const inp = inputById(html, 'rn' + r);
    rooms.push({ slot: r, name: inp ? decodeHtml(inp.value).trim() : '' });
  }

  const devices = [];
  for (let i = 0; i < NDEV; i++) {
    const dl = inputById(html, 'dl' + i);
    if (!dl) continue;
    const dt = inputById(html, 'dt' + i);
    const dc = inputById(html, 'dc' + i);
    const dp = inputById(html, 'dp' + i);
    const ic = inputById(html, 'dicv' + i);
    const sh = inputById(html, 'dsh' + i);
    const dr = selectById(html, 'dr' + i);
    const srcSel = selectById(html, 'dsrc' + i);
    const src = srcSel === null || srcSel === '' ? 0 : Number(srcSel);
    const safeSrc = Number.isFinite(src) && src >= 0 && src <= 2 ? src : 0;
    let link = -1;
    if (safeSrc === 1) {
      const v = selectById(html, 'dsen' + i);
      link = v === null || v === '' ? -1 : Number(v);
    } else if (safeSrc === 2) {
      const v = selectById(html, 'dsrl' + i);
      link = v === null || v === '' ? -1 : Number(v);
    }
    const room = dr === null || dr === '' ? -1 : Number(dr);
    devices.push({
      slot: i,
      label: dl.value,
      topic: dt ? dt.value : '',
      cmd: dc ? dc.value : '',
      pay: dp && dp.value ? dp.value : '1|0',
      icon: ic ? Number(ic.value) || 0 : 0,
      show: sh ? sh.checked : true,
      room: Number.isFinite(room) && room >= 0 && room < NROOM ? room : -1,
      src: safeSrc,
      link: Number.isFinite(link) && link >= 0 ? link : -1,
    });
  }

  const sensors = [];
  for (let i = 0; i < NSEN; i++) {
    const n = inputById(html, 'sn' + i);
    const t = inputById(html, 'st' + i);
    const u = inputById(html, 'su' + i);
    sensors.push({
      slot: i,
      name: n ? n.value : '',
      topic: t ? t.value : '',
      unit: u ? u.value : '',
    });
  }

  return { rooms, devices, sensors };
}

function parseEspLive(block) {
  const text = decodeHtml(String(block).replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
  const mm = text.match(/сейчас:\s*(-?\d+(?:[.,]\d+)?)\s*(C|%)/i);
  if (!mm) return null;
  const age = text.match(/(\d+)\s*с назад/);
  const batt = text.match(/батарея\s*(\d+)%/);
  return {
    value: Number(mm[1].replace(',', '.')),
    unit: mm[2],
    age: age ? Number(age[1]) : null,
    batt: batt ? Number(batt[1]) : null,
  };
}

function parseSetPage(html) {
  const val = (name) => {
    const i = inputByName(html, name);
    return i ? i.value : '';
  };
  const autoInp = inputByName(html, 'auto');
  const net = {
    lat: val('lat'),
    lon: val('lon'),
    tz: Number(selectByName(html, 'tz') ?? 8),
    shift: Number(val('shift')) || 0,
    brt: Number(val('brt')) || 60,
    nbr: Math.max(1, Math.min(50, Number(val('nbr')) || 6)),
    auto: autoInp ? autoInp.checked : false,
  };
  const mqtt = {
    server: val('mqsrv'),
    port: Number(val('mqport')) || 1883,
    user: val('mquser'),
  };

  const liveBlocks = [...html.matchAll(/margin:-4px 0 8px'>([\s\S]*?)<\/div>/g)].map((m) =>
    parseEspLive(m[1]),
  );
  const slots = [];
  for (let i = 0; i < NESP; i++) {
    const n = inputByName(html, 'e' + i + 'n');
    const d = inputByName(html, 'e' + i + 'd');
    const m = selectByName(html, 'e' + i + 'm');
    slots.push({
      slot: i,
      name: n ? n.value : '',
      node: d && d.value !== '' ? Number(d.value) : -1,
      metric: Number(m) === 2 ? 2 : 1,
      live: liveBlocks[i] || null,
    });
  }

  const relays = [];
  for (let i = 0; i < NRLY; i++) {
    const n = inputByName(html, 'y' + i + 'n');
    const d = inputByName(html, 'y' + i + 'd');
    const x = selectByName(html, 'y' + i + 'x');
    const m = inputByName(html, 'y' + i + 'm');
    const c = inputByName(html, 'y' + i + 'c');
    const inv = selectByName(html, 'y' + i + 'i');
    const t = inputByName(html, 'y' + i + 't');
    const g = inputByName(html, 'y' + i + 'g');
    relays.push({
      slot: i,
      name: n ? n.value : '',
      node: d && d.value !== '' ? Number(d.value) : -1,
      idx: x === null || x === '' ? 0 : Number(x),
      gate: m ? m.checked : false,
      thermEn: c ? c.checked : false,
      thermInv: inv === '1',
      thermThr: t && t.value !== '' ? Number(t.value) : 0,
      thermHys: g && g.value !== '' ? Number(g.value) : 0.5,
    });
  }

  const en = inputByName(html, 'en');
  return {
    net,
    mqtt,
    espnow: { on: en ? en.checked : false, slots, relays },
  };
}

function parseScenPage(html) {
  const scenes = [];
  for (let i = 0; i < NSCEN; i++) {
    const val = (id) => {
      const x = inputById(html, id);
      return x ? x.value : '';
    };
    const tglTag =
      (
        html.match(
          new RegExp(`<label\\b[^>]*\\bid\\s*=\\s*['"]tgl${i}['"][^>]*>\\s*<input\\b[^>]*>`, 'i'),
        ) || []
      )[0] || '';
    const inner = (tglTag.match(/<input\b[^>]*>/i) || [])[0] || '';
    let wday = 0;
    for (let k = 0; k < 7; k++) {
      const cb = inputById(html, `sw${i}_${k}`);
      if (cb && cb.checked) wday |= 1 << k;
    }
    scenes.push({
      slot: i,
      name: val('sn' + i),
      cmds: textareaById(html, 'sc' + i) ?? '',
      off: textareaById(html, 'so' + i) ?? '',
      start: val('ss' + i),
      stop: val('se' + i),
      dur: Number(val('sd' + i)) || 0,
      wday,
      condT: val('sct' + i),
      condV: val('scv' + i),
      condCmp: Number(selectById(html, 'scc' + i) ?? 0) || 0,
      icon: Number(val('icv' + i)) || 0,
      enabled: hasChecked(inner),
    });
  }
  return { scenes };
}

function parseRulesPage(html) {
  const rules = [];
  for (let i = 0; i < NRULE; i++) {
    const inp = (id) => {
      const x = inputById(html, id);
      return x ? x.value : '';
    };
    const en = inputById(html, 're' + i);
    const actSel = selectById(html, 'ra' + i);
    const actNum = actSel === null || actSel === '' ? NaN : Number(actSel);
    const roSel = selectById(html, 'ro' + i);
    rules.push({
      slot: i,
      en: en ? en.checked : false,
      sen: Number(selectById(html, 'rs' + i) ?? 0) || 0,
      dir: Number(selectById(html, 'rd' + i) ?? 0) === 1 ? 1 : 0,
      thr: parseFloat(inp('rt' + i)) || 0,
      hys: parseFloat(inp('rh' + i)) || 0,
      act: Number.isFinite(actNum) ? actNum : -1,
      actOn: roSel === '0' ? 0 : 1,
    });
  }
  return { rules };
}

/* ================= поиск платы в сети ================= */

async function probeHost(ip, { port = 80, timeout = 1200 } = {}) {
  try {
    const r = await httpRequest({ host: ip, port, path: '/jstatus', timeout });
    if (r.status !== 200) return null;
    const j = JSON.parse(r.text);
    if (!j || typeof j !== 'object') return null;
    if (!Array.isArray(j.dev) || typeof j.wifi === 'undefined' || typeof j.temp === 'undefined') return null;
    return j;
  } catch {
    return null;
  }
}

function localSubnets() {
  const out = [];
  const ifs = os.networkInterfaces();
  for (const list of Object.values(ifs)) {
    for (const a of list || []) {
      if (a.family !== 'IPv4' || a.internal) continue;
      if (a.address.startsWith('169.254.')) continue;
      const parts = a.address.split('.').map(Number);
      if (parts.length !== 4) continue;
      const maskParts = String(a.netmask || '255.255.255.0').split('.').map(Number);
      let prefix = maskParts.reduce((n, o) => n + ((o >>> 0).toString(2).match(/1/g) || []).length, 0);
      if (prefix < 24) prefix = 24; // не сканируем подсети больше 254 адресов
      if (prefix > 30) continue;
      const size = 2 ** (32 - prefix);
      const own = ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
      const base = (own & ~(size - 1)) >>> 0;
      for (let i = 1; i < size - 1; i++) {
        const h = (base + i) >>> 0;
        const s = `${(h >>> 24) & 255}.${(h >>> 16) & 255}.${(h >>> 8) & 255}.${h & 255}`;
        if (!out.includes(s)) out.push(s);
      }
    }
  }
  return out;
}

function tcpOpen(ip, port, timeout) {
  return new Promise((resolve) => {
    const s = net.connect({ host: ip, port });
    let done = false;
    const fin = (ok) => {
      if (done) return;
      done = true;
      s.destroy();
      resolve(ok);
    };
    s.setTimeout(timeout, () => fin(false));
    s.once('connect', () => fin(true));
    s.once('error', () => fin(false));
  });
}

async function mapLimit(items, limit, fn) {
  const list = items.slice();
  let i = 0;
  const workers = new Array(Math.min(limit, list.length)).fill(0).map(async () => {
    while (i < list.length) {
      const ix = i++;
      await fn(list[ix], ix);
    }
  });
  await Promise.all(workers);
}

/**
 * Ищет плату SunnyDisplay в локальной сети.
 * Сначала проверяет сохранённый адрес и 192.168.4.1 (режим точки доступа),
 * затем сканирует подсеть компьютера.
 */
async function discover({ savedIp = null, port = 80, onProgress = null } = {}) {
  const seen = new Set();
  const results = [];
  const tryIp = async (ip, timeout) => {
    if (!ip || seen.has(ip)) return;
    seen.add(ip);
    const j = await probeHost(ip, { port, timeout });
    if (j) results.push({ ip, status: j });
  };
  const pick = () => {
    if (!results.length) return null;
    return results.find((r) => r.status.wifi === 1) || results[0];
  };

  // 1. Быстрая проверка известных адресов
  const quick = [];
  if (savedIp) quick.push(savedIp);
  if (port === 80) quick.push('192.168.4.1');
  await mapLimit(quick, 2, (ip) => tryIp(ip, 1500));
  let best = pick();
  if (best && best.status.wifi === 1) return best;

  // 2. Сканирование подсети
  const hosts = localSubnets().filter((h) => !seen.has(h));
  const total = hosts.length;
  let done = 0;
  if (onProgress && total) onProgress({ phase: 'scan', done: 0, total });
  await mapLimit(hosts, 96, async (ip) => {
    const open = await tcpOpen(ip, port, 280);
    if (open) await tryIp(ip, 1500);
    done++;
    if (onProgress && (done % 16 === 0 || done === total)) onProgress({ phase: 'scan', done, total });
  });

  best = pick();
  return best;
}

/* ================= клиент платы ================= */

class EspClient {
  constructor({ ip = null, port = 80 } = {}) {
    this.ip = ip;
    this.port = port;
    this._queue = Promise.resolve();
    this.lastSeen = 0;
  }

  _enqueue(fn) {
    const run = this._queue.then(fn, fn);
    this._queue = run.then(
      () => {},
      () => {},
    );
    return run;
  }

  request(path, opts = {}) {
    return this._enqueue(() => {
      if (!this.ip) return Promise.reject(new Error('Плата не найдена'));
      return httpRequest({ host: this.ip, port: this.port, timeout: 4000, ...opts, path });
    });
  }

  async getText(path, opts = {}) {
    const r = await this.request(path, opts);
    if (r.status !== 200) throw new Error(`Плата ответила кодом ${r.status}`);
    return r.text;
  }

  qs(params) {
    const p = [];
    for (const [k, v] of Object.entries(params)) {
      if (v === undefined || v === null) continue;
      p.push(encodeURIComponent(k) + '=' + encodeURIComponent(String(v)));
    }
    return p.join('&');
  }

  /* ---------- живые данные ---------- */

  async jstatus(timeout = 2500) {
    const text = await this.getText('/jstatus', { timeout });
    let j;
    try {
      j = JSON.parse(text);
    } catch {
      throw new Error('Плата прислала неверный ответ');
    }
    if (!j || !Array.isArray(j.dev)) throw new Error('Плата прислала неверный ответ');
    this.lastSeen = Date.now();
    return j;
  }

  /* ---------- чтение конфигурации ---------- */

  async readDev() {
    return parseDevPage(await this.getText('/dev', { timeout: 9000 }));
  }

  async readSet() {
    // первая загрузка /set после включения платы запускает скан Wi-Fi — даём запас времени
    return parseSetPage(await this.getText('/set', { timeout: 20000 }));
  }

  async readScenes() {
    return parseScenPage(await this.getText('/scen', { timeout: 9000 })).scenes;
  }

  async readRules() {
    return parseRulesPage(await this.getText('/rules', { timeout: 9000 })).rules;
  }

  async readConfig() {
    const dev = await this.readDev();
    const set = await this.readSet();
    const scenes = await this.readScenes();
    const rules = await this.readRules();
    return {
      rooms: dev.rooms,
      devices: dev.devices,
      sensors: dev.sensors,
      net: set.net,
      mqtt: set.mqtt,
      espnow: set.espnow,
      scenes,
      rules,
      limits: { devices: NDEV, rooms: NROOM, sensors: NSEN, espnow: NESP, relays: NRLY, scenes: NSCEN, rules: NRULE },
    };
  }

  /* ---------- команды ---------- */

  async command(slot, on) {
    let text;
    try {
      text = await this.getText(`/cmd?i=${encodeURIComponent(slot)}&v=${on ? 1 : 0}`, { timeout: 6000 });
    } catch (e) {
      if (/кодом 400/.test(e.message)) text = 'fail'; // прошивка отвечает 400 fail, если MQTT не подключён
      else throw e;
    }
    if (text !== 'ok') {
      throw new Error('Плата не смогла переключить. Проверьте, что MQTT-брокер подключён.');
    }
  }

  // Таймер плитки: go = 1 — сохранить и запустить, 2 — отменить, 0 — только сохранить.
  async timer(t) {
    const params = {
      i: t.slot,
      a: t.act ? 1 : 0,
      m: Math.max(0, Math.min(1440, Number(t.min) || 0)),
      ct: t.condT || '',
      cv: t.condV || '',
      cc: Number(t.condCmp) || 0,
      go: t.go === undefined ? 0 : Number(t.go),
    };
    const r = await this.request('/tmrSet?' + this.qs(params), { timeout: 9000 });
    if (r.status !== 200) throw new Error(r.text || 'Плата не смогла сохранить таймер');
    return true;
  }

  /* ---------- плитки ---------- */

  async saveDevice(dev) {
    const params = {
      l: dev.label || '',
      t: dev.topic || '',
      c: dev.cmd || '',
      p: dev.pay || '1|0',
      ix: Number(dev.icon) || 0,
      sh: dev.show ? 1 : 0,
      r: dev.room === undefined || dev.room === null ? -1 : Number(dev.room),
      s: Number(dev.src) >= 0 && Number(dev.src) <= 2 ? Number(dev.src) : 0,
      sl: dev.link === undefined || dev.link === null || dev.link === '' ? -1 : Number(dev.link),
    };
    const isNew = dev.slot === null || dev.slot === undefined || Number(dev.slot) < 0;
    if (!isNew) params.i = Number(dev.slot);
    const text = await this.getText('/saveDev?' + this.qs(params), { timeout: 9000 });
    if (text === 'nofree') throw new Error('Нет свободных слотов: на плате уже 20 плиток');
    if (text !== 'ok') throw new Error('Плата не сохранила плитку: ' + text);
  }

  async deleteDevice(slot) {
    const text = await this.getText(`/clearDev?i=${encodeURIComponent(slot)}`, { timeout: 9000 });
    if (text !== 'ok') throw new Error('Плата не убрала плитку: ' + text);
  }

  /* ---------- комнаты ---------- */

  async _saveRooms(names) {
    const q = [];
    for (let r = 0; r < NROOM; r++) q.push(`n${r}=${encodeURIComponent(names[r] || '')}`);
    const text = await this.getText('/saveRooms?' + q.join('&'), { timeout: 9000 });
    if (text !== 'ok') throw new Error('Плата не сохранила комнаты: ' + text);
  }

  async saveRoom({ slot = null, name }) {
    const dev = await this.readDev();
    const names = dev.rooms.map((r) => r.name);
    const n = String(name ?? '').trim();
    if (!n) throw new Error('Введите название комнаты');
    if (n.length > 40) throw new Error('Слишком длинное название комнаты');
    let idx = slot;
    const dup = names.findIndex((x, i) => x && x.toLowerCase() === n.toLowerCase() && i !== idx);
    if (dup >= 0) throw new Error('Комната с таким названием уже есть');
    if (idx === null || idx === undefined) {
      idx = names.findIndex((x) => !x);
      if (idx < 0) throw new Error('На плате уже 8 комнат — больше нельзя');
    }
    if (idx < 0 || idx >= NROOM) throw new Error('Комната не найдена');
    names[idx] = n;
    await this._saveRooms(names);
    return idx;
  }

  async deleteRoom(slot) {
    const dev = await this.readDev();
    const names = dev.rooms.map((r) => r.name);
    if (slot < 0 || slot >= NROOM || !names[slot]) throw new Error('Комната не найдена');
    names[slot] = '';
    await this._saveRooms(names);
  }

  async moveRoom({ slot, beforeSlot = null }) {
    const dev = await this.readDev();
    const names = dev.rooms.map((r) => r.name);
    if (slot < 0 || slot >= NROOM || !names[slot]) throw new Error('Комната не найдена');
    if (beforeSlot === slot) return;

    const idxs = [];
    for (let r = 0; r < NROOM; r++) if (names[r]) idxs.push(r);
    const order = idxs.slice(); // порядок старых индексов комнат
    const from = order.indexOf(slot);
    order.splice(from, 1);
    if (beforeSlot !== null && beforeSlot !== undefined) {
      const to = order.indexOf(beforeSlot);
      if (to < 0) throw new Error('Комната для вставки не найдена');
      order.splice(to, 0, slot);
    } else {
      order.push(slot);
    }

    const newNames = names.slice();
    idxs.forEach((idx, k) => {
      newNames[idx] = names[order[k]];
    });

    const map = new Map(); // старый индекс комнаты -> новый индекс
    order.forEach((oldIdx, k) => map.set(oldIdx, idxs[k]));

    await this._saveRooms(newNames);
    for (const d of dev.devices) {
      if (d.room >= 0 && map.has(d.room) && map.get(d.room) !== d.room) {
        await this.saveDevice({ ...d, room: map.get(d.room) });
      }
    }
  }

  /* ---------- перемещение плиток ---------- */

  async moveDevice({ slot, room = -1, beforeSlot = null }) {
    const dev = await this.readDev();
    if (beforeSlot === slot) return;
    const target = dev.devices.find((d) => d.slot === slot);
    if (!target) throw new Error('Плитка не найдена');
    const hasRoom = (r) => typeof r === 'number' && r >= 0 && r < NROOM && !!dev.rooms[r] && !!dev.rooms[r].name;
    room = hasRoom(Number(room)) ? Number(room) : -1;
    if (beforeSlot !== null && beforeSlot !== undefined) {
      if (!dev.devices.some((d) => d.slot === beforeSlot)) throw new Error('Плитка для вставки не найдена');
    }

    const all = dev.devices.slice();
    const origRoom = new Map(all.map((d) => [d.slot, hasRoom(d.room) ? d.room : -1]));
    const groups = new Map(); // ключ: индекс комнаты или -1
    for (const d of all) {
      const key = hasRoom(d.room) ? d.room : -1;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(d);
    }
    for (const list of groups.values()) list.sort((a, b) => a.slot - b.slot);
    for (const list of groups.values()) {
      const ix = list.indexOf(target);
      if (ix >= 0) {
        list.splice(ix, 1);
        break;
      }
    }
    target.room = room;
    let placed = false;
    if (beforeSlot !== null && beforeSlot !== undefined) {
      for (const list of groups.values()) {
        const ix = list.findIndex((d) => d.slot === beforeSlot);
        if (ix >= 0) {
          list.splice(ix, 0, target);
          placed = true;
          break;
        }
      }
    }
    if (!placed) {
      if (!groups.has(room)) groups.set(room, []);
      groups.get(room).push(target);
    }

    // Желаемый общий порядок: комнаты по индексу, затем «без комнаты»
    const keys = [...groups.keys()].filter((k) => k !== -1).sort((a, b) => a - b);
    if (groups.has(-1)) keys.push(-1);
    const order = [];
    for (const k of keys) order.push(...groups.get(k));

    // Занятые слоты остаются тем же набором, меняется только то, кто в каком слоте
    const occupied = all.map((d) => d.slot).sort((a, b) => a - b);
    const oldToNew = new Map();
    const writes = [];
    order.forEach((d, k) => {
      const newSlot = occupied[k];
      oldToNew.set(d.slot, newSlot);
      if (newSlot !== d.slot || d.room !== (origRoom.get(d.slot) ?? -1)) writes.push({ ...d, slot: newSlot });
    });

    for (const d of writes) await this.saveDevice(d);

    // Если слоты поменялись, переназначаем действия правил на те же устройства
    if ([...oldToNew.entries()].some(([o, n]) => o !== n)) {
      const rules = await this.readRules();
      let changed = false;
      for (const r of rules) {
        if (r.act >= 0 && oldToNew.has(r.act)) {
          const na = oldToNew.get(r.act);
          if (na !== r.act) {
            r.act = na;
            changed = true;
          }
        }
      }
      if (changed) await this.saveRules(rules);
    }
  }

  /* ---------- крупные датчики ---------- */

  async saveSensor({ slot, name = '', topic = '', unit = '' }) {
    const params = { i: Number(slot), n: name || '', t: topic || '', u: unit || '' };
    const text = await this.getText('/saveSen?' + this.qs(params), { timeout: 9000 });
    if (text !== 'ok') throw new Error('Плата не сохранила датчик: ' + text);
  }

  /* ---------- ESP-NOW ---------- */

  async saveEspNow({ enabled, slots }) {
    const params = { espnowForm: 1 };
    if (enabled) params.en = 1; // прошивка включает приём по самому факту наличия параметра en
    for (let i = 0; i < NESP; i++) {
      const s = (slots && slots[i]) || {};
      const node = s.node === null || s.node === undefined || s.node === '' ? -1 : Number(s.node);
      params[`e${i}n`] = s.name || '';
      params[`e${i}d`] = Number.isFinite(node) && node >= 0 && node <= 255 ? node : -1;
      params[`e${i}m`] = Number(s.metric) === 2 ? 2 : 1;
    }
    await this._postSave(params);
  }

  async saveRelays({ slots }) {
    const params = { rlyForm: 1 };
    for (let i = 0; i < NRLY; i++) {
      const s = (slots && slots[i]) || {};
      const node = s.node === null || s.node === undefined || s.node === '' ? -1 : Number(s.node);
      params[`y${i}n`] = s.name || '';
      params[`y${i}d`] = Number.isFinite(node) && node >= 0 && node <= 255 ? node : -1;
      params[`y${i}x`] = Number(s.idx) === 1 ? 1 : 0;
      if (s.gate) params[`y${i}m`] = 1;
      if (!s.gate) {
        if (s.thermEn) params[`y${i}c`] = 1;
        params[`y${i}i`] = s.thermInv ? 1 : 0;
        params[`y${i}t`] = Number(s.thermThr) || 0;
        params[`y${i}g`] = Number(s.thermHys) || 0.5;
      }
    }
    await this._postSave(params);
  }

  /* ---------- сохранение настроек с перезагрузкой платы ---------- */

  async saveMqtt({ server = '', port = 1883, user = '', pass = '' }) {
    const params = {
      mqsrv: String(server || '').trim(),
      mqport: Number(port) || 1883,
      mquser: String(user || '').trim(),
    };
    if (pass) params.mqpass = pass; // пусто — пароль не меняется
    await this._postSave(params);
  }

  async saveNet({ lat, lon, tz, shift, auto, brt, nbr }) {
    const params = {
      lat: String(lat ?? '').trim(),
      lon: String(lon ?? '').trim(),
      tz: Number(tz) || 0,
      shift: Number(shift) || 0,
      auto: auto ? 1 : 0,
      brt: Number(brt) || 60,
      nbr: Math.max(1, Math.min(50, Math.round(Number(nbr) || 6))),
    };
    await this._postSave(params);
  }

  async saveWifi({ ssid = '', pass = '' }) {
    const params = {};
    const s = String(ssid || '').trim();
    const p = String(pass || '');
    if (s) params.ssid_manual = s;
    if (p) params.pass = p;
    if (!Object.keys(params).length) throw new Error('Введите SSID или пароль');
    await this.request('/save', { method: 'POST', body: this.qs(params), timeout: 15000 });
  }

  async uploadFirmware(filePath) {
    if (!this.ip) throw new Error('Плата не найдена');
    return uploadFirmwareTo(this.ip, this.port, filePath);
  }

  /* ---------- SD-карта ---------- */

  async sdList(timeout = 8000) {
    const text = await this.getText('/sdlist', { timeout });
    let j;
    try {
      j = JSON.parse(text);
    } catch {
      throw new Error('Плата прислала неверный список файлов SD');
    }
    if (!j || typeof j !== 'object' || !Array.isArray(j.files)) {
      throw new Error('Плата не прислала список файлов SD (нужна прошивка 1.30 или новее)');
    }
    return {
      sd: !!j.sd,
      total: Number(j.total) || 0,
      used: Number(j.used) || 0,
      free: Number(j.free) || 0,
      files: j.files
        .map((f) => ({ name: String((f && f.n) || ''), size: Number(f && f.s) || 0 }))
        .filter((f) => f.name),
    };
  }

  async sdDownloadText(name, timeout = 30000) {
    const n = String(name || '').trim();
    if (!n) throw new Error('Не указано имя файла на SD');
    const r = await this.request('/sddl?n=' + encodeURIComponent(n), { timeout });
    if (r.status !== 200) throw new Error(r.text || `Плата ответила кодом ${r.status}`);
    return r.text;
  }

  async sdFlash(timeout = 120000) {
    const r = await this.request('/sdfw', { timeout });
    if (r.status !== 200) throw new Error(r.text || `Плата ответила кодом ${r.status}`);
    await this._waitReboot();
    return r.text;
  }

  async sdDelete(name, timeout = 10000) {
    const n = String(name || '').trim();
    if (!n) throw new Error('Не указано имя файла на SD');
    const r = await this.request('/sdrm?n=' + encodeURIComponent(n), { timeout });
    if (r.status !== 200) throw new Error(r.text || `Плата ответила кодом ${r.status}`);
    return true;
  }

  async sdDeleteAll(timeout = 30000) {
    const r = await this.request('/sdrmall', { timeout });
    if (r.status !== 200) throw new Error(r.text || `Плата ответила кодом ${r.status}`);
    return r.text;
  }

  /* ---------- экспорт и импорт настроек ---------- */

  async exportData() {
    const cfg = await this.readConfig();
    let firmware = '';
    let ssid = '';
    try {
      const js = await this.jstatus();
      firmware = js.fw || '';
      ssid = js.ssid || '';
    } catch {
      /* версия прошивки и SSID не обязательны */
    }
    return {
      app: 'Умный дом',
      format: 1,
      exportedAt: new Date().toISOString(),
      firmware,
      wifi: { ssid },
      mqtt: { server: cfg.mqtt.server, port: cfg.mqtt.port, user: cfg.mqtt.user },
      net: {
        lat: cfg.net.lat,
        lon: cfg.net.lon,
        tz: cfg.net.tz,
        shift: cfg.net.shift,
        auto: cfg.net.auto,
        brt: cfg.net.brt,
        nbr: cfg.net.nbr,
      },
      sensors: cfg.sensors.map((s) => ({ slot: s.slot, name: s.name, topic: s.topic, unit: s.unit })),
      espnow: {
        enabled: !!cfg.espnow.on,
        slots: cfg.espnow.slots.map((s) => ({ slot: s.slot, name: s.name, node: s.node, metric: s.metric })),
        relays: cfg.espnow.relays.map((r) => ({
          slot: r.slot,
          name: r.name,
          node: r.node,
          idx: r.idx,
          gate: r.gate,
          thermEn: r.thermEn,
          thermInv: r.thermInv,
          thermThr: r.thermThr,
          thermHys: r.thermHys,
        })),
      },
      rooms: cfg.rooms.map((r) => ({ slot: r.slot, name: r.name })),
      devices: cfg.devices.map((d) => ({
        slot: d.slot,
        label: d.label,
        topic: d.topic,
        cmd: d.cmd,
        pay: d.pay,
        icon: d.icon,
        show: d.show,
        room: d.room,
        src: d.src,
        link: d.link,
      })),
      scenes: cfg.scenes.map((s) => ({
        slot: s.slot,
        name: s.name,
        cmds: s.cmds,
        off: s.off,
        start: s.start,
        stop: s.stop,
        dur: s.dur,
        wday: s.wday,
        condT: s.condT,
        condV: s.condV,
        condCmp: s.condCmp,
        icon: s.icon,
        enabled: s.enabled,
      })),
      rules: cfg.rules.map((r) => ({
        slot: r.slot,
        en: r.en,
        sen: r.sen,
        dir: r.dir,
        thr: r.thr,
        hys: r.hys,
        act: r.act,
        actOn: r.actOn,
      })),
    };
  }

  async importData(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('Файл не похож на настройки умного дома');
    }
    if (data.format !== undefined && Number(data.format) !== 1) {
      throw new Error('Формат файла настроек не поддерживается');
    }
    const keys = ['rooms', 'devices', 'scenes', 'rules', 'sensors', 'net', 'mqtt', 'wifi', 'espnow'].filter((k) =>
      data[k] && typeof data[k] === 'object',
    );
    if (!keys.length) throw new Error('В файле нет комнат, плиток, сценариев или правил');
    const cur = await this.readConfig();
    const summary = { rooms: 0, devices: 0, scenes: 0, rules: 0, sensors: 0, espnow: 0, relays: 0, mqtt: 0, net: 0, wifi: 0 };

    if (Array.isArray(data.rooms)) {
      const names = cur.rooms.map((r) => r.name);
      const next = names.map(() => '');
      for (const r of data.rooms) {
        const s = Number(r && r.slot);
        if (Number.isInteger(s) && s >= 0 && s < NROOM) next[s] = String((r && r.name) || '').trim();
      }
      if (next.some((n, i) => n !== names[i])) {
        await this._saveRooms(next);
        summary.rooms = next.filter(Boolean).length;
      }
    }

    if (Array.isArray(data.devices)) {
      const want = new Map();
      for (const d of data.devices) {
        const s = Number(d && d.slot);
        if (Number.isInteger(s) && s >= 0 && s < NDEV) want.set(s, d);
      }
      for (const cd of cur.devices) {
        if (!want.has(cd.slot)) {
          await this.deleteDevice(cd.slot);
          summary.devices++;
        }
      }
      for (const [slot, d] of want) {
        const room = Number(d.room);
        const src = Number(d.src);
        await this.saveDevice({
          slot,
          label: String(d.label || ''),
          topic: String(d.topic || ''),
          cmd: String(d.cmd || ''),
          pay: String(d.pay || '1|0'),
          icon: Number(d.icon) || 0,
          show: d.show !== false,
          room: Number.isInteger(room) && room >= -1 && room < NROOM ? room : -1,
          src: src >= 0 && src <= 2 ? src : 0,
          link: d.link === undefined || d.link === null || d.link === '' ? -1 : Number(d.link),
        });
        summary.devices++;
      }
    }

    if (Array.isArray(data.scenes)) {
      const bySlot = new Map();
      for (const s of data.scenes) {
        const i = Number(s && s.slot);
        if (Number.isInteger(i) && i >= 0 && i < NSCEN) bySlot.set(i, s);
      }
      for (let i = 0; i < NSCEN; i++) {
        const s = bySlot.get(i) || {};
        await this.saveScene({
          slot: i,
          name: String(s.name || ''),
          cmds: String(s.cmds || ''),
          off: String(s.off || ''),
          start: String(s.start || ''),
          stop: String(s.stop || ''),
          dur: Number(s.dur) || 0,
          wday: Number(s.wday) || 0,
          condT: String(s.condT || ''),
          condV: String(s.condV || ''),
          condCmp: Number(s.condCmp) || 0,
          icon: Number(s.icon) || 0,
          enabled: !!s.enabled,
        });
        if (s.name || s.cmds) summary.scenes++;
      }
    }

    if (Array.isArray(data.rules)) {
      const bySlot = new Map();
      for (const r of data.rules) {
        const i = Number(r && r.slot);
        if (Number.isInteger(i) && i >= 0 && i < NRULE) bySlot.set(i, r);
      }
      const rules = [];
      for (let i = 0; i < NRULE; i++) {
        const r = bySlot.get(i) || {};
        const act = r.act === undefined || r.act === null || r.act === '' ? -1 : Number(r.act);
        rules.push({
          slot: i,
          en: !!r.en,
          sen: Number(r.sen) || 0,
          dir: Number(r.dir) === 1 ? 1 : 0,
          thr: Number(r.thr) || 0,
          hys: Number(r.hys) || 0.5,
          act: Number.isFinite(act) ? act : -1,
          actOn: Number(r.actOn) === 0 ? 0 : 1,
        });
      }
      await this.saveRules(rules);
      summary.rules = rules.filter((r) => r.en).length;
    }

    if (Array.isArray(data.sensors)) {
      const bySlot = new Map();
      for (const s of data.sensors) {
        const i = Number(s && s.slot);
        if (Number.isInteger(i) && i >= 0 && i < NSEN) bySlot.set(i, s);
      }
      for (let i = 0; i < NSEN; i++) {
        const s = bySlot.get(i) || {};
        const name = String(s.name || '');
        const topic = String(s.topic || '');
        const unit = String(s.unit || '');
        const have = cur.sensors.find((x) => x.slot === i) || { name: '', topic: '', unit: '' };
        if (name !== have.name || topic !== have.topic || unit !== have.unit) {
          await this.saveSensor({ slot: i, name, topic, unit });
          summary.sensors++;
        }
      }
    }

    if (data.espnow && typeof data.espnow === 'object' && Array.isArray(data.espnow.slots)) {
      const bySlot = new Map();
      for (const s of data.espnow.slots) {
        const i = Number(s && s.slot);
        if (Number.isInteger(i) && i >= 0 && i < NESP) bySlot.set(i, s);
      }
      const slots = [];
      for (let i = 0; i < NESP; i++) {
        const s = bySlot.get(i) || {};
        const node = s.node === null || s.node === undefined || s.node === '' ? -1 : Number(s.node);
        slots.push({
          slot: i,
          name: String(s.name || ''),
          node: Number.isInteger(node) && node >= 0 && node <= 255 ? node : -1,
          metric: Number(s.metric) === 2 ? 2 : 1,
        });
      }
      const enabled = !!data.espnow.enabled;
      const curSlots = cur.espnow.slots.map((s) => ({ slot: s.slot, name: s.name, node: s.node, metric: s.metric }));
      if (enabled !== !!cur.espnow.on || JSON.stringify(slots) !== JSON.stringify(curSlots)) {
        await this.saveEspNow({ enabled, slots });
        summary.espnow = slots.filter((s) => s.name || s.node >= 0).length;
      }
    }

    if (data.espnow && typeof data.espnow === 'object' && Array.isArray(data.espnow.relays)) {
      const bySlot = new Map();
      for (const r of data.espnow.relays) {
        const i = Number(r && r.slot);
        if (Number.isInteger(i) && i >= 0 && i < NRLY) bySlot.set(i, r);
      }
      const slots = [];
      for (let i = 0; i < NRLY; i++) {
        const r = bySlot.get(i) || {};
        const node = r.node === null || r.node === undefined || r.node === '' ? -1 : Number(r.node);
        slots.push({
          slot: i,
          name: String(r.name || ''),
          node: Number.isInteger(node) && node >= 0 && node <= 255 ? node : -1,
          idx: Number(r.idx) === 1 ? 1 : 0,
          gate: !!r.gate,
          thermEn: !!r.thermEn,
          thermInv: !!r.thermInv,
          thermThr: Number(r.thermThr) || 0,
          thermHys: Number(r.thermHys) > 0 ? Number(r.thermHys) : 0.5,
        });
      }
      const curRelays = cur.espnow.relays.map((r) => ({
        slot: r.slot,
        name: r.name,
        node: r.node,
        idx: r.idx,
        gate: r.gate,
        thermEn: r.thermEn,
        thermInv: r.thermInv,
        thermThr: r.thermThr,
        thermHys: r.thermHys,
      }));
      if (JSON.stringify(slots) !== JSON.stringify(curRelays)) {
        await this.saveRelays({ slots });
        summary.relays = slots.filter((r) => r.name || r.node >= 0).length;
      }
    }

    if (data.mqtt && typeof data.mqtt === 'object') {
      const server = String(data.mqtt.server || '').trim();
      const port = Number(data.mqtt.port) || 1883;
      const user = String(data.mqtt.user || '').trim();
      if (server !== cur.mqtt.server || port !== cur.mqtt.port || user !== cur.mqtt.user) {
        await this.saveMqtt({ server, port, user }); // пароль не меняется
        summary.mqtt = 1;
      }
    }

    if (data.net && typeof data.net === 'object') {
      const want = {
        lat: String(data.net.lat ?? '').trim(),
        lon: String(data.net.lon ?? '').trim(),
        tz: Number(data.net.tz) || 0,
        shift: Number(data.net.shift) || 0,
        auto: !!data.net.auto,
        brt: Math.max(5, Math.min(100, Math.round(Number(data.net.brt) || 60))),
        nbr: Math.max(1, Math.min(50, Math.round(Number(data.net.nbr) || 6))),
      };
      const have = {
        lat: String(cur.net.lat ?? '').trim(),
        lon: String(cur.net.lon ?? '').trim(),
        tz: cur.net.tz,
        shift: cur.net.shift,
        auto: !!cur.net.auto,
        brt: cur.net.brt,
        nbr: cur.net.nbr,
      };
      if (JSON.stringify(want) !== JSON.stringify(have)) {
        await this.saveNet(want);
        summary.net = 1;
      }
    }

    // Wi-Fi меняем последним: после смены сети плата может уйти в другую сеть
    if (data.wifi && typeof data.wifi === 'object' && String(data.wifi.ssid || '').trim()) {
      const ssid = String(data.wifi.ssid).trim();
      let curSsid = '';
      try {
        curSsid = (await this.jstatus()).ssid || '';
      } catch {
        /* текущую сеть узнать не удалось — меняем, если SSID в файле задан */
      }
      if (ssid !== curSsid) {
        await this._postSave({ ssid_manual: ssid }); // пароль Wi-Fi не меняется
        summary.wifi = 1;
      }
    }

    return summary;
  }

  async _postSave(params) {
    try {
      await this.request('/save', { method: 'POST', body: this.qs(params), timeout: 15000 });
    } catch {
      // плата могла перезагрузиться, не успев ответить — проверяем ниже
    }
    await this._waitReboot();
  }

  async _waitReboot(timeoutMs = 35000) {
    const t0 = Date.now();
    await sleep(1500);
    while (Date.now() - t0 < timeoutMs) {
      const j = await probeHost(this.ip, { port: this.port, timeout: 1500 });
      if (j) {
        this.lastSeen = Date.now();
        return j;
      }
      await sleep(500);
    }
    throw new Error('Плата не ответила после перезагрузки. Нажмите «Найти плату».');
  }

  async setBrightness(value) {
    const v = Math.max(5, Math.min(100, Math.round(Number(value) || 60)));
    const text = await this.getText(`/bright?val=${v}`, { timeout: 6000 });
    if (text !== 'ok') throw new Error('Плата не изменила яркость');
  }

  async setNightBrightness(value) {
    const v = Math.max(1, Math.min(50, Math.round(Number(value) || 6)));
    const text = await this.getText(`/nightbr?val=${v}`, { timeout: 6000 });
    if (text !== 'ok') throw new Error('Плата не изменила яркость ночных часов');
  }

  async toggleNight() {
    const text = await this.getText('/noct', { timeout: 6000 });
    return text === 'on';
  }

  /* ---------- сценарии ---------- */

  async saveScene(s) {
    const params = {
      i: Number(s.slot),
      n: s.name || '',
      c: s.cmds || '',
      o: s.off || '',
      s: s.start || '',
      e: s.stop || '',
      d: Number(s.dur) || 0,
      w: Number(s.wday) || 0,
      ct: s.condT || '',
      cv: s.condV || '',
      cc: Number(s.condCmp) || 0,
      ix: Number(s.icon) || 0,
      en: s.enabled ? 1 : 0,
    };
    const text = await this.getText('/saveScen?' + this.qs(params), { timeout: 9000 });
    if (text !== 'ok') throw new Error('Плата не сохранила сценарий: ' + text);
  }

  async setSceneEnabled(slot, v) {
    const text = await this.getText(`/scenEn?i=${encodeURIComponent(slot)}&v=${v ? 1 : 0}`, {
      timeout: 6000,
    });
    if (text !== 'ok') throw new Error('Плата не изменила сценарий');
  }

  async runScene(slot) {
    const text = await this.getText(`/runScen?i=${encodeURIComponent(slot)}`, { timeout: 8000 });
    if (text === 'ok') return;
    if (text === 'empty') throw new Error('В сценарии нет команд');
    if (text === 'mqtt') throw new Error('MQTT-брокер не подключён — команды не отправлены');
    throw new Error('Плата не запустила сценарий: ' + text);
  }

  /* ---------- автоправила ---------- */

  async saveRules(rules) {
    const q = [];
    for (let i = 0; i < NRULE; i++) {
      const r = rules[i] || {};
      q.push(`r${i}e=${r.en ? 1 : 0}`);
      q.push(`r${i}s=${Number(r.sen) || 0}`);
      q.push(`r${i}d=${Number(r.dir) === 1 ? 1 : 0}`);
      q.push(`r${i}t=${Number(r.thr) || 0}`);
      q.push(`r${i}h=${Number(r.hys) || 0}`);
      q.push(`r${i}a=${r.act === undefined || r.act === null ? -1 : Number(r.act)}`);
      q.push(`r${i}o=${Number(r.actOn) === 0 ? 0 : 1}`);
    }
    const text = await this.getText('/saveRules?' + q.join('&'), { timeout: 10000 });
    if (text !== 'ok') throw new Error('Плата не сохранила правила: ' + text);
  }
}

module.exports = {
  EspClient,
  discover,
  probeHost,
  localSubnets,
  parseDevPage,
  parseSetPage,
  parseScenPage,
  parseRulesPage,
  decodeHtml,
  uploadFirmwareTo,
  sleep,
};
