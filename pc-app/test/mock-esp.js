'use strict';

/*
 * Имитация платы SunnyDisplay (прошивка source_v26.cpp) для проверки программы
 * без настоящего ESP32. HTML страниц повторяет формат прошивки: те же id/name,
 * одинарные кавычки в атрибутах, экранирование htmlEsc.
 */

const http = require('node:http');

const NDEV = 20;
const NROOM = 8;
const NSEN = 2;
const NESP = 4;
const NRLY = 2;
const NSCEN = 6;
const NRULE = 8;

function escHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function emptyScene() {
  return { n: '', c: '', o: '', s: '', e: '', d: 0, w: 0, ct: '', cv: '', cc: 0, ix: 0, en: true };
}

function emptyRule() {
  return { en: false, s: 0, d: 0, t: 0, h: 0.5, a: -1, o: 1 };
}

function createState() {
  const st = {
    rooms: ['Гостиная', 'Кухня', '', '', '', '', '', ''],
    dev: {},
    sen: [
      { n: 'Влажность почвы', t: 'esp/soil/hum', u: '%', v: '41' },
      { n: '', t: '', u: '', v: '' },
    ],
    espnow: {
      on: true,
      slots: [
        { n: 'Теплица', d: 5, m: 1, live: { v: 24.7, age: 12, batt: 80 } },
        { n: '', d: -1, m: 1, live: null },
        { n: 'Улица', d: 7, m: 2, live: null },
        { n: '', d: -1, m: 2, live: null },
      ],
    },
    scenes: [
      { n: 'Утро', c: 'home/kitchen/light/set=ON\nhome/plug/set=ON', o: 'home/kitchen/light/set=OFF', s: '07:30', e: '', d: 60, w: 0, ct: '', cv: '', cc: 0, ix: 14, en: true },
      emptyScene(),
      emptyScene(),
      { n: 'Ночь', c: 'home/hall/lamp/set=OFF', o: '', s: '23:00', e: '06:30', d: 0, w: 0b0010101, ct: 'home/out/temp', cv: '10', cc: 1, ix: 15, en: false },
      emptyScene(),
      emptyScene(),
    ],
    rules: [
      { en: true, s: 100, d: 0, t: 20, h: 0.5, a: 3, o: 1 },
      emptyRule(), emptyRule(), emptyRule(), emptyRule(), emptyRule(), emptyRule(), emptyRule(),
    ],
    mqtt: { srv: '192.168.1.10', port: 1883, user: 'mq' },
    wifiSsid: 'HomeWiFi',
    relays: [
      { n: '', d: -1, x: 0, m: false, c: false, i: 0, t: 0, g: 0.5 },
      { n: '', d: -1, x: 0, m: false, c: false, i: 0, t: 0, g: 0.5 },
    ],
    net: { lat: '54.907', lon: '100.197', tz: 8, shift: 0, auto: true, brt: 60, nbr: 6 },
    sd: {
      ok: true,
      total: 30436,
      used: 1220,
      files: {
        'log.txt': '1000 Boot: SD OK\n2000 Alarm: temperature\n',
        'nvs_backup.json': '{"ssid":{"t":18,"v":"HomeWiFi"}}',
      },
      downloads: [],
      flashes: 0,
    },
    noct: 0,
    wifi: 1,
    mqttConnected: true,
    rebooting: false,
    runs: [],
    requests: 0,
    rebootCount: 0,
  };
  st.dev[0] = { l: 'Свет в кухне', t: 'home/kitchen/light/status', c: 'home/kitchen/light/set', p: 'ON|OFF', ix: 0, sh: true, r: 1, s: 1, v: '' };
  st.dev[1] = { l: "Температура & 'улица' <тест>", t: 'home/out/temp', c: '', p: '1|0', ix: 1, sh: true, r: 0, s: -1, v: '23.4' };
  st.dev[3] = { l: 'Лампа в зале', t: 'home/hall/lamp/status', c: '', p: '1|0', ix: 0, sh: true, r: 0, s: 0, v: '' };
  st.dev[5] = { l: 'Розетка', t: 'home/plug/status', c: 'home/plug/set', p: '1|0', ix: 4, sh: false, r: -1, s: 0, v: '' };
  return st;
}

