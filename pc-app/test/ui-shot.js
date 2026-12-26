'use strict';

/*
 * Служебный запуск настоящего приложения Electron против имитации платы
 * (test/mock-esp.js) со снимками экрана. Запуск:
 *   node test/mock-esp.js 18081
 *   SHOT_DIR=test/shots SMARTHOME_ESP_IP=127.0.0.1 SMARTHOME_ESP_PORT=18081 npx electron test/ui-shot.js
 */

process.env.SMARTHOME_ESP_IP = process.env.SMARTHOME_ESP_IP || '127.0.0.1';
process.env.SMARTHOME_ESP_PORT = process.env.SMARTHOME_ESP_PORT || '18081';

const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

require('../electron/main.js');

const outDir = process.env.SHOT_DIR || path.join(__dirname, 'shots');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

app.whenReady().then(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  for (let i = 0; i < 50 && !BrowserWindow.getAllWindows().length; i++) await sleep(100);
  const win = BrowserWindow.getAllWindows()[0];
  if (!win) {
    console.error('Окно не создано');
    app.exit(1);
    return;
  }
  const js = (code) => win.webContents.executeJavaScript(code);
  const shot = async (name) => {
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(outDir, name + '.png'), img.toPNG());
    console.log('shot', name);
  };

  // ждём загрузки данных с имитации платы
  for (let i = 0; i < 60; i++) {
    const ready = await js("!!document.querySelector('.tile[data-tile]')").catch(() => false);
    if (ready) break;
    await sleep(250);
  }
  await sleep(700);
  await js("document.querySelector('#btnEditMode').click()").catch(() => {});
  await sleep(250);
  await js("(() => { const m = document.querySelector('.modal'); if (m) { m.querySelector('#editPass').value = '3048'; m.querySelector('#editPassOk').click(); } return true; })()").catch(() => {});
  await sleep(200);
  await shot('01-panel');

  await js("document.querySelector('.tile[data-tile] .tile-menu').click()").catch(() => {});
  await sleep(400);
  await shot('02-device-modal');
  await js("document.querySelector('#modalRoot').innerHTML=''");

  await js("document.querySelector('[data-nav=devices]').click()");
  await sleep(300);
  await shot('03-devices');

  await js("document.querySelector('[data-nav=sensors]').click()");
  await sleep(300);
  await shot('04-sensors');

  await js("document.querySelector('[data-nav=scenes]').click()");
  await sleep(300);
  await shot('05-scenes');

  await js("document.querySelector('[data-nav=rules]').click()");
  await sleep(300);
  await shot('06-rules');

  await js("document.querySelector('[data-nav=panel]').click()");
  await sleep(300);
  await js("document.querySelector('#btnSettings').click()");
  await sleep(400);
  await shot('07-settings');
  await js("document.querySelector('#modalRoot').innerHTML=''");

  await js("document.querySelector('#btnRoomAdd, #btnAddRoom') && document.querySelector('#btnAddRoom').click()");
  await sleep(400);
  await shot('08-room-modal');
  await js("document.querySelector('#modalRoot').innerHTML=''");

  await js("document.documentElement.dataset.theme='light'");
  await sleep(400);
  await shot('09-panel-light');

  win.setSize(1040, 720);
  await sleep(700);
  await shot('10-panel-narrow-light');

  await js("document.documentElement.dataset.theme='dark'");
  await sleep(300);
  await shot('11-panel-narrow-dark');

  app.quit();
});
