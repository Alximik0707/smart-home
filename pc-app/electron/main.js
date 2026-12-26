'use strict';

const { app, BrowserWindow, ipcMain, Menu, shell, Tray, Notification, nativeImage, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { EspClient, discover, probeHost, uploadFirmwareTo } = require('./esp');
const { checkForUpdate, downloadUpdate, downloadFirmware } = require('./update');
const pkg = require('../package.json');

const esp = new EspClient({
  ip: process.env.SMARTHOME_ESP_IP || null,
  port: Number(process.env.SMARTHOME_ESP_PORT) || 80,
});
let win = null;
let findingTask = null;
let progress = null;
let tray = null;
let rebuildTrayMenu = null;
let isQuitting = false;

ipcMain.on('app:version', (e) => {
  e.returnValue = app.getVersion();
});

function iconPath() {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'build', 'icon.ico')
    : path.join(__dirname, '..', 'build', 'icon.ico');
}

function settingsPath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function loadSettings() {
  try {
    return JSON.parse(fs.readFileSync(settingsPath(), 'utf8'));
  } catch {
    return {};
  }
}

function saveSettings(patch) {
  const next = { ...loadSettings(), ...patch };
  try {
    fs.mkdirSync(path.dirname(settingsPath()), { recursive: true });
    fs.writeFileSync(settingsPath(), JSON.stringify(next, null, 2));
  } catch {
    /* не критично */
  }
  return next;
}

function appPrefs() {
  const s = loadSettings();
  return { autostart: !!s.autostart, notifications: s.notifications !== false, gatesIp: s.gatesIp || '' };
}

/* Адрес платы ворот: «192.168.1.50» или «192.168.1.50:8080». */
function parseGatesAddr(raw) {
  const s = String(raw || '').trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9.-]*(:\d{1,5})?$/.test(s)) {
    throw new Error('Введите IP-адрес платы ворот, например 192.168.1.50');
  }
  const i = s.indexOf(':');
  const host = i < 0 ? s : s.slice(0, i);
  const port = i < 0 ? 80 : Number(s.slice(i + 1));
  if (!(port >= 1 && port <= 65535)) throw new Error('Неверный порт платы ворот');
  return { host, port };
}

function showMainWindow() {
  if (!win || win.isDestroyed()) createWindow();
  if (win) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }
}