/* ================= HTML как в прошивке ================= */

function devHtml(st) {
  let h = "<!DOCTYPE html><html><body><div class='card'>";
  for (let r = 0; r < NROOM; r += 2) {
    h += "<div class='drow'>";
    h += `<input type='text' id='rn${r}' value='${escHtml(st.rooms[r])}' placeholder='комната ${r + 1}'>`;
    h += `<input type='text' id='rn${r + 1}' value='${escHtml(st.rooms[r + 1])}' placeholder='комната ${r + 2}'>`;
    h += '</div>';
  }
  h += '</div>';

  for (let i = 0; i < NDEV; i++) {
    const d = st.dev[i];
    if (!d) continue;
    h += "<div class='scard'><div class='srow'>";
    h += `<input type='checkbox' id='dsh${i}'${d.sh ? ' checked' : ''} style='width:auto;margin-left:5px' onchange='devShowChk(this,${i})'>`;
    h += '</div>';
    h += `<input type='hidden' id='dicv${i}' value='${d.ix}'>`;
    h += `<input type='text' id='dl${i}' value='${escHtml(d.l)}' placeholder='например, Лампа'>`;
    h += `<input type='text' id='dt${i}' value='${escHtml(d.t)}' placeholder='например, esp/relay/status'>`;
    h += `<input type='text' id='dc${i}' value='${escHtml(d.c)}'>`;
    h += `<input type='text' id='dp${i}' value='${escHtml(d.p)}'>`;
    h += `<select id='dr${i}'>`;
    h += `<option value='-1'${d.r < 0 ? ' selected' : ''}>— без комнаты —</option>`;
    for (let r = 0; r < NROOM; r++) {
      if (!st.rooms[r]) continue;
      h += `<option value='${r}'${d.r === r ? ' selected' : ''}>${escHtml(st.rooms[r])}</option>`;
    }
    h += '</select></div>';
  }

  for (let i = 0; i < NSEN; i++) {
    const s = st.sen[i];
    h += `<input type='text' id='sn${i}' value='${escHtml(s.n)}' placeholder='имя'>`;
    h += `<input type='text' id='su${i}' value='${escHtml(s.u)}' placeholder='ед.'>`;
    h += `<input type='text' id='st${i}' value='${escHtml(s.t)}' placeholder='топик'>`;
  }

  // карточка «Новая плитка» — id с суффиксом N
  h += "<div class='scard'><input type='checkbox' id='dshN' checked style='width:auto'>";
  h += "<input type='hidden' id='dicvN' value='0'>";
  h += "<input type='text' id='dlN' value='' placeholder='например, Лампа'>";
  h += "<input type='text' id='dtN' value='' placeholder='например, esp/relay/status'>";
  h += "<input type='text' id='dcN' value=''>";
  h += "<input type='text' id='dpN' value='1|0'>";
  h += "<select id='drN'><option value='-1' selected>— без комнаты —</option></select></div>";
  h += '</body></html>';
  return h;
}

