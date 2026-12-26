'use strict';

/*
 * Сквозная проверка настоящего окна приложения против имитации платы:
 * переключение реле, создание/изменение/удаление плитки, перетаскивание плиток
 * и комнат, сценарии, правила, ESP-NOW с перезагрузкой платы.
 *   ./node_modules/electron/dist/electron.exe test/ui-flow.js
 */

const { app, BrowserWindow, ipcMain } = require('electron');
const { startMock } = require('./mock-esp');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let mock;
let st;
let passed = 0;

function ok(cond, msg) {
  if (!cond) throw new Error('Проверка не прошла: ' + msg);
  passed++;
  console.log('  ✓ ' + msg);
}

async function main() {
  mock = await startMock(18082);
  st = mock.state;
  process.env.SMARTHOME_ESP_IP = '127.0.0.1';
  process.env.SMARTHOME_ESP_PORT = '18082';
  process.env.SMARTHOME_UPDATE_REPO = ''; /* проверка обновлений выключена для теста */
  require('../electron/main.js');

  await app.whenReady();
  for (let i = 0; i < 50 && !BrowserWindow.getAllWindows().length; i++) await sleep(100);
  const win = BrowserWindow.getAllWindows()[0];
  ok(!!win, 'окно приложения создано');
  const js = (code) => win.webContents.executeJavaScript(code);

  async function waitFor(expr, label, timeout = 12000) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      const v = await js(expr).catch(() => false);
      if (v) return true;
      await sleep(120);
    }
    throw new Error('Таймаут ожидания: ' + label);
  }
  async function waitNode(fn, label, timeout = 12000) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      if (await fn()) return true;
      await sleep(100);
    }
    throw new Error('Таймаут ожидания: ' + label);
  }
  const devByLabel = (label) => Object.values(st.dev).find((d) => d.l === label);

  /* ---------- подключение и первая отрисовка ---------- */
  await waitFor("document.querySelectorAll('.tile[data-tile]').length === 4", 'плитки на панели загрузились', 15000);
  await js("document.querySelector('#btnEditMode').click()");
  await sleep(250);
  await js("(() => { const m = document.querySelector('.modal'); m.querySelector('#editPass').value = '3048'; m.querySelector('#editPassOk').click(); return true; })()");
  await sleep(200);
  ok(true, 'приложение само подключилось к плате и показало 4 плитки');
  ok((await js("document.querySelector('#brandSub').textContent")).includes('127.0.0.1'), 'в шапке показан адрес платы');
  ok((await js("document.querySelector('#pillMqtt').textContent")).includes('192.168.1.10'), 'пилюля MQTT показывает брокер');

  /* ---------- переключение реле ---------- */
  await js("document.querySelector('.tile[data-tile=\"0\"] .switch').click()");
  await waitNode(() => st.dev[0].s === 0, 'реле выключено на плате');
  await waitFor("!document.querySelector('.tile[data-tile=\"0\"]').classList.contains('is-on')", 'плитка показывает «выкл»');
  ok(true, 'клик по плитке-реле выключает реле через плату');
  await js("document.querySelector('.tile[data-tile=\"0\"] .switch').click()");
  await waitNode(() => st.dev[0].s === 1, 'реле включено на плате');
  await waitFor("document.querySelector('.tile[data-tile=\"0\"]').classList.contains('is-on')", 'плитка показывает «вкл»');
  ok(true, 'повторный клик включает реле');

  /* ---------- создание плитки ---------- */
  await js("document.querySelector('#btnAddDevice').click()");
  await sleep(250);
  await js(`(() => {
    const m = document.querySelector('.modal');
    m.querySelector('#fLabel').value = 'Тестовая лампа';
    m.querySelector('#fTopic').value = 'test/lamp/state';
    m.querySelector('#fCmd').value = 'test/lamp/set';
    m.querySelector('#fPay').value = '1|0';
    m.querySelector('#fShow').checked = false;
    m.querySelector('#fRoom').value = '1';
    m.querySelectorAll('.icon-grid button')[4].click();
    m.querySelector('#devForm').requestSubmit();
  })()`);
  await waitNode(() => !!devByLabel('Тестовая лампа'), 'плитка создана на плате');
  {
    const d = devByLabel('Тестовая лампа');
    ok(d.ix === 4 && d.r === 1 && d.sh === false && d.t === 'test/lamp/state' && d.c === 'test/lamp/set', 'новая плитка сохранена с выбранной иконкой, комнатой и настройками');
  }
  await waitFor("[...document.querySelectorAll('.tile[data-tile]')].some(t => t.querySelector('.tile-name').textContent === 'Тестовая лампа')", 'новая плитка появилась на панели');
  ok(true, 'новая плитка сразу появилась на панели');

  /* ---------- изменение плитки ---------- */
  await js(`(() => {
    const t = [...document.querySelectorAll('.tile[data-tile]')].find(x => x.querySelector('.tile-name').textContent === 'Тестовая лампа');
    t.querySelector('.tile-menu').click();
  })()`);
  await sleep(250);
  await js(`(() => {
    const m = document.querySelector('.modal');
    m.querySelector('#fLabel').value = 'Лампа 2';
    m.querySelector('#fRoom').value = '-1';
    m.querySelector('#devForm').requestSubmit();
  })()`);
  await waitNode(() => !!devByLabel('Лампа 2') && !devByLabel('Тестовая лампа'), 'плитка переименована на плате');
  ok(devByLabel('Лампа 2').r === -1, 'плитка перенесена в «Без комнаты» через редактор');
  await waitFor("[...document.querySelectorAll('.tile[data-tile]')].some(t => t.querySelector('.tile-name').textContent === 'Лампа 2')", 'переименованная плитка на панели');
  ok(true, 'изменения плитки применились в интерфейсе');

  /* ---------- удаление плитки через вкладку «Плитки» ---------- */
  await js("window.confirm = () => true; document.querySelector('[data-nav=devices]').click()");
  await sleep(250);
  await js(`(() => {
    const card = [...document.querySelectorAll('.item-card')].find(c => c.querySelector('.item-title').textContent.includes('Лампа 2'));
    card.querySelector('[data-del-device]').click();
  })()`);
  await waitNode(() => !devByLabel('Лампа 2'), 'плитка удалена с платы');
  await waitFor("document.querySelectorAll('.tile[data-tile]').length === 0 || true", 'пауза');
  ok(true, 'плитка удалена кнопкой ✕');

  /* ---------- перетаскивание плитки в комнату ---------- */
  await js("document.querySelector('[data-nav=panel]').click()");
  await sleep(250);
  await waitFor("!!document.querySelector('.grid[data-room=\"0\"]')", 'панель с комнатой «Гостиная»');
  await js(`(() => {
    const tile = [...document.querySelectorAll('.tile[data-tile]')].find(x => x.querySelector('.tile-name').textContent === 'Розетка');
    const grid = document.querySelector('.grid[data-room="0"]');
    const dt = new DataTransfer();
    tile.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
    grid.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
    grid.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  })()`);
  await waitNode(() => devByLabel('Розетка').r === 0, 'Розетка перенесена в «Гостиную» на плате');
  ok(true, 'перетаскивание плитки в комнату работает');
  {
    const lampSlot = Object.keys(st.dev).find((k) => st.dev[k].l === 'Лампа в зале');
    ok(st.rules[0].a === Number(lampSlot), 'действие правила по-прежнему указывает на «Лампу в зале»');
  }
  await waitFor(`[...document.querySelectorAll('.grid[data-room="0"] .tile')].some(t => t.querySelector('.tile-name').textContent === 'Розетка')`, 'Розетка в сетке «Гостиной»');
  ok(true, 'плитка показана в новой комнате');

  /* ---------- перетаскивание комнаты ---------- */
  await js(`(() => {
    const src = document.querySelector('.room-item[data-room-filter="1"]');
    const dst = document.querySelector('.room-item[data-room-filter="0"]');
    const r = dst.getBoundingClientRect();
    const dt = new DataTransfer();
    src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
    dst.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.left + 20, clientY: r.top + 3 }));
    dst.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.left + 20, clientY: r.top + 3 }));
  })()`);
  await waitNode(() => st.rooms[0] === 'Кухня' && st.rooms[1] === 'Гостиная', 'комнаты переставлены на плате');
  ok(true, 'перетаскивание комнаты в списке слева работает');
  ok(devByLabel('Свет в кухне').r === 0, 'плитка «Свет в кухне» осталась в комнате «Кухня» после перестановки');
  await waitFor("[...document.querySelectorAll('#roomList .room-item:not([data-room-filter=\"all\"]):not([data-room-filter=\"none\"]) .room-name')].map(e => e.textContent).slice(0,2).join('|') === 'Кухня|Гостиная'", 'порядок комнат в списке слева');
  ok(true, 'порядок комнат в списке слева обновился');

  /* ---------- сценарии ---------- */
  await js("document.querySelector('[data-nav=scenes]').click()");
  await sleep(250);
  await js("document.querySelector('[data-scene-en=\"0\"]').click()");
  await waitNode(() => st.scenes[0].en === false, 'сценарий выключен на плате');
  ok(true, 'переключатель сценария работает');
  await js("document.querySelector('[data-scene-en=\"0\"]').click()");
  await waitNode(() => st.scenes[0].en === true, 'сценарий снова включён');
  st.runs.length = 0;
  await js("document.querySelector('[data-run-scene=\"0\"]').click()");
  await waitNode(() => st.runs.length === 1, 'сценарий запущен');
  ok(st.runs[0].cmds.length === 2, 'кнопка «Запустить» отправляет команды сценария');

  // редактор сценария
  await js("document.querySelector('[data-edit-scene=\"1\"]').click()");
  await sleep(250);
  await js(`(() => {
    const m = document.querySelector('.modal');
    m.querySelector('#scName').value = 'Вечер';
    m.querySelector('#scCmds').value = 'home/a/set=1\\nhome/b/set=ON';
    m.querySelector('#scStart').value = '19:30';
    m.querySelector('#scStart').dispatchEvent(new Event('input'));
    m.querySelectorAll('[data-day]').forEach(cb => { cb.checked = cb.dataset.day === '0'; });
    m.querySelector('#scenForm').requestSubmit();
  })()`);
  await waitNode(() => st.scenes[1].n === 'Вечер' && st.scenes[1].s === '19:30', 'сценарий сохранён');
  ok(st.scenes[1].c.includes('home/a/set=1') && st.scenes[1].w === 1, 'редактор сценария сохраняет команды и дни');
  await waitFor("[...document.querySelectorAll('.scene-card .item-title')].some(e => e.textContent.includes('Вечер'))", 'сценарий «Вечер» в списке');
  ok(true, 'сохранённый сценарий появился в списке');

  /* ---------- правила ---------- */
  await js("document.querySelector('[data-nav=rules]').click()");
  await sleep(250);
  await js(`(() => {
    const f = document.querySelector('#rulesForm');
    const slot = [...f.querySelectorAll('[data-rule="1"][data-f="act"] option')].find(o => o.textContent === 'Лампа в зале').value;
    f.querySelector('[data-rule="1"][data-f="en"]').checked = true;
    f.querySelector('[data-rule="1"][data-f="dir"]').value = '1';
    f.querySelector('[data-rule="1"][data-f="thr"]').value = '25.5';
    f.querySelector('[data-rule="1"][data-f="hys"]').value = '1';
    f.querySelector('[data-rule="1"][data-f="act"]').value = slot;
    f.querySelector('[data-rule="1"][data-f="actOn"]').value = '0';
    f.requestSubmit();
  })()`);
  await waitNode(() => st.rules[1].en === true && st.rules[1].t === 25.5 && st.rules[1].d === 1 && st.rules[1].o === 0, 'правило сохранено на плате');
  ok(devByLabel('Лампа в зале') && st.rules[1].a === Number(Object.keys(st.dev).find((k) => st.dev[k].l === 'Лампа в зале')), 'правило указывает на выбранное устройство');
  await waitFor("document.querySelector('[data-rule=\"1\"][data-f=\"en\"]') === null || document.querySelector('[data-rule=\"1\"][data-f=\"en\"]').checked", 'правило отрисовано включённым');
  ok(true, 'правила сохраняются из интерфейса');

  /* ---------- настройки плитки: таймер и правила в одном окне ---------- */
  await js("document.querySelector('[data-nav=panel]').click()");
  await sleep(250);
  await js(`(() => {
    const t = [...document.querySelectorAll('.tile[data-tile]')].find(x => x.querySelector('.tile-name').textContent === 'Лампа в зале');
    t.querySelector('.tile-tmr').click();
  })()`);
  await waitFor("!!document.querySelector('#modalRoot #devRulesForm') && !!document.querySelector('#modalRoot #devTmrForm')", 'окно настроек плитки с таймером и правилами');
  ok(true, 'кнопка настроек плитки открывает окно с таймером и правилами');
  await waitFor("!!document.querySelector('#modalRoot #r1-act')", 'в окне есть правило этой плитки');
  ok(true, 'в окне показано правило, которое управляет плиткой');
  await js(`(() => {
    const m = document.querySelector('.modal');
    document.getElementById('r2-en').checked = true;
    document.getElementById('r2-dir').value = '0';
    document.getElementById('r2-thr').value = '18';
    document.getElementById('r2-hys').value = '0.5';
    const sel = document.getElementById('r2-act');
    sel.value = [...sel.options].find(o => o.textContent === 'Лампа в зале').value;
    document.getElementById('r2-actOn').value = '1';
    m.querySelector('#devRuleAdd').click();
  })()`);
  await waitNode(() => st.rules[2].en === true && st.rules[2].t === 18 && st.rules[2].a === Number(Object.keys(st.dev).find((k) => st.dev[k].l === 'Лампа в зале')), 'правило добавлено из окна плитки');
  ok(true, 'правило добавляется из окна плитки');
  await waitFor("!!document.querySelector('#modalRoot #r2-act')", 'новое правило показано в окне плитки');
  await js(`(() => {
    window.confirm = () => true;
    document.querySelector('.modal [data-del-rule="2"]').click();
  })()`);
  await waitFor("!!document.querySelector('.modal [data-del-confirm=\"2\"]:not([hidden])')", 'запрос подтверждения удаления правила');
  ok(true, 'перед удалением правила показывается подтверждение');
  await js("document.querySelector('.modal [data-del-no=\"2\"]').click()");
  ok(st.rules[2].en === true, 'кнопка «Отменить» оставляет правило');
  await js("document.querySelector('.modal [data-del-rule=\"2\"]').click()");
  await sleep(100);
  await js("document.querySelector('.modal [data-del-yes=\"2\"]').click()");
  await waitNode(() => st.rules[2].en === false && st.rules[2].a === -1, 'правило убрано из окна плитки');
  ok(true, 'правило убирается из окна плитки');
  await waitFor("!!document.querySelector('#modalRoot #devTmrForm')", 'окно плитки осталось открытым');
  await js(`(() => {
    const m = document.querySelector('.modal');
    document.getElementById('tmrMin').value = '10';
    m.querySelector('#devTmrForm').requestSubmit();
  })()`);
  await waitNode(() => { const l = st.dev[Number(Object.keys(st.dev).find((k) => st.dev[k].l === 'Лампа в зале'))]; return l && l.tm && l.tm.on === 1 && l.tm.m === 10; }, 'таймер запущен из окна плитки');
  ok(true, 'таймер запускается из окна настроек плитки');

  /* ---------- ESP-NOW: добавление датчика с перезагрузкой платы ---------- */
  await js("document.querySelector('[data-nav=sensors]').click()");
  await sleep(250);
  await js("document.querySelector('[data-edit-espnow=\"3\"]').click()");
  await sleep(250);
  const reboots = st.rebootCount;
  await js(`(() => {
    const m = document.querySelector('.modal');
    m.querySelector('#eName').value = 'Новый';
    m.querySelector('#eNode').value = '9';
    m.querySelector('#espForm').requestSubmit();
  })()`);
  await waitFor("!!document.querySelector('.busy-overlay')", 'показан экран ожидания перезагрузки');
  ok(true, 'во время перезагрузки показан экран ожидания');
  await waitNode(() => st.espnow.slots[3].d === 9 && st.espnow.slots[3].n === 'Новый', 'слот ESP-NOW сохранён', 20000);
  ok(st.rebootCount === reboots + 1, 'сохранение ESP-NOW перезагрузило плату');
  await waitFor("!document.querySelector('.busy-overlay') && [...document.querySelectorAll('.panel-card .item-title')].some(e => e.textContent === 'Новый')", 'приложение переподключилось и показало новый датчик', 20000);
  ok(true, 'после перезагрузки приложение само восстановило связь и обновило данные');

  /* ---------- вкладка «Датчики»: крупный датчик ---------- */
  await js("document.querySelector('[data-edit-sensor=\"1\"]').click()");
  await sleep(250);
  await js(`(() => {
    const m = document.querySelector('.modal');
    m.querySelector('#sName').value = 'Температура';
    m.querySelector('#sTopic').value = 'esp/temp';
    m.querySelector('#sUnit').value = '°C';
    m.querySelector('#senForm').requestSubmit();
  })()`);
  await waitNode(() => st.sen[1].n === 'Температура' && st.sen[1].t === 'esp/temp', 'крупный датчик сохранён');
  await waitFor("[...document.querySelectorAll('.panel-card .item-title')].some(e => e.textContent === 'Температура')", 'датчик в списке');
  ok(true, 'крупный датчик настраивается из интерфейса');

  /* ---------- окно «О программе» ---------- */
  await js("document.querySelector('#brandVersion').click()");
  await waitFor("!!document.querySelector('.modal') && document.querySelector('.modal').textContent.includes('О программе')", 'окно «О программе»');
  {
    const text = await js("document.querySelector('.modal').textContent");
    ok(text.includes('sunny-display') && text.includes('firmware/display/v1.30'), 'в окне «О программе» актуальная папка прошивки');
    ok(text.includes('Alximik') && text.includes('Нижнеудинск'), 'в окне «О программе» автор и город');
  }
  await js("document.querySelector('#aboutUpdate').click()");
  await waitFor("document.querySelector('#aboutUpdateStatus').textContent.includes('не настроена')", 'сообщение о ненастроенной проверке обновлений');
  ok(true, 'кнопка «Проверить обновления» отвечает, если репозиторий не задан');
  ok(
    await js("typeof window.espApi.downloadUpdate === 'function' && typeof window.espApi.onUpdateProgress === 'function'"),
    'в интерфейсе есть скачивание установки обновления',
  );
  {
    /* Подмена ответов для проверки автоматического обновления без сети. */
    ipcMain.removeHandler('app:checkUpdate');
    ipcMain.handle('app:checkUpdate', async () => ({
      ok: true,
      data: {
        configured: true,
        current: '1.0.0',
        latest: '9.9.9',
        available: true,
        url: 'https://example.com/release',
        installer: { name: 'Setup.9.9.9.exe', url: 'https://example.com/Setup.9.9.9.exe', size: 100 },
      },
    }));
    let dlCalled = false;
    ipcMain.removeHandler('app:downloadUpdate');
    ipcMain.handle('app:downloadUpdate', async () => {
      dlCalled = true;
      return { ok: true, data: { started: true, name: 'Setup.9.9.9.exe', version: '9.9.9' } };
    });
    await js("document.querySelector('#aboutUpdate').click()");
    await waitFor("document.querySelector('#aboutUpdateStatus').textContent.includes('запущен')", 'автоматическое скачивание обновления');
    ok(dlCalled, 'обновление скачивается сразу после проверки');
    const st = await js("document.querySelector('#aboutUpdateStatus').textContent");
    ok(/9\.9\.9/.test(st) && !/Открыть/.test(st), 'страница релиза не открывается, а сразу идёт обновление');
  }
  await js("document.querySelector('.modal [data-close]').click()");
  await sleep(150);

  /* ---------- настройки программы ---------- */
  await js("document.querySelector('#btnSettings').click()");
  await waitFor("!!document.querySelector('#setAutostart') && !!document.querySelector('#setNotify')", 'настройки программы в окне настроек');
  ok(true, 'в настройках есть автозапуск и уведомления');
  await waitFor("!!document.querySelector('#setFwRelease') && !!document.querySelector('#setGatesRelease') && !!document.querySelector('#setGatesIp')", 'кнопки обновления прошивок из релиза');
  ok(true, 'в настройках есть обновление прошивок дисплея и ворот из релиза');
  {
    const fwCalls = [];
    ipcMain.removeHandler('app:updateFirmware');
    ipcMain.handle('app:updateFirmware', async (_e, arg) => {
      fwCalls.push(arg);
      return {
        ok: true,
        data: { target: arg && arg.target, version: '1.0.14', name: arg && arg.target === 'gates' ? 'gates_relay-x4_v2-1.bin' : 'display_v1.30.bin' },
      };
    });
    await js("document.querySelector('#setFwRelease').click()");
    await waitFor("document.querySelector('#setFwStatus').textContent.includes('перезагружается')", 'обновление прошивки дисплея из релиза');
    ok(fwCalls.length === 1 && fwCalls[0] && fwCalls[0].target === 'display', 'кнопка «Обновить дисплей из релиза» запускает заливку');
    await js("(() => { const i = document.querySelector('#setGatesIp'); i.value = '127.0.0.1:18082'; document.querySelector('#setGatesRelease').click(); })()");
    await waitFor("document.querySelector('#setGatesFwStatus').textContent.includes('перезагружается')", 'обновление прошивки ворот из релиза');
    ok(fwCalls.length === 2 && fwCalls[1] && fwCalls[1].target === 'gates', 'кнопка «Обновить ворота из релиза» запускает заливку');
    const prefs = await js("window.espApi.getPrefs()");
    ok(prefs && prefs.ok && prefs.data && prefs.data.gatesIp === '127.0.0.1:18082', 'IP платы ворот сохраняется в настройках программы');
    await js("window.espApi.setPrefs({ gatesIp: '' })");
  }
  await js("document.querySelector('.modal [data-close]').click()");

  console.log(`\nUI OK: ${passed} проверок пройдено`);
}

let failed = false;
app.whenReady().then(async () => {
  try {
    await main();
  } catch (e) {
    failed = true;
    console.error('UI FAIL:', e && e.stack ? e.stack : e);
  } finally {
    try { if (mock) await mock.close(); } catch { /* ignore */ }
    app.exit(failed ? 1 : 0);
  }
});
