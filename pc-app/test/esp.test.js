'use strict';

/* Проверка клиента платы (electron/esp.js) на имитации прошивки SunnyDisplay. */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { startMock } = require('./mock-esp');
const { EspClient, probeHost, localSubnets } = require('../electron/esp');

let passed = 0;
function ok(cond, msg) {
  assert.ok(cond, msg);
  passed++;
}
function eq(a, b, msg) {
  assert.deepEqual(a, b, msg);
  passed++;
}

async function main() {
  const mock = await startMock(0);
  const st = mock.state;
  const esp = new EspClient({ ip: '127.0.0.1', port: mock.port });

  try {
    /* ---------- обнаружение ---------- */
    const probe = await probeHost('127.0.0.1', { port: mock.port, timeout: 1500 });
    ok(probe && Array.isArray(probe.dev) && probe.wifi === 1, 'probeHost находит плату по /jstatus');
    const bad = await probeHost('127.0.0.1', { port: mock.port + 1, timeout: 500 });
    eq(bad, null, 'probeHost возвращает null, если платы нет');
    ok(Array.isArray(localSubnets()), 'localSubnets возвращает список адресов');

    /* ---------- чтение конфигурации ---------- */
    const cfg = await esp.readConfig();

    eq(cfg.rooms.map((r) => r.name), ['Гостиная', 'Кухня', '', '', '', '', '', ''], 'комнаты разобраны');
    eq(cfg.devices.length, 4, 'найдены 4 плитки');
    const d0 = cfg.devices.find((d) => d.slot === 0);
    eq(d0, { slot: 0, label: 'Свет в кухне', topic: 'home/kitchen/light/status', cmd: 'home/kitchen/light/set', pay: 'ON|OFF', icon: 0, show: true, room: 1, src: 0, link: -1 }, 'плитка 0 разобрана полностью');
    const d1 = cfg.devices.find((d) => d.slot === 1);
    eq(d1.label, "Температура & 'улица' <тест>", 'HTML-сущности в названии декодированы');
    eq(d1.room, 0, 'комната плитки 1');
    eq(d1.icon, 1, 'иконка плитки 1');
    const d5 = cfg.devices.find((d) => d.slot === 5);
    eq(d5.show, false, 'галочка «на экране» = false разобрана');
    eq(d5.room, -1, 'плитка без комнаты');
    ok(!cfg.devices.some((d) => d.slot === 2 || d.slot === 4), 'пустые слоты и карточка «Новая плитка» не попали в список');

    eq(cfg.sensors.map((s) => ({ name: s.name, topic: s.topic, unit: s.unit })), [
      { name: 'Влажность почвы', topic: 'esp/soil/hum', unit: '%' },
      { name: '', topic: '', unit: '' },
    ], 'крупные датчики разобраны');

    eq(cfg.net, { lat: '54.907', lon: '100.197', tz: 8, shift: 0, brt: 60, nbr: 6, auto: true }, 'погода/экран разобраны');
    eq(cfg.mqtt, { server: '192.168.1.10', port: 1883, user: 'mq' }, 'настройки MQTT разобраны');
    eq(cfg.espnow.on, true, 'приём ESP-NOW включён');
    eq(cfg.espnow.slots.length, 8, 'восемь слотов ESP-NOW');
    eq({ name: cfg.espnow.slots[0].name, node: cfg.espnow.slots[0].node, metric: cfg.espnow.slots[0].metric }, { name: 'Теплица', node: 5, metric: 1 }, 'слот ESP-NOW 0');
    eq(cfg.espnow.slots[0].live, { value: 24.7, unit: 'C', age: 12, batt: 80 }, 'живое значение ESP-NOW разобрано');
    eq(cfg.espnow.slots[1].node, -1, 'пустой слот ESP-NOW = -1');
    eq({ name: cfg.espnow.slots[2].name, node: cfg.espnow.slots[2].node, metric: cfg.espnow.slots[2].metric }, { name: 'Улица', node: 7, metric: 2 }, 'слот ESP-NOW 2');

    eq(cfg.scenes.length, 6, 'шесть сценариев');
    const sc0 = cfg.scenes[0];
    eq(
      { name: sc0.name, cmds: sc0.cmds, off: sc0.off, start: sc0.start, stop: sc0.stop, dur: sc0.dur, condT: sc0.condT, condCmp: sc0.condCmp, icon: sc0.icon, enabled: sc0.enabled },
      { name: 'Утро', cmds: 'home/kitchen/light/set=ON\nhome/plug/set=ON', off: 'home/kitchen/light/set=OFF', start: '07:30', stop: '', dur: 60, condT: '', condCmp: 0, icon: 14, enabled: true },
      'сценарий 0 разобран',
    );
    eq(sc0.wday, 127, 'дни сценария 0: все отмечены');
    const sc3 = cfg.scenes[3];
    eq({ name: sc3.name, start: sc3.start, stop: sc3.stop, condT: sc3.condT, condV: sc3.condV, condCmp: sc3.condCmp, icon: sc3.icon, enabled: sc3.enabled }, { name: 'Ночь', start: '23:00', stop: '06:30', condT: 'home/out/temp', condV: '10', condCmp: 1, icon: 15, enabled: false }, 'сценарий 3 разобран');
    eq(sc3.wday, 0b0010101, 'дни сценария 3');

    eq(cfg.rules.length, 8, 'восемь правил');
    eq(cfg.rules[0], { slot: 0, en: true, sen: 100, dir: 0, thr: 20, hys: 0.5, act: 3, actOn: 1 }, 'правило 0 разобрано');
    eq({ en: cfg.rules[1].en, act: cfg.rules[1].act, actOn: cfg.rules[1].actOn }, { en: false, act: -1, actOn: 1 }, 'пустое правило разобрано');

    /* ---------- живое состояние ---------- */
    const js = await esp.jstatus();
    eq(js.dev.find((d) => d.i === 0).s, 1, '/jstatus: реле включено');
    eq(js.dev.find((d) => d.i === 1).v, '23.4', '/jstatus: значение датчика');
    eq(js.sen[0].v, '41', '/jstatus: крупный датчик');
    eq(js.hm, '12:34:56', '/jstatus: время');

    /* ---------- команды ---------- */
    await esp.command(0, false);
    eq(st.dev[0].s, 0, 'command(0,false) переключает реле');
    await esp.command(0, true);
    eq(st.dev[0].s, 1, 'command(0,true) включает реле');
    await assert.rejects(() => esp.command(99, true), /не смогла переключить/, 'command по несуществующему слоту отклоняется');
    passed++;
    st.mqtt.srv = '';
    await assert.rejects(() => esp.command(0, true), /MQTT/, 'command без MQTT сообщает об ошибке');
    passed++;
    st.mqtt.srv = '192.168.1.10';

    /* ---------- таймер плитки ---------- */
    await esp.timer({ slot: 0, act: 0, min: 30, condT: '', condV: '', condCmp: 0, go: 1 });
    eq(st.dev[0].tm, { a: 0, m: 30, ct: '', cv: '', cc: 0, on: 1, w: 0, l: 30 }, 'timer запускает таймер плитки');
    const jsTmr = await esp.jstatus();
    eq(jsTmr.dev.find((d) => d.i === 0).tm.on, 1, '/jstatus: таймер плитки виден');
    await esp.timer({ slot: 0, act: 1, min: 15, condT: 'home/out/temp', condV: '25', condCmp: 2, go: 1 });
    eq(st.dev[0].tm.ct, 'home/out/temp', 'timer сохраняет условие');
    await esp.timer({ slot: 0, go: 2 });
    eq(st.dev[0].tm, undefined, 'timer отменяет таймер');
    await assert.rejects(() => esp.timer({ slot: 0, min: 0, go: 1 }), /минут/, 'timer без времени отклоняется');
    passed++;

    /* ---------- создание, изменение, удаление плитки ---------- */
    await esp.saveDevice({ slot: null, label: 'Новый датчик', topic: 'home/new/state', cmd: '', pay: '1|0', icon: 2, show: true, room: 1 });
    ok(st.dev[2] && st.dev[2].l === 'Новый датчик' && st.dev[2].ix === 2 && st.dev[2].r === 1 && st.dev[2].sh === true, 'новая плитка заняла первый свободный слот 2');
    let cfg2 = await esp.readConfig();
    const dn = cfg2.devices.find((d) => d.slot === 2);
    eq({ label: dn.label, topic: dn.topic, room: dn.room, icon: dn.icon }, { label: 'Новый датчик', topic: 'home/new/state', room: 1, icon: 2 }, 'новая плитка читается обратно');
    await esp.saveDevice({ ...dn, label: 'Переименован', cmd: 'home/new/set', pay: '1|0', icon: 11, show: false, room: 0 });
    ok(st.dev[2].l === 'Переименован' && st.dev[2].c === 'home/new/set' && st.dev[2].ix === 11 && st.dev[2].sh === false && st.dev[2].r === 0, 'изменение плитки сохраняется');
    await esp.deleteDevice(2);
    ok(!st.dev[2], 'удаление плитки очищает слот');

    /* ---------- перемещение плиток и переназначение правил ---------- */
    // Перемещаем «Лампу» (слот 3) перед «Температурой» (слот 1) в комнате «Гостиная»
    await esp.moveDevice({ slot: 3, room: 0, beforeSlot: 1 });
    eq(st.dev[0].l, 'Лампа в зале', 'после перемещения Лампа встала в слот 0');
    eq(st.dev[1].l, "Температура & 'улица' <тест>", 'Температура осталась в слоте 1');
    eq(st.dev[3].l, 'Свет в кухне', 'Свет переехал в слот 3');
    eq(st.dev[3].r, 1, 'Свет остался в комнате «Кухня»');
    eq(st.dev[0].r, 0, 'Лампа осталась в комнате «Гостиная»');
    eq(st.rules[0].a, 0, 'действие правила переназначено на новый слот Лампы');
    const cfg3 = await esp.readConfig();
    const room0 = cfg3.devices.filter((d) => d.room === 0).sort((a, b) => a.slot - b.slot).map((d) => d.label);
    eq(room0, ['Лампа в зале', "Температура & 'улица' <тест>"], 'порядок плиток в комнате «Гостиная» верный');
    eq(cfg3.rules[0].act, 0, 'правило после перемещения читается с новым слотом');

    // Перемещение в другую комнату в конец
    await esp.moveDevice({ slot: 5, room: 0, beforeSlot: null });
    const cfg4 = await esp.readConfig();
    const room0b = cfg4.devices.filter((d) => d.room === 0).sort((a, b) => a.slot - b.slot).map((d) => d.label);
    eq(room0b, ['Лампа в зале', "Температура & 'улица' <тест>", 'Розетка'], 'плитка добавлена в конец комнаты');
    eq(cfg4.rules[0].act, cfg4.devices.find((d) => d.label === 'Лампа в зале').slot, 'правило по-прежнему указывает на Лампу');

    // Перетаскивание в «Без комнаты»
    const rozSlot = Number(Object.keys(st.dev).find((k) => st.dev[k].l === 'Розетка'));
    await esp.moveDevice({ slot: rozSlot, room: -1, beforeSlot: null });
    const rozNow = Object.keys(st.dev).find((k) => st.dev[k].l === 'Розетка');
    eq(st.dev[rozNow].r, -1, 'Розетка перенесена в «Без комнаты»');
    const lampSlot = Object.keys(st.dev).find((k) => st.dev[k].l === 'Лампа в зале');
    await esp.moveDevice({ slot: Number(lampSlot), room: -1, beforeSlot: null });
    const cfg5 = await esp.readConfig();
    eq(cfg5.devices.find((d) => d.label === 'Лампа в зале').room, -1, 'плитка перенесена в «Без комнаты»');
    eq(cfg5.rules[0].act, cfg5.devices.find((d) => d.label === 'Лампа в зале').slot, 'правило указывает на Лампу и после переноса');

    /* ---------- комнаты: порядок, создание, переименование, удаление ---------- */
    const before = await esp.readConfig();
    const kitchenSlot = before.devices.find((d) => d.label === 'Свет в кухне').slot;
    await esp.moveRoom({ slot: 0, beforeSlot: null }); // «Гостиная» после «Кухни»
    eq(st.rooms.slice(0, 2), ['Кухня', 'Гостиная'], 'комната перемещена в конец списка');
    eq(st.dev[kitchenSlot].r, 0, 'плитка комнаты «Кухня» осталась в «Кухне» после смены индекса');
    const cfg6 = await esp.readConfig();
    eq(cfg6.devices.find((d) => d.label === 'Свет в кухне').room, 0, 'после перемещения «Свет в кухне» в комнате с именем «Кухня»');
    eq(cfg6.rooms.find((r) => r.slot === 0).name, 'Кухня', 'комната 0 = Кухня');

    await esp.moveRoom({ slot: 1, beforeSlot: 0 }); // вернуть «Гостиную» на первое место
    eq(st.rooms.slice(0, 2), ['Гостиная', 'Кухня'], 'комната возвращена на первое место');

    const newIdx = await esp.saveRoom({ slot: null, name: 'Спальня' });
    eq(newIdx, 2, 'новая комната заняла первый свободный слот');
    await assert.rejects(() => esp.saveRoom({ slot: null, name: 'Спальня' }), /уже есть/, 'дубль комнаты отклоняется');
    passed++;
    const ren = await esp.saveRoom({ slot: 2, name: 'Детская' });
    eq(ren, 2, 'комната переименована');
    eq(st.rooms[2], 'Детская', 'новое имя комнаты в плате');
    const roomDevSlot = cfg6.devices.find((d) => d.label === 'Розетка').slot;
    await esp.moveDevice({ slot: roomDevSlot, room: 2, beforeSlot: null });
    await esp.deleteRoom(2);
    eq(st.rooms[2], '', 'комната удалена');
    ok(st.dev[roomDevSlot].r === -1, 'плитка удалённой комнаты перешла в «Без комнаты»');

    /* ---------- крупные датчики ---------- */
    await esp.saveSensor({ slot: 1, name: 'Температура', topic: 'esp/temp', unit: '°C' });
    let cfg7 = await esp.readConfig();
    eq(cfg7.sensors[1], { slot: 1, name: 'Температура', topic: 'esp/temp', unit: '°C' }, 'крупный датчик сохранён');
    await esp.saveSensor({ slot: 1, name: '', topic: '', unit: '' });
    cfg7 = await esp.readConfig();
    eq(cfg7.sensors[1].name, '', 'крупный датчик убран');

    /* ---------- ESP-NOW + перезагрузка ---------- */
    const rebootsBefore = st.rebootCount;
    const slots = [
      { name: 'Теплица', node: 5, metric: 1 },
      { name: '', node: -1, metric: 1 },
      { name: 'Улица', node: 7, metric: 2 },
      { name: 'Новый', node: 9, metric: 1 },
    ];
    await esp.saveEspNow({ enabled: true, slots });
    ok(st.rebootCount === rebootsBefore + 1, 'сохранение ESP-NOW перезагружает плату');
    eq({ n: st.espnow.slots[3].n, d: st.espnow.slots[3].d, m: st.espnow.slots[3].m }, { n: 'Новый', d: 9, m: 1 }, 'слот ESP-NOW 3 сохранён');
    eq(st.espnow.on, true, 'приём ESP-NOW остался включён');
    let cfg8 = await esp.readConfig();
    eq({ name: cfg8.espnow.slots[3].name, node: cfg8.espnow.slots[3].node, metric: cfg8.espnow.slots[3].metric }, { name: 'Новый', node: 9, metric: 1 }, 'новый слот ESP-NOW читается после перезагрузки');
    await esp.saveEspNow({ enabled: true, slots: [{ name: 'Теплица', node: 5, metric: 1 }, { name: '', node: -1, metric: 1 }, { name: 'Улица', node: 7, metric: 2 }, { name: '', node: -1, metric: 1 }] });
    eq(st.espnow.slots[3].d, -1, 'удаление слота ESP-NOW ставит узел -1');
    await esp.saveEspNow({ enabled: false, slots: [{ name: 'Теплица', node: 5, metric: 1 }, { name: '', node: -1, metric: 1 }, { name: 'Улица', node: 7, metric: 2 }, { name: '', node: -1, metric: 1 }] });
    eq(st.espnow.on, false, 'приём ESP-NOW выключается');
    await esp.saveEspNow({ enabled: true, slots: [{ name: 'Теплица', node: 5, metric: 1 }, { name: '', node: -1, metric: 1 }, { name: 'Улица', node: 7, metric: 2 }, { name: '', node: -1, metric: 1 }] });
    eq(st.espnow.on, true, 'приём ESP-NOW снова включается');

    /* ---------- MQTT, погода, яркость, ночной режим ---------- */
    await esp.saveMqtt({ server: '10.0.0.5', port: 1884, user: 'user1', pass: 'secret' });
    eq({ srv: st.mqtt.srv, port: st.mqtt.port, user: st.mqtt.user, pass: st.mqtt.pass }, { srv: '10.0.0.5', port: 1884, user: 'user1', pass: 'secret' }, 'настройки MQTT сохранены');
    eq(st.espnow.on, true, 'сохранение MQTT не выключило ESP-NOW');
    eq(st.net.auto, true, 'сохранение MQTT не сбросило автояркость');
    await esp.saveMqtt({ server: '10.0.0.5', port: 1884, user: 'user1', pass: '' });
    eq(st.mqtt.pass, 'secret', 'пустой пароль не меняет сохранённый');

    await esp.saveNet({ lat: '55.1', lon: '82.9', tz: 7, shift: 5, auto: false, brt: 75, nbr: 20 });
    eq(st.net, { lat: '55.1', lon: '82.9', tz: 7, shift: 5, auto: false, brt: 75, nbr: 20 }, 'погода, время и автояркость сохранены');
    eq(st.mqtt.srv, '10.0.0.5', 'сохранение погоды не сбросило MQTT');

    await esp.setBrightness(42);
    eq(st.net.brt, 42, 'яркость меняется сразу');
    await esp.setNightBrightness(12);
    eq(st.net.nbr, 12, 'яркость ночных часов меняется сразу');
    eq(await esp.toggleNight(), true, 'ночной режим включается');
    eq(st.noct, 1, 'ночной режим включён в плате');
    eq(await esp.toggleNight(), false, 'ночной режим выключается');

    /* ---------- сценарии ---------- */
    const scene1 = {
      slot: 1, name: 'Вечер', cmds: 'home/a/set=1\nhome/b/set=ON', off: 'home/a/set=0', start: '19:00', stop: '', dur: 90,
      wday: 1 << 4, condT: 'home/out/temp', condV: '15', condCmp: 1, icon: 15, enabled: false,
    };
    await esp.saveScene(scene1);
    let cfg9 = await esp.readConfig();
    const s1 = cfg9.scenes[1];
    eq({ ...s1, slot: undefined }, { slot: undefined, name: 'Вечер', cmds: 'home/a/set=1\nhome/b/set=ON', off: 'home/a/set=0', start: '19:00', stop: '', dur: 90, wday: 1 << 4, condT: 'home/out/temp', condV: '15', condCmp: 1, icon: 15, enabled: false }, 'сценарий сохранён и прочитан обратно');
    await esp.setSceneEnabled(1, true);
    eq(st.scenes[1].en, true, 'сценарий включается');
    st.runs.length = 0;
    await esp.runScene(1);
    eq(st.runs.length, 1, 'сценарий запущен');
    eq(st.runs[0].cmds, ['home/a/set=1', 'home/b/set=ON'], 'команды сценария отправлены');
    await assert.rejects(() => esp.runScene(2), /нет команд/, 'пустой сценарий не запускается');
    passed++;
    st.mqtt.srv = '';
    await assert.rejects(() => esp.runScene(1), /MQTT/, 'без MQTT сценарий сообщает об ошибке');
    passed++;
    st.mqtt.srv = '10.0.0.5';
    await esp.saveScene({ slot: 1, name: '', cmds: '', off: '', start: '', stop: '', dur: 0, wday: 0, condT: '', condV: '', condCmp: 0, icon: 0, enabled: false });
    eq(st.scenes[1].n, '', 'сценарий очищен');

    /* ---------- правила ---------- */
    let rules = await esp.readConfig().then((c) => c.rules);
    rules[2] = { slot: 2, en: true, sen: 100, dir: 1, thr: 30.5, hys: 1.5, act: 5, actOn: 0 };
    await esp.saveRules(rules);
    rules = await esp.readConfig().then((c) => c.rules);
    eq(rules[2], { slot: 2, en: true, sen: 100, dir: 1, thr: 30.5, hys: 1.5, act: 5, actOn: 0 }, 'правило сохранено и прочитано обратно');
    eq(rules[0].en, true, 'остальные правила сохранены');

    /* ---------- SD-карта ---------- */
    const sdInfo = await esp.sdList();
    ok(sdInfo.sd && sdInfo.total === 30436 && sdInfo.free === sdInfo.total - sdInfo.used, 'sdList: статус и свободное место карты');
    eq(sdInfo.files.map((f) => f.name).sort(), ['log.txt', 'nvs_backup.json'], 'sdList: список файлов карты');
    eq(sdInfo.files.find((f) => f.name === 'log.txt').size, Buffer.byteLength(st.sd.files['log.txt']), 'sdList: размер файла');
    const logText = await esp.sdDownloadText('log.txt');
    eq(logText, st.sd.files['log.txt'], 'sdDownloadText скачивает лог с SD');
    const bakText = await esp.sdDownloadText('nvs_backup.json');
    ok(bakText.includes('HomeWiFi') && st.sd.downloads.includes('nvs_backup.json'), 'sdDownloadText скачивает бэкап настроек');
    await assert.rejects(() => esp.sdDownloadText('nope.txt'), /No file/, 'sdDownloadText отклоняет несуществующий файл');
    passed++;
    await assert.rejects(() => esp.sdFlash(), /firmware\.bin/, 'sdFlash без firmware.bin на карте сообщает об ошибке');
    passed++;
    st.sd.files['firmware.bin'] = 'BIN';
    const rebootsSd = st.rebootCount;
    await esp.sdFlash();
    ok(st.sd.flashes === 1 && st.rebootCount === rebootsSd + 1, 'sdFlash прошивает плату с SD и ждёт перезагрузку');
    const jsSd = await esp.jstatus();
    eq({ sd: jsSd.sd, fw: jsSd.fw, sdFree: jsSd.sdFree, sdTotal: jsSd.sdTotal, ssid: jsSd.ssid }, { sd: 1, fw: '1.30-fix3', sdFree: 29216, sdTotal: 30436, ssid: 'HomeWiFi' }, '/jstatus: статус SD, свободное место, версия прошивки и SSID');
    await esp.sdDelete('log.txt');
    ok(!('log.txt' in st.sd.files), 'sdDelete удаляет файл с SD');
    await assert.rejects(() => esp.sdDelete('log.txt'), /No file/, 'sdDelete: несуществующий файл — ошибка');
    await assert.rejects(() => esp.sdDelete('../secret'), /Bad file name/, 'sdDelete: неверное имя файла — ошибка');
    passed++;
    const rmAll = await esp.sdDeleteAll();
    ok(Object.keys(st.sd.files).length === 0 && /удалено/.test(rmAll), 'sdDeleteAll удаляет все файлы с SD');

    /* ---------- экспорт и импорт настроек ---------- */
    const exp = await esp.exportData();
    eq(exp.format, 1, 'экспорт: формат файла');
    ok(
      Array.isArray(exp.rooms) && Array.isArray(exp.devices) && Array.isArray(exp.scenes) && Array.isArray(exp.rules),
      'экспорт: в файле комнаты, плитки, сценарии и правила',
    );
    eq(
      { wifi: exp.wifi, mqtt: exp.mqtt, net: exp.net, sensors: exp.sensors.map((s) => s.name) },
      {
        wifi: { ssid: st.wifiSsid },
        mqtt: { server: st.mqtt.srv, port: st.mqtt.port, user: st.mqtt.user },
        net: { lat: st.net.lat, lon: st.net.lon, tz: st.net.tz, shift: st.net.shift, auto: st.net.auto, brt: st.net.brt, nbr: st.net.nbr },
        sensors: st.sen.map((s) => s.n),
      },
      'экспорт: Wi-Fi, MQTT, сеть и датчики',
    );
    ok(
      exp.espnow && exp.espnow.enabled === true && exp.espnow.slots.length === 8 && exp.espnow.relays.length === 8,
      'экспорт: ESP-NOW и реле',
    );
    const data = JSON.parse(JSON.stringify(exp));
    data.rooms[0].name = 'Зал';
    data.rooms[2] = { slot: 2, name: 'Кабинет' };
    data.devices = [
      { slot: 0, label: 'Люстра', topic: 'home/hall/light/status', cmd: 'home/hall/light/set', pay: 'ON|OFF', icon: 3, show: false, room: 0, src: 0, link: -1 },
      { slot: 7, label: 'Вентилятор', topic: 'home/fan/status', cmd: 'home/fan/set', pay: '1|0', icon: 5, show: true, room: 2, src: 0, link: -1 },
    ];
    data.scenes[0] = { ...data.scenes[0], name: 'Завтрак', cmds: 'home/hall/light/set=ON', enabled: false };
    data.scenes[1] = { slot: 1, name: '', cmds: '', off: '', start: '', stop: '', dur: 0, wday: 0, condT: '', condV: '', condCmp: 0, icon: 0, enabled: false };
    data.rules[0] = { slot: 0, en: true, sen: 0, dir: 1, thr: 27, hys: 1, act: 7, actOn: 0 };
    const sum = await esp.importData(data);
    ok(sum.rooms >= 2 && sum.devices >= 2 && sum.scenes >= 1 && sum.rules >= 1, 'импорт вернул сводку');
    const after = await esp.readConfig();
    eq(after.rooms[0].name, 'Зал', 'импорт: комната переименована');
    eq(after.rooms[2].name, 'Кабинет', 'импорт: новая комната добавлена');
    eq(after.devices.map((d) => d.label).sort(), ['Вентилятор', 'Люстра'], 'импорт: плитки заменены');
    const lamp = after.devices.find((d) => d.slot === 0);
    eq(
      { label: lamp.label, icon: lamp.icon, show: lamp.show, room: lamp.room, cmd: lamp.cmd },
      { label: 'Люстра', icon: 3, show: false, room: 0, cmd: 'home/hall/light/set' },
      'импорт: свойства плитки',
    );
    eq(after.scenes[0].name, 'Завтрак', 'импорт: сценарий обновлён');
    eq(after.scenes[1].name, '', 'импорт: пустой слот сценария очищен');
    eq(after.rules[0], { slot: 0, en: true, sen: 0, dir: 1, thr: 27, hys: 1, act: 7, actOn: 0 }, 'импорт: правило обновлено');
    await assert.rejects(() => esp.importData({ format: 1 }), /нет комнат/, 'импорт файла без настроек отклоняется');
    passed++;

    const exp2 = await esp.exportData();
    const data2 = JSON.parse(JSON.stringify(exp2));
    data2.mqtt = { server: '10.0.0.9', port: 1884, user: 'm2' };
    data2.net = { lat: '55.1', lon: '82.9', tz: 7, shift: -15, auto: false, brt: 80, nbr: 12 };
    data2.sensors[0] = { slot: 0, name: 'Почва', topic: 'esp/soil/hum2', unit: '%' };
    data2.wifi = { ssid: 'GardenWiFi' };
    data2.espnow.enabled = false;
    data2.espnow.slots[1] = { slot: 1, name: 'Баня', node: 12, metric: 2 };
    data2.espnow.relays[0] = { slot: 0, name: 'Насос', node: 7, idx: 1, gate: false, thermEn: true, thermInv: true, thermThr: 28.5, thermHys: 1.5 };
    const sum2 = await esp.importData(data2);
    eq(
      { mqtt: sum2.mqtt, net: sum2.net, wifi: sum2.wifi, sensors: sum2.sensors >= 1, espnow: sum2.espnow >= 1, relays: sum2.relays >= 1 },
      { mqtt: 1, net: 1, wifi: 1, sensors: true, espnow: true, relays: true },
      'импорт: изменены MQTT, сеть, датчик, Wi-Fi, ESP-NOW и реле',
    );
    eq(st.mqtt.srv, '10.0.0.9', 'импорт: сервер MQTT');
    eq({ port: st.mqtt.port, user: st.mqtt.user }, { port: 1884, user: 'm2' }, 'импорт: порт и логин MQTT');
    eq({ lat: st.net.lat, lon: st.net.lon, tz: st.net.tz, shift: st.net.shift, auto: st.net.auto, brt: st.net.brt, nbr: st.net.nbr }, { lat: '55.1', lon: '82.9', tz: 7, shift: -15, auto: false, brt: 80, nbr: 12 }, 'импорт: широта, долгота, часовой пояс, сдвиг, автояркость, яркость и яркость ночи');
    eq({ n: st.sen[0].n, t: st.sen[0].t, u: st.sen[0].u }, { n: 'Почва', t: 'esp/soil/hum2', u: '%' }, 'импорт: датчик');
    eq(st.wifiSsid, 'GardenWiFi', 'импорт: имя сети Wi-Fi');
    eq({ on: st.espnow.on, n: st.espnow.slots[1].n, d: st.espnow.slots[1].d, m: st.espnow.slots[1].m }, { on: false, n: 'Баня', d: 12, m: 2 }, 'импорт: ESP-NOW выключен и слот обновлён');
    eq({ n: st.relays[0].n, d: st.relays[0].d, x: st.relays[0].x, c: st.relays[0].c, i: st.relays[0].i, t: st.relays[0].t, g: st.relays[0].g }, { n: 'Насос', d: 7, x: 1, c: true, i: 1, t: 28.5, g: 1.5 }, 'импорт: реле-узел');
    const exp3 = await esp.exportData();
    eq({ ssid: exp3.wifi.ssid, mqtt: exp3.mqtt, sensor: exp3.sensors[0].name, relay: exp3.espnow.relays[0].name }, { ssid: 'GardenWiFi', mqtt: { server: '10.0.0.9', port: 1884, user: 'm2' }, sensor: 'Почва', relay: 'Насос' }, 'экспорт после импорта возвращает новые настройки');
    const sum3 = await esp.importData(exp3);
    eq({ mqtt: sum3.mqtt, net: sum3.net, wifi: sum3.wifi }, { mqtt: 0, net: 0, wifi: 0 }, 'импорт тех же настроек ничего не пересохраняет');
    passed++;

    /* ---------- проверка обновлений ---------- */
    {
      const { compareVersions, isNewer, buildLatestUrl, parseRelease, checkForUpdate } = require('../electron/update');
      eq(compareVersions('1.0.10', '1.0.9'), 1, 'сравнение версий: 1.0.10 новее 1.0.9');
      eq(compareVersions('v1.2.0', '1.2.0'), 0, 'сравнение версий: префикс v не важен');
      ok(isNewer('1.1.0', '1.0.10') && !isNewer('1.0.10', '1.0.10'), 'isNewer определяет новую версию');
      eq(buildLatestUrl('Alximik/smart-home'), 'https://api.github.com/repos/Alximik/smart-home/releases/latest', 'адрес последнего релиза GitHub');
      eq(buildLatestUrl('https://github.com/Alximik/smart-home.git'), 'https://api.github.com/repos/Alximik/smart-home/releases/latest', 'ссылка на репозиторий тоже принимается');
      let badRepo = false;
      try { buildLatestUrl('плохой репозиторий'); } catch { badRepo = true; }
      ok(badRepo, 'неверное имя репозитория отклоняется');
      eq(parseRelease({ tag_name: 'v1.2.3', html_url: 'https://github.com/a/b/releases/tag/v1.2.3', body: 'Заметки' }), { version: '1.2.3', url: 'https://github.com/a/b/releases/tag/v1.2.3', notes: 'Заметки', publishedAt: '' }, 'разбор ответа GitHub');
      const none = await checkForUpdate({ current: '1.0.10', repo: '' });
      eq(none, { configured: false, current: '1.0.10' }, 'без репозитория проверка выключена');
      const fake = async () => ({ status: 200, json: { tag_name: 'v1.2.0', html_url: 'https://github.com/Alximik/smart-home/releases/tag/v1.2.0', body: 'Новости' } });
      const upd = await checkForUpdate({ current: '1.0.10', repo: 'Alximik/smart-home', request: fake });
      eq({ configured: upd.configured, current: upd.current, latest: upd.latest, available: upd.available, url: upd.url }, { configured: true, current: '1.0.10', latest: '1.2.0', available: true, url: 'https://github.com/Alximik/smart-home/releases/tag/v1.2.0' }, 'найдено новое обновление');
      const same = await checkForUpdate({ current: '1.2.0', repo: 'Alximik/smart-home', request: fake });
      ok(!same.available, 'та же версия не считается обновлением');
      let missing = '';
      try { await checkForUpdate({ current: '1.0.10', repo: 'Alximik/smart-home', request: async () => ({ status: 404, json: null }) }); } catch (e) { missing = e.message; }
      ok(/Релизы/.test(missing), 'отсутствие релизов сообщается понятно');

      /* ---------- скачивание и установка обновления ---------- */
      const { pickInstallerAsset, safeFileName, downloadUpdate } = require('../electron/update');
      eq(
        pickInstallerAsset([
          { name: 'latest.yml', browser_download_url: 'https://github.com/a/b/latest.yml', size: 100 },
          { name: 'Setup.1.2.0.exe', browser_download_url: 'https://github.com/a/b/Setup.1.2.0.exe', size: 1000 },
          { name: 'Setup.1.2.0.exe.blockmap', browser_download_url: 'https://github.com/a/b/x.blockmap', size: 10 },
        ]),
        { name: 'Setup.1.2.0.exe', url: 'https://github.com/a/b/Setup.1.2.0.exe', size: 1000 },
        'из файлов релиза выбирается установщик .exe',
      );
      eq(pickInstallerAsset([{ name: 'latest.yml', browser_download_url: 'https://github.com/a/b/latest.yml' }]), null, 'без .exe установщика нет');
      eq(pickInstallerAsset(null), null, 'пустой список файлов не ломает выбор');
      eq(safeFileName('../../зло.exe'), 'зло.exe', 'имя файла очищается от путей');
      eq(safeFileName(''), 'setup.exe', 'пустое имя заменяется на setup.exe');

      const payload = Buffer.alloc(300000, 7);
      const srv = http.createServer((req, res) => {
        if (req.url === '/redir') {
          res.writeHead(302, { Location: '/file.exe' });
          res.end();
          return;
        }
        if (req.url === '/file.exe') {
          res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': payload.length });
          res.end(payload);
          return;
        }
        res.writeHead(404);
        res.end();
      });
      await new Promise((r) => srv.listen(0, '127.0.0.1', r));
      const port = srv.address().port;
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smarthome-upd-'));
      try {
        const relJson = {
          tag_name: 'v1.2.0',
          html_url: 'https://github.com/Alximik/smart-home/releases/tag/v1.2.0',
          body: 'Новости',
          assets: [{ name: 'Setup.1.2.0.exe', browser_download_url: `http://127.0.0.1:${port}/redir`, size: payload.length }],
        };
        const found = await checkForUpdate({ current: '1.0.10', repo: 'Alximik/smart-home', request: async () => ({ status: 200, json: relJson }) });
        ok(found.installer && found.installer.name === 'Setup.1.2.0.exe' && /\/redir$/.test(found.installer.url), 'проверка обновлений возвращает установщик релиза');
        let events = 0;
        const dl = await downloadUpdate({ installer: found.installer, dir: tmpDir, onProgress: () => { events++; } });
        const got = fs.readFileSync(dl.path);
        ok(got.length === payload.length && got[0] === 7 && got[got.length - 1] === 7, 'установщик скачан целиком по переадресации GitHub');
        ok(events > 0, 'во время скачивания сообщается прогресс');
        let bad = '';
        try { await downloadUpdate({ installer: { name: 'Setup.exe', url: `http://127.0.0.1:${port}/missing.exe` }, dir: tmpDir }); } catch (e) { bad = e.message; }
        ok(/кодом 404/.test(bad), 'ошибка скачивания сообщается понятно');
        let none = '';
        try { await downloadUpdate({ installer: null, dir: tmpDir }); } catch (e) { none = e.message; }
        ok(/установщика/.test(none), 'без установщика скачивание отклоняется');
        let badName = '';
        try { await downloadUpdate({ installer: { name: 'notes.txt', url: 'https://github.com/a/b/notes.txt' }, dir: tmpDir }); } catch (e) { badName = e.message; }
        ok(/\.exe/.test(badName), 'не-.exe файл не принимается за установщик');
      } finally {
        srv.close();
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    }

    /* ---------- обновление прошивок плат из релиза ---------- */
    {
      const { pickFirmwareAsset, downloadFirmware, checkForUpdate } = require('../electron/update');
      const { uploadFirmwareTo } = require('../electron/esp');
      const assets = [
        { name: 'Setup.1.0.14.exe', browser_download_url: 'https://github.com/a/b/Setup.1.0.14.exe', size: 1000 },
        { name: 'display_v1.30.bin', browser_download_url: 'https://github.com/a/b/display_v1.30.bin', size: 200 },
        { name: 'gates_relay-x4_v2-1.bin', browser_download_url: 'https://github.com/a/b/gates_relay-x4_v2-1.bin', size: 300 },
        { name: 'gates_battery-c3_v1.bin', browser_download_url: 'https://github.com/a/b/gates_battery-c3_v1.bin', size: 400 },
      ];
      eq(pickFirmwareAsset(assets, 'display'), { name: 'display_v1.30.bin', url: 'https://github.com/a/b/display_v1.30.bin', size: 200 }, 'выбор прошивки дисплея из релиза');
      eq(pickFirmwareAsset(assets, 'gates'), { name: 'gates_relay-x4_v2-1.bin', url: 'https://github.com/a/b/gates_relay-x4_v2-1.bin', size: 300 }, 'выбор прошивки ворот (без батарейного узла)');
      eq(pickFirmwareAsset([], 'display'), null, 'без прошивок в релизе выбор пустой');
      eq(pickFirmwareAsset(null, 'gates'), null, 'пустой список файлов не ломает выбор прошивки');
      const found = await checkForUpdate({
        current: '1.0.14',
        repo: 'Alximik/smart-home',
        request: async () => ({ status: 200, json: { tag_name: 'v1.0.14', assets } }),
      });
      ok(found.firmwares && found.firmwares.display && found.firmwares.gates && found.installer, 'проверка релиза возвращает прошивки и установщик');

      const payload = Buffer.alloc(8192, 3);
      let uploads = 0;
      let lastBody = null;
      const srv = http.createServer((req, res) => {
        if (req.url === '/update' && req.method === 'POST') {
          const chunks = [];
          req.on('data', (c) => chunks.push(c));
          req.on('end', () => {
            uploads++;
            lastBody = Buffer.concat(chunks);
            res.writeHead(200, { 'Content-Type': 'text/plain' });
            res.end('OK');
          });
          return;
        }
        res.writeHead(404);
        res.end();
      });
      await new Promise((r) => srv.listen(0, '127.0.0.1', r));
      const port = srv.address().port;
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smarthome-fw-'));
      try {
        const dl = await downloadFirmware({ firmware: { name: 'display_v1.30.bin', url: `http://127.0.0.1:${port}/missing.bin` }, dir: tmpDir }).catch((e) => e.message);
        ok(/кодом 404/.test(String(dl)), 'ошибка скачивания прошивки сообщается понятно');
        const dlBad = await downloadFirmware({ firmware: { name: 'notes.txt', url: 'https://github.com/a/b/notes.txt' }, dir: tmpDir }).catch((e) => e.message);
        ok(/\.bin/.test(String(dlBad)), 'не-.bin файл не принимается за прошивку');
        const dlNone = await downloadFirmware({ firmware: null, dir: tmpDir }).catch((e) => e.message);
        ok(/прошивки/.test(String(dlNone)), 'без файла прошивки скачивание отклоняется');

        const fwFile = path.join(tmpDir, 'gates_relay-x4_v2-1.bin');
        fs.writeFileSync(fwFile, payload);
        const text = await uploadFirmwareTo('127.0.0.1', port, fwFile, { timeout: 5000 });
        eq(text, 'OK', 'заливка прошивки на плату по /update возвращает OK');
        ok(uploads === 1 && lastBody && lastBody.includes(payload) && lastBody.includes('gates_relay-x4_v2-1.bin'), 'тело запроса содержит файл прошивки');
        let failMsg = '';
        const failSrv = http.createServer((req, res) => { req.resume(); res.writeHead(200); res.end('FAIL'); });
        await new Promise((r) => failSrv.listen(0, '127.0.0.1', r));
        try {
          await uploadFirmwareTo('127.0.0.1', failSrv.address().port, fwFile, { timeout: 5000 }).catch((e) => { failMsg = e.message; });
          ok(/не приняла прошивку/.test(failMsg), 'ответ FAIL от платы считается ошибкой');
        } finally {
          failSrv.close();
        }
        await assert.rejects(() => uploadFirmwareTo('127.0.0.1', port, path.join(tmpDir, 'no-file.bin'), { timeout: 2000 }), 'отсутствие файла прошивки даёт ошибку');
        passed++;
      } finally {
        srv.close();
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    }

    console.log(`OK: ${passed} проверок пройдено`);
  } finally {
    await mock.close();
  }
}

main().catch((e) => {
  console.error('FAIL:', e && e.stack ? e.stack : e);
  process.exit(1);
});