function setHtml(st) {
  let tzo = '';
  for (let z = -11; z <= 12; z++) tzo += `<option value='${z}'${z === st.net.tz ? ' selected' : ''}>UTC${z >= 0 ? '+' + z : z}</option>`;

  let h = '<!DOCTYPE html><html><body>';
  h += '<div class="card"><h2>Сеть и экран</h2><form action="/save" method="POST">';
  h += '<select name="ssid"><option value="HomeWiFi">HomeWiFi</option></select>';
  h += '<input type="text" name="ssid_manual" placeholder="или SSID вручную">';
  h += '<input type="password" name="pass" placeholder="пароль">';
  h += `<input type="text" name="lat" value="${escHtml(st.net.lat)}" placeholder="широта">`;
  h += `<input type="text" name="lon" value="${escHtml(st.net.lon)}" placeholder="долгота">`;
  h += `<select name="tz">${tzo}</select>`;
  h += `<input type="number" name="shift" value="${st.net.shift}" placeholder="сдвиг">`;
  h += `<input type="checkbox" id="auto" name="auto" style="width:auto" value="1"${st.net.auto ? ' checked' : ''}>`;
  h += '<label for="auto">Автояркость</label>';
  h += `<input type="range" name="brt" min="5" max="100" value="${st.net.brt}" onchange="fetch('/bright?val='+this.value)">`;
  h += `<input type="range" name="nbr" min="1" max="50" value="${st.net.nbr}" onchange="fetch('/nightbr?val='+this.value)">`;
  h += '<button type="submit">Сохранить</button></form></div>';

  h += "<div class='card'><h2>ESP-NOW — датчики без брокера</h2>";
  h += "<form action='/save' method='POST'><input type='hidden' name='espnowForm' value='1'>";
  h += `<label><input type='checkbox' name='en' value='1'${st.espnow.on ? ' checked' : ''}> Приём ESP-NOW включён</label>`;
  for (let i = 0; i < NESP; i++) {
    const s = st.espnow.slots[i];
    h += "<div class='drow'>";
    h += `<input type='text' name='e${i}n' value='${escHtml(s.n)}' placeholder='имя слота ${i + 1}'>`;
    h += `<input type='number' name='e${i}d' min='0' max='255' value='${s.d >= 0 ? s.d : ''}' placeholder='узел 0-255'>`;
    h += `<select name='e${i}m'>`;
    h += `<option value='1'${s.m === 1 ? ' selected' : ''}>температура C</option>`;
    h += `<option value='2'${s.m === 2 ? ' selected' : ''}>влажность %</option></select></div>`;
    h += "<div class='small' style='margin:-4px 0 8px'>";
    if (st.espnow.on && s.d >= 0 && s.live) {
      h += `сейчас: <b>${s.live.v.toFixed(1)} ${s.m === 1 ? ' C' : ' %'}</b>, ${s.live.age} с назад`;
      if (s.live.batt != null) h += `, батарея ${s.live.batt}%`;
    } else {
      h += 'нет данных';
    }
    h += '</div>';
  }
  h += "<button type='submit'>Сохранить</button></form></div>";

  h += "<div class='card'><h2>Реле-узлы ESP-NOW (автономные)</h2><form action='/save' method='POST'><input type='hidden' name='rlyForm' value='1'>";
  for (let i = 0; i < NRLY; i++) {
    const r = st.relays[i];
    h += "<div class='drow'>";
    h += `<input type='text' name='y${i}n' value='${escHtml(r.n)}' placeholder='имя реле ${i + 1}'>`;
    h += `<input type='number' name='y${i}d' min='0' max='255' value='${r.d >= 0 ? r.d : ''}' placeholder='узел 0-255'>`;
    h += `<select name='y${i}x'><option value='0'${r.x === 0 ? ' selected' : ''}>выход 1</option><option value='1'${r.x === 1 ? ' selected' : ''}>выход 2</option></select></div>`;
    h += "<div class='drow'>";
    h += `<label><input type='checkbox' name='y${i}m' value='1' style='width:auto'${r.m ? ' checked' : ''}> слот — ворота</label></div>`;
    h += "<div class='drow'>";
    h += `<label><input type='checkbox' name='y${i}c' value='1' style='width:auto'${r.c ? ' checked' : ''}> термостат на узле</label>`;
    h += `<select name='y${i}i'><option value='0'${r.i === 0 ? ' selected' : ''}>нагрев</option><option value='1'${r.i === 1 ? ' selected' : ''}>охлаждение</option></select>`;
    h += `<input type='number' name='y${i}t' step='0.1' value='${r.t}' placeholder='порог C'>`;
    h += `<input type='number' name='y${i}g' step='0.1' value='${r.g}' placeholder='гистерезис'></div>`;
  }
  h += "<button type='submit'>Сохранить</button></form></div>";

  h += '<div class="card"><h2>MQTT-брокер</h2><form action="/save" method="POST"><div class="drow">';
  h += `<input type="text" name="mqsrv" value="${escHtml(st.mqtt.srv)}" placeholder="IP брокера">`;
  h += `<input type="text" name="mqport" value="${st.mqtt.port}" placeholder="порт">`;
  h += '</div><div class="drow">';
  h += `<input type="text" name="mquser" value="${escHtml(st.mqtt.user)}" placeholder="логин (можно пусто)">`;
  h += '<input type="password" name="mqpass" placeholder="пароль (пусто = не менять)">';
  h += '</div><button type="submit">Сохранить</button></form></div>';
  h += '</body></html>';
  return h;
}