function createWindow() {
  win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1020,
    minHeight: 660,
    backgroundColor: '#0a0f1f',
    icon: iconPath(),
    title: 'УМНЫЙ ДОМ АЛХИМИК',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  win.loadFile(path.join(__dirname, '..', 'ui', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.on('close', (e) => {
    if (!isQuitting && tray) {
      e.preventDefault();
      win.hide();
    }
  });
  win.on('closed', () => {
    win = null;
  });
}

function handle(channel, fn) {
  ipcMain.handle(channel, async (_evt, ...args) => {
    try {
      return { ok: true, data: await fn(...args) };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  });
}

function pushStatus() {
  if (win && !win.isDestroyed()) win.webContents.send('esp:progress', progress);
}

/* ---------- поиск и подключение ---------- */

handle('esp:find', async (opts = {}) => {
  if (findingTask) return findingTask;
  const saved = opts.ip || process.env.SMARTHOME_ESP_IP || loadSettings().lastIp || null;
  findingTask = (async () => {
    const found = await discover({
      savedIp: saved,
      port: esp.port,
      onProgress: (p) => {
        progress = { phase: 'scan', ...p };
        pushStatus();
      },
    });
    if (!found) {
      esp.ip = null;
      return { found: false, savedIp: saved };
    }
    esp.ip = found.ip;
    saveSettings({ lastIp: found.ip });
    return { found: true, ip: found.ip, status: found.status };
  })();
  try {
    return await findingTask;
  } finally {
    findingTask = null;
    progress = null;
    pushStatus();
  }
});

handle('esp:connect', async (ip) => {
  const addr = String(ip || '').trim();
  if (!/^(\d{1,3}\.){3}\d{1,3}$/.test(addr) && !/^[a-z0-9][a-z0-9.-]*$/i.test(addr)) {
    throw new Error('Введите IP-адрес платы, например 192.168.1.50');
  }
  const j = await probeHost(addr, { port: esp.port, timeout: 3000 });
  if (!j) throw new Error('По этому адресу плата SunnyDisplay не отвечает');
  esp.ip = addr;
  saveSettings({ lastIp: addr });
  return { ip: addr, status: j };
});

handle('esp:saved', async () => ({ ip: esp.ip, savedIp: loadSettings().lastIp || null }));

handle('notify:show', async (payload) => {
  if (!Notification.isSupported()) return false;
  if (!appPrefs().notifications) return false;
  const title = (payload && payload.title) || 'Умный дом';
  const body = (payload && payload.body) || '';
  const n = new Notification({ title, body, icon: iconPath() });
  n.on('click', () => showMainWindow());
  n.show();
  return true;
});

handle('app:prefs', async () => appPrefs());

handle('app:setPrefs', async (patch = {}) => {
  const p = patch && typeof patch === 'object' ? patch : {};
  if ('autostart' in p) {
    saveSettings({ autostart: !!p.autostart });
    applyAutostart(!!p.autostart);
  }
  if ('notifications' in p) saveSettings({ notifications: !!p.notifications });
  if ('gatesIp' in p) saveSettings({ gatesIp: String(p.gatesIp || '').trim().slice(0, 64) });
  if (rebuildTrayMenu) rebuildTrayMenu();
  return appPrefs();
});

function updateRepo() {
  const envRepo = process.env.SMARTHOME_UPDATE_REPO;
  return envRepo !== undefined ? envRepo : pkg.updateRepo || '';
}

handle('app:checkUpdate', async () => {
  return checkForUpdate({ current: app.getVersion(), repo: updateRepo() });
});

handle('app:downloadUpdate', async () => {
  const info = await checkForUpdate({ current: app.getVersion(), repo: updateRepo() });
  if (!info.configured) throw new Error('Проверка обновлений не настроена: укажите репозиторий GitHub в поле updateRepo файла package.json.');
  if (!info.available) throw new Error(`Установлена последняя версия (${info.latest})`);
  if (!info.installer) throw new Error('В последнем релизе нет файла установщика (.exe)');
  const dir = path.join(app.getPath('temp'), 'smart-home-update');
  let lastSent = 0;
  const send = (p) => {
    if (win && !win.isDestroyed()) win.webContents.send('app:updateProgress', p);
  };
  send({ phase: 'download', received: 0, total: info.installer.size || 0, percent: 0 });
  let file;
  try {
    file = await downloadUpdate({
      installer: info.installer,
      dir,
      onProgress: (p) => {
        const now = Date.now();
        if (p.percent !== lastSent || now - lastSent > 500) {
          lastSent = p.percent;
          send({ phase: 'download', ...p });
        }
      },
    });
  } catch (err) {
    send({ phase: 'error', message: err && err.message ? err.message : String(err) });
    throw err;
  }
  send({ phase: 'install', percent: 100 });
  const openErr = await shell.openPath(file.path);
  if (openErr) {
    send({ phase: 'error', message: openErr });
    throw new Error('Не удалось запустить установщик: ' + openErr);
  }
  setTimeout(() => {
    isQuitting = true;
    app.quit();
  }, 1500);
  return { started: true, name: file.name, version: info.latest };
});

/* Обновление прошивки платы (дисплей или ворота) из последнего релиза GitHub. */
handle('app:updateFirmware', async ({ target, gatesIp } = {}) => {
  const kind = target === 'gates' ? 'gates' : target === 'display' ? 'display' : '';
  if (!kind) throw new Error('Неизвестная плата для обновления');
  let host;
  let port;
  if (kind === 'display') {
    if (!esp.ip) throw new Error('Сначала подключитесь к плате дисплея');
    host = esp.ip;
    port = esp.port;
  } else {
    const addr = parseGatesAddr(gatesIp !== undefined ? gatesIp : loadSettings().gatesIp);
    host = addr.host;
    port = addr.port;
  }
  const info = await checkForUpdate({ current: app.getVersion(), repo: updateRepo() });
  if (!info.configured) throw new Error('Проверка обновлений не настроена: укажите репозиторий GitHub в поле updateRepo файла package.json.');
  const fw = info.firmwares && info.firmwares[kind];
  if (!fw) throw new Error(kind === 'gates' ? 'В последнем релизе нет прошивки ворот' : 'В последнем релизе нет прошивки дисплея');
  const send = (p) => {
    if (win && !win.isDestroyed()) win.webContents.send('app:fwProgress', p);
  };
  const dir = path.join(app.getPath('temp'), 'smart-home-fw');
  let lastSent = 0;
  send({ phase: 'download', percent: 0, target: kind });
  const file = await downloadFirmware({
    firmware: fw,
    dir,
    onProgress: (p) => {
      const now = Date.now();
      if (p.percent !== lastSent || now - lastSent > 500) {
        lastSent = p.percent;
        send({ phase: 'download', percent: p.percent, target: kind });
      }
    },
  });
  try {
    send({ phase: 'flash', percent: 100, target: kind });
    if (kind === 'gates') await uploadFirmwareTo(host, port, file.path);
    else await esp.uploadFirmware(file.path);
    send({ phase: 'done', percent: 100, target: kind });
    return { target: kind, version: info.version, name: file.name };
  } finally {
    fs.rm(file.path, { force: true }, () => {});
  }
});

handle('app:openUrl', async (url) => {
  const u = String(url || '');
  if (!/^https?:\/\//i.test(u)) throw new Error('Ссылка должна начинаться с http:// или https://');
  await shell.openExternal(u);
  return true;
});

function applyAutostart(enabled) {
  if (!app.isPackaged) return;
  try {
    app.setLoginItemSettings({ openAtLogin: !!enabled, path: process.execPath, args: ['--hidden'] });
  } catch {
    /* ignore */
  }
}

function createTray() {
  if (tray) return;
  const img = nativeImage.createFromPath(iconPath());
  tray = new Tray(img.isEmpty() ? nativeImage.createEmpty() : img);
  tray.setToolTip('Умный дом');
  const buildMenu = () =>
    Menu.buildFromTemplate([
      { label: 'Показать окно', click: () => showMainWindow() },
      { label: 'Скрыть', click: () => { if (win && !win.isDestroyed()) win.hide(); } },
      { type: 'separator' },
      {
        label: 'Запускать с Windows',
        type: 'checkbox',
        checked: !!loadSettings().autostart,
        click: (m) => {
          saveSettings({ autostart: m.checked });
          applyAutostart(m.checked);
          rebuildTrayMenu();
        },
      },
      {
        label: 'Уведомления о тревогах',
        type: 'checkbox',
        checked: appPrefs().notifications,
        click: (m) => {
          saveSettings({ notifications: m.checked });
          rebuildTrayMenu();
        },
      },
      { type: 'separator' },
      { label: 'Выход', click: () => { isQuitting = true; app.quit(); } },
    ]);
  rebuildTrayMenu = () => {
    if (tray) tray.setContextMenu(buildMenu());
  };
  rebuildTrayMenu();
  tray.on('double-click', () => showMainWindow());
}

/* ---------- данные ---------- */

handle('esp:status', async () => esp.jstatus());
handle('esp:config', async () => esp.readConfig());
handle('esp:command', async (slot, on) => {
  await esp.command(slot, !!on);
  return { slot, on: !!on };
});
handle('esp:setTimer', async (t) => esp.timer(t || {}));

/* ---------- изменения ---------- */

handle('esp:saveDevice', async (dev) => {
  await esp.saveDevice(dev);
  return true;
});
handle('esp:deleteDevice', async (slot) => {
  await esp.deleteDevice(slot);
  return true;
});
handle('esp:moveDevice', async (payload) => {
  await esp.moveDevice(payload || {});
  return true;
});
handle('esp:saveRoom', async (payload) => esp.saveRoom(payload || {}));
handle('esp:deleteRoom', async (slot) => {
  await esp.deleteRoom(slot);
  return true;
});
handle('esp:moveRoom', async (payload) => {
  await esp.moveRoom(payload || {});
  return true;
});
handle('esp:saveSensor', async (sensor) => {
  await esp.saveSensor(sensor || {});
  return true;
});
handle('esp:saveEspNow', async (payload) => {
  await esp.saveEspNow(payload || {});
  return true;
});
handle('esp:saveRelays', async (payload) => {
  await esp.saveRelays(payload || {});
  return true;
});
handle('esp:saveMqtt', async (payload) => {
  await esp.saveMqtt(payload || {});
  return true;
});
handle('esp:saveNet', async (payload) => {
  await esp.saveNet(payload || {});
  return true;
});
handle('esp:saveWifi', async (payload) => {
  await esp.saveWifi(payload || {});
  return true;
});
handle('esp:sdBackup', async () => esp.request('/sdbak', { method: 'GET', timeout: 15000 }));
handle('esp:sdRestore', async () => esp.request('/sdrest', { method: 'GET', timeout: 15000 }));
handle('esp:sdList', async () => esp.sdList());
handle('esp:sdFlash', async () => esp.sdFlash());
handle('esp:sdDelete', async (name) => {
  await esp.sdDelete(name);
  return true;
});
handle('esp:sdDeleteAll', async () => esp.sdDeleteAll());

handle('esp:sdDownload', async (name) => {
  const fileName = String(name || '').trim();
  if (!fileName) throw new Error('Не указано имя файла на SD');
  const safe = fileName.replace(/[\\/:*?"<>|]/g, '_') || 'sd-file.txt';
  const res = await dialog.showSaveDialog(win, {
    title: 'Сохранить файл с SD-карты',
    defaultPath: path.join(app.getPath('documents'), safe),
  });
  if (res.canceled || !res.filePath) return { canceled: true };
  const text = await esp.sdDownloadText(fileName);
  fs.writeFileSync(res.filePath, text, 'utf8');
  return { ok: true, path: res.filePath };
});

handle('esp:exportConfig', async () => {
  const stamp = new Date().toISOString().slice(0, 10);
  const res = await dialog.showSaveDialog(win, {
    title: 'Сохранить настройки в файл',
    defaultPath: path.join(app.getPath('documents'), `умный-дом-настройки-${stamp}.json`),
    filters: [{ name: 'Настройки умного дома', extensions: ['json'] }],
  });
  if (res.canceled || !res.filePath) return { canceled: true };
  const data = await esp.exportData();
  fs.writeFileSync(res.filePath, JSON.stringify(data, null, 2), 'utf8');
  return { ok: true, path: res.filePath };
});

handle('esp:importConfig', async () => {
  const res = await dialog.showOpenDialog(win, {
    title: 'Выберите файл настроек',
    filters: [{ name: 'Настройки умного дома', extensions: ['json'] }],
    properties: ['openFile'],
  });
  if (res.canceled || !res.filePaths.length) return { canceled: true };
  let data;
  try {
    data = JSON.parse(fs.readFileSync(res.filePaths[0], 'utf8'));
  } catch {
    throw new Error('Не удалось прочитать файл: это не файл настроек JSON');
  }
  const summary = await esp.importData(data);
  return { ok: true, summary };
});

handle('esp:pickAndUploadFirmware', async () => {
  const res = await dialog.showOpenDialog(win, {
    title: 'Выберите файл прошивки',
    filters: [{ name: 'Прошивка', extensions: ['bin'] }],
    properties: ['openFile'],
  });
  if (res.canceled || !res.filePaths.length) return { canceled: true };
  await esp.uploadFirmware(res.filePaths[0]);
  return { ok: true };
});
handle('esp:setBrightness', async (value) => {
  await esp.setBrightness(value);
  return true;
});
handle('esp:setNightBrightness', async (value) => {
  await esp.setNightBrightness(value);
  return true;
});
handle('esp:toggleNight', async () => esp.toggleNight());
handle('esp:saveScene', async (scene) => {
  await esp.saveScene(scene || {});
  return true;
});
handle('esp:setSceneEnabled', async (slot, v) => {
  await esp.setSceneEnabled(slot, !!v);
  return true;
});
handle('esp:runScene', async (slot) => {
  await esp.runScene(slot);
  return true;
});
handle('esp:saveRules', async (rules) => {
  await esp.saveRules(rules || []);
  return true;
});

/* ---------- запуск ---------- */

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => showMainWindow());

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    const isTestRun = process.argv.some((a) => /ui-flow/i.test(a));
    if (isTestRun) {
      createWindow();
      win.once('ready-to-show', () => win.show());
      app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
          createWindow();
          win.once('ready-to-show', () => win.show());
        }
      });
      return;
    }
    if (process.argv.includes('--hidden')) {
      createWindow();
      createTray();
      applyAutostart(!!loadSettings().autostart);
      app.on('activate', () => showMainWindow());
      return;
    }
    const icPath = iconPath();
    const splash = new BrowserWindow({
      width: 360,
      height: 360,
      frame: false,
      transparent: true,
      resizable: false,
      movable: true,
      alwaysOnTop: true,
      show: false,
      icon: icPath,
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
    splash.loadFile(path.join(__dirname, '..', 'ui', 'splash.html'));
    splash.once('ready-to-show', () => splash.show());
    const started = Date.now();
    createWindow();
    createTray();
    applyAutostart(!!loadSettings().autostart);
    const showMain = () => {
      const delay = Math.max(0, 2000 - (Date.now() - started));
      setTimeout(() => {
        if (!splash.isDestroyed()) splash.close();
        if (win && !win.isDestroyed()) win.show();
      }, delay);
    };
    if (win.webContents.isLoading()) {
      win.webContents.once('did-finish-load', showMain);
    } else {
      showMain();
    }
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
        win.once('ready-to-show', () => win.show());
      }
    });
  });

  app.on('window-all-closed', () => {
    if (isQuitting || !tray) {
      if (process.platform !== 'darwin') app.quit();
    }
  });
}