function scenHtml(st) {
  const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
  let h = '<!DOCTYPE html><html><body>';
  for (let i = 0; i < NSCEN; i++) {
    const s = st.scenes[i];
    h += `<div class='scard${s.en ? '' : ' off'}'>`;
    h += `<label class='tgl' id='tgl${i}'><input type='checkbox'${s.en ? ' checked' : ''} onchange='tglScen(${i},this)'><span class='tr'></span></label>`;
    h += `<div class='drow'><input type='text' id='sn${i}' value='${escHtml(s.n)}' placeholder='название сценария'></div>`;
    h += `<input type='hidden' id='icv${i}' value='${s.ix}'>`;
    // значок выбора иконок, как в прошивке
    h += "<div class='icpick'>";
    for (let k = 0; k < 16; k++) {
      h += `<span data-ix='${k}' onclick='pickIc(${i},this)'${s.ix === k ? " class='sel'" : ''}></span>`;
    }
    h += '</div>';
    h += `<textarea id='sc${i}' rows='3' style='width:100%'>${escHtml(s.c)}</textarea>`;
    h += `<textarea id='so${i}' rows='3' style='width:100%'>${escHtml(s.o)}</textarea>`;
    h += "<div class='drow'>";
    for (let k = 0; k < 7; k++) {
      const on = s.w === 0 || s.w & (1 << k);
      h += `<label class='small'><input type='checkbox' id='sw${i}_${k}'${on ? ' checked' : ''} style='width:auto'>${WD[k]}</label>`;
    }
    h += '</div><div class="drow">';
    h += `<input type='time' id='ss${i}' value='${escHtml(s.s)}' title='старт'>`;
    h += `<input type='time' id='se${i}' value='${escHtml(s.e)}' title='остановка'>`;
    h += `<input type='number' id='sd${i}' value='${s.d}' min='0' max='1439' placeholder='длит., мин'>`;
    h += '</div><div class="drow">';
    h += `<input type='text' id='sct${i}' value='${escHtml(s.ct)}' placeholder='топик условия'>`;
    h += `<select id='scc${i}'>`;
    h += `<option value='0'${s.cc === 0 ? ' selected' : ''}>= равно</option>`;
    h += `<option value='1'${s.cc === 1 ? ' selected' : ''}>&lt; меньше</option>`;
    h += `<option value='2'${s.cc === 2 ? ' selected' : ''}>&gt; больше</option></select>`;
    h += `<input type='text' id='scv${i}' value='${escHtml(s.cv)}' placeholder='значение'>`;
    h += '</div></div>';
  }
  h += '</body></html>';
  return h;
}

function rulesHtml(st) {
  let h = '<!DOCTYPE html><html><body>';
  for (let i = 0; i < NRULE; i++) {
    const r = st.rules[i];
    h += "<div class='card'>";
    h += `<input type='checkbox' id='re${i}'${r.en ? ' checked' : ''}> Правило включено`;
    h += "<div style='display:flex;flex-wrap:wrap;gap:14px;margin-top:12px'>";
    h += `<label>Датчик<select id='rs${i}'>`;
    for (let s = 0; s < NSEN; s++) {
      h += `<option value='${s}'${r.s === s ? ' selected' : ''}>Датчик ${s + 1}</option>`;
    }
    for (let e = 0; e < NESP; e++) {
      const es = st.espnow.slots[e];
      if (es.d < 0 && !es.n) continue;
      const ix = 100 + e;
      h += `<option value='${ix}'${r.s === ix ? ' selected' : ''}>${escHtml(es.n || 'ESP-NOW ' + (e + 1))}</option>`;
    }
    h += '</select></label>';
    h += `<label>Условие<select id='rd${i}'>`;
    h += `<option value='0'${r.d === 0 ? ' selected' : ''}>ниже порога</option>`;
    h += `<option value='1'${r.d === 1 ? ' selected' : ''}>выше порога</option></select></label>`;
    h += `<label>Порог<input type='number' step='0.1' id='rt${i}' value='${r.t.toFixed(1)}'></label>`;
    h += `<label>Гистерезис<input type='number' step='0.1' min='0' id='rh${i}' value='${r.h.toFixed(1)}'></label>`;
    h += `<label>Устройство<select id='ra${i}'>`;
    h += `<option value='-1'${r.a < 0 ? ' selected' : ''}>— не выбрано —</option>`;
    for (let j = 0; j < NDEV; j++) {
      if (!st.dev[j]) continue;
      h += `<option value='${j}'${r.a === j ? ' selected' : ''}>${escHtml(st.dev[j].l)}</option>`;
    }
    h += '</select></label>';
    h += `<label>При срабатывании<select id='ro${i}'>`;
    h += `<option value='1'${r.o !== 0 ? ' selected' : ''}>включить</option>`;
    h += `<option value='0'${r.o === 0 ? ' selected' : ''}>выключить</option></select></label>`;
    h += '</div></div>';
  }
  h += '</body></html>';
  return h;
}

function jstatus(st) {
  const dev = [];
  for (let i = 0; i < NDEV; i++) {
    const d = st.dev[i];
    if (!d || !d.l) continue;
    dev.push({ i, t: d.t, s: d.s, v: d.v, ...(d.tm ? { tm: d.tm } : {}) });
  }
  const se = st.sen.map((s) => ({ n: s.n, v: s.n ? s.v : '', u: s.u }));
  return {
    dev,
    temp: '12.5',
    hum: '64',
    wind: '3.2',
    gh: '24.7',
    br: st.net.brt,
    gal: 0,
    sen: se,
    noct: st.noct,
    hm: '12:34:56',
    dt: 'пн, 22 дек',
    wifi: st.wifi,
    ssid: st.wifiSsid,
    lost: 0,
    mqtt: st.mqttConnected ? 1 : 0,
    fw: '1.30-fix3',
    sd: st.sd.ok ? 1 : 0,
    sdFree: st.sd.ok ? st.sd.total - st.sd.used : 0,
    sdTotal: st.sd.ok ? st.sd.total : 0,
  };
}

/* ================= сервер ================= */

function startMock(port = 0) {
  const st = createState();
  const server = http.createServer((req, res) => {
    if (st.rebooting) {
      req.socket.destroy();
      return;
    }
    st.requests++;
    const url = new URL(req.url, 'http://localhost');
    const p = url.pathname;
    const has = (k) => url.searchParams.has(k);
    const arg = (k) => (url.searchParams.has(k) ? url.searchParams.get(k) : '');

    const send = (code, body, type = 'text/plain') => {
      res.writeHead(code, { 'Content-Type': type + '; charset=utf-8' });
      res.end(body);
    };

    if (req.method === 'POST' && p === '/save') {
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', () => {
        const sp = new URLSearchParams(body);
        if (sp.has('ssid_manual') && sp.get('ssid_manual').trim()) st.wifiSsid = sp.get('ssid_manual').trim();
        if (sp.has('espnowForm')) {
          st.espnow.on = sp.has('en');
          for (let i = 0; i < NESP; i++) {
            const k = 'e' + i;
            if (sp.has(k + 'n')) st.espnow.slots[i].n = sp.get(k + 'n');
            if (sp.has(k + 'd')) {
              const d = Number(sp.get(k + 'd'));
              st.espnow.slots[i].d = Number.isFinite(d) && d >= 0 && d <= 255 ? Math.trunc(d) : -1;
            }
            if (sp.has(k + 'm')) st.espnow.slots[i].m = sp.get(k + 'm') === '2' ? 2 : 1;
          }
        } else if (sp.has('rlyForm')) {
          for (let i = 0; i < NRLY; i++) {
            const k = 'y' + i;
            const r = st.relays[i];
            if (sp.has(k + 'n')) r.n = sp.get(k + 'n');
            if (sp.has(k + 'd')) {
              const d = Number(sp.get(k + 'd'));
              r.d = sp.get(k + 'd') !== '' && Number.isFinite(d) && d >= 0 && d <= 255 ? Math.trunc(d) : -1;
            }
            if (sp.has(k + 'x')) r.x = sp.get(k + 'x') === '1' ? 1 : 0;
            r.m = sp.has(k + 'm');
            if (!r.m) {
              r.c = sp.has(k + 'c');
              r.i = sp.get(k + 'i') === '1' ? 1 : 0;
              r.t = Number(sp.get(k + 't')) || 0;
              r.g = Number(sp.get(k + 'g')) || 0.5;
            }
          }
        } else {
          if (sp.has('lat')) st.net.lat = sp.get('lat');
          if (sp.has('lon')) st.net.lon = sp.get('lon');
          if (sp.has('tz')) st.net.tz = Number(sp.get('tz'));
          if (sp.has('shift')) st.net.shift = Number(sp.get('shift'));
          if (sp.has('auto')) st.net.auto = sp.get('auto') === '1';
          if (sp.has('brt')) st.net.brt = Math.max(5, Math.min(100, Number(sp.get('brt')) || 60));
          if (sp.has('nbr')) st.net.nbr = Math.max(1, Math.min(50, Number(sp.get('nbr')) || 6));
          if (sp.has('mqsrv')) st.mqtt.srv = sp.get('mqsrv');
          if (sp.has('mqport')) { const n = Number(sp.get('mqport')); if (n > 0) st.mqtt.port = n; }
          if (sp.has('mquser')) st.mqtt.user = sp.get('mquser');
          if (sp.has('mqpass') && sp.get('mqpass')) st.mqtt.pass = sp.get('mqpass');
        }
        send(200, "<!DOCTYPE html><meta charset='utf-8'><body><p>Сохранено. Перезагрузка...</p></body>", 'text/html');
        // имитация перезагрузки: плата на время перестаёт отвечать
        st.rebootCount++;
        setTimeout(() => {
          st.rebooting = true;
          setTimeout(() => { st.rebooting = false; }, 1200);
        }, 80);
      });
      return;
    }

    if (p === '/jstatus') return send(200, JSON.stringify(jstatus(st)), 'application/json');
    if (p === '/sdbak') return send(200, 'Backup OK', 'text/plain');
    if (p === '/sdrest') return send(200, 'Restore OK - rebooting', 'text/plain');

    if (p === '/sdlist') {
      const files = st.sd.ok
        ? Object.entries(st.sd.files).map(([n, content]) => ({ n, s: Buffer.byteLength(content) }))
        : [];
      return send(
        200,
        JSON.stringify({
          sd: st.sd.ok ? 1 : 0,
          total: st.sd.total,
          used: st.sd.used,
          free: st.sd.total - st.sd.used,
          files,
        }),
        'application/json',
      );
    }

    if (p === '/sddl') {
      const n = arg('n');
      if (!st.sd.ok || !Object.prototype.hasOwnProperty.call(st.sd.files, n)) return send(404, 'No file');
      st.sd.downloads.push(n);
      return send(200, st.sd.files[n], 'text/plain');
    }

    if (p === '/sdrm') {
      if (!st.sd.ok) return send(500, 'SD card not found');
      const n = arg('n');
      if (!n || n.length > 64 || /[\\/]|\.\./.test(n)) return send(400, 'Bad file name');
      if (!Object.prototype.hasOwnProperty.call(st.sd.files, n)) return send(404, 'No file');
      delete st.sd.files[n];
      return send(200, 'OK');
    }

    if (p === '/sdrmall') {
      if (!st.sd.ok) return send(500, 'SD card not found');
      const cnt = Object.keys(st.sd.files).length;
      st.sd.files = {};
      return send(200, `OK: удалено файлов: ${cnt}`);
    }

    if (p === '/sdfw') {
      if (!st.sd.ok) return send(500, 'SD card not found');
      if (!st.sd.files['firmware.bin']) {
        return send(404, 'На SD-карте нет файла firmware.bin (положите его в корень карты)');
      }
      st.sd.flashes++;
      send(200, 'OK: прошивка записана, плата перезагружается');
      st.rebootCount++;
      setTimeout(() => {
        st.rebooting = true;
        setTimeout(() => { st.rebooting = false; }, 1200);
      }, 80);
      return;
    }
    if (p === '/dev') return send(200, devHtml(st), 'text/html');
    if (p === '/set') return send(200, setHtml(st), 'text/html');
    if (p === '/scen') return send(200, scenHtml(st), 'text/html');
    if (p === '/rules') return send(200, rulesHtml(st), 'text/html');

    if (p === '/tmrSet') {
      const i = Number(arg('i'));
      const d = st.dev[i];
      if (!d || (!d.l && !d.t && !d.c)) return send(400, 'нет такой плитки');
      const go = Number(arg('go')) || 0;
      if (go === 2) {
        delete d.tm;
        return send(200, 'ok');
      }
      const m = Math.max(0, Math.min(1440, Number(arg('m')) || 0));
      if (go === 1 && m <= 0) return send(400, 'Укажите время в минутах');
      const tm = {
        a: arg('a') === '1' ? 1 : 0,
        m,
        ct: arg('ct'),
        cv: arg('cv'),
        cc: Number(arg('cc')) || 0,
        on: go === 1 ? 1 : 0,
        w: 0,
        l: go === 1 ? m : 0,
      };
      if (!tm.ct || !tm.cv) { tm.ct = ''; tm.cv = ''; }
      d.tm = tm;
      return send(200, 'ok');
    }

    if (p === '/cmd') {
      const i = Number(arg('i'));
      const v = Number(arg('v'));
      const d = st.dev[i];
      if (!d || !st.mqtt.srv) return send(400, 'fail');
      d.s = v ? 1 : 0;
      d.v = '';
      return send(200, 'ok');
    }

    if (p === '/saveDev') {
      let i;
      if (has('i')) i = Number(arg('i'));
      else {
        i = -1;
        for (let k = 0; k < NDEV; k++) {
          if (!st.dev[k] || (!st.dev[k].l && !st.dev[k].t && !st.dev[k].c)) { i = k; break; }
        }
        if (i < 0) return send(400, 'nofree');
      }
      if (i < 0 || i >= NDEV) return send(400, 'fail');
      const prev = st.dev[i] || { s: -1, v: '', r: -1 };
      const wasEmpty = !st.dev[i] || (!st.dev[i].l && !st.dev[i].t && !st.dev[i].c);
      const d = { ...prev };
      d.l = arg('l');
      d.t = arg('t');
      d.c = arg('c');
      d.p = arg('p') || '1|0';
      d.ix = Number(arg('ix')) || 0;
      if (has('r')) d.r = Number(arg('r'));
      if (has('sh')) d.sh = arg('sh') === '1';
      else if (d.sh === undefined) d.sh = true;
      if (wasEmpty) { d.s = -1; d.v = ''; }
      st.dev[i] = d;
      return send(200, 'ok');
    }

    if (p === '/clearDev') {
      const i = Number(arg('i'));
      if (i < 0 || i >= NDEV) return send(400, 'fail');
      delete st.dev[i];
      return send(200, 'ok');
    }

    if (p === '/saveRooms') {
      for (let r = 0; r < NROOM; r++) {
        if (!has('n' + r)) continue;
        const n = arg('n' + r).trim();
        if (n === st.rooms[r]) continue;
        if (n) st.rooms[r] = n;
        else {
          st.rooms[r] = '';
          for (let i = 0; i < NDEV; i++) if (st.dev[i] && st.dev[i].r === r) st.dev[i].r = -1;
        }
      }
      return send(200, 'ok');
    }

    if (p === '/saveSen') {
      const i = Number(arg('i'));
      if (i < 0 || i >= NSEN) return send(400, 'fail');
      st.sen[i].n = arg('n');
      st.sen[i].t = arg('t');
      st.sen[i].u = arg('u');
      if (!st.sen[i].n) st.sen[i].v = '';
      return send(200, 'ok');
    }

    if (p === '/scenEn') {
      const i = Number(arg('i'));
      if (i < 0 || i >= NSCEN) return send(400, 'fail');
      st.scenes[i].en = arg('v') === '1';
      return send(200, 'ok');
    }

    if (p === '/runScen') {
      const i = Number(arg('i'));
      if (i < 0 || i >= NSCEN) return send(400, 'fail');
      const cmds = st.scenes[i].c.split('\n').map((x) => x.trim()).filter((x) => x.includes('='));
      if (!cmds.length) return send(200, 'empty');
      if (!st.mqtt.srv) return send(200, 'mqtt');
      st.runs.push({ i, cmds });
      return send(200, 'ok');
    }

    if (p === '/saveScen') {
      const i = Number(arg('i'));
      if (i < 0 || i >= NSCEN) return send(400, 'fail');
      const s = st.scenes[i];
      s.n = arg('n');
      s.c = arg('c').replace(/\r/g, '');
      s.o = arg('o').replace(/\r/g, '');
      s.s = arg('s');
      s.e = arg('e');
      s.d = Number(arg('d')) || 0;
      s.w = Number(arg('w')) || 0;
      s.ct = arg('ct');
      s.cv = arg('cv');
      s.cc = Number(arg('cc')) || 0;
      s.ix = Number(arg('ix')) || 0;
      if (has('en')) s.en = arg('en') === '1';
      return send(200, 'ok');
    }

    if (p === '/saveRules') {
      for (let i = 0; i < NRULE; i++) {
        const k = 'r' + i;
        const r = st.rules[i];
        r.en = arg(k + 'e') === '1';
        r.s = Number(arg(k + 's')) || 0;
        r.d = Number(arg(k + 'd')) === 1 ? 1 : 0;
        r.t = Number(arg(k + 't')) || 0;
        r.h = Number(arg(k + 'h')) || 0;
        const a = Number(arg(k + 'a'));
        r.a = Number.isFinite(a) && ((a >= 0 && a < NDEV) || (a >= 200 && a < 200 + NRLY)) ? a : -1;
        r.o = Number(arg(k + 'o')) === 0 ? 0 : 1;
      }
      return send(200, 'ok');
    }

    if (p === '/bright') {
      const v = Math.max(5, Math.min(100, Number(arg('val')) || 60));
      st.net.brt = v;
      return send(200, 'ok');
    }

    if (p === '/nightbr') {
      const v = Math.max(1, Math.min(50, Number(arg('val')) || 6));
      st.net.nbr = v;
      return send(200, 'ok');
    }

    if (p === '/noct') {
      st.noct = st.noct ? 0 : 1;
      return send(200, st.noct ? 'on' : 'off');
    }

    send(404, 'not found');
  });

  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => {
      resolve({
        server,
        state: st,
        port: server.address().port,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

module.exports = { startMock, createState, escHtml };

if (require.main === module) {
  startMock(Number(process.argv[2]) || 8080).then(({ port }) => {
    console.log('Мок платы SunnyDisplay: http://127.0.0.1:' + port);
  });
}
