'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const call = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);

let appVersion = '1.0.0';
try {
  appVersion = ipcRenderer.sendSync('app:version') || appVersion;
} catch {
  /* Если IPC недоступен — используем встроенную версию. */
}
contextBridge.exposeInMainWorld('appVersion', appVersion);

contextBridge.exposeInMainWorld('espApi', {
  find: call('esp:find'),
  connect: call('esp:connect'),
  saved: call('esp:saved'),
  status: call('esp:status'),
  config: call('esp:config'),
  command: call('esp:command'),
  setTimer: call('esp:setTimer'),

  saveDevice: call('esp:saveDevice'),
  deleteDevice: call('esp:deleteDevice'),
  moveDevice: call('esp:moveDevice'),
  saveRoom: call('esp:saveRoom'),
  deleteRoom: call('esp:deleteRoom'),
  moveRoom: call('esp:moveRoom'),
  saveSensor: call('esp:saveSensor'),
  saveEspNow: call('esp:saveEspNow'),
  saveRelays: call('esp:saveRelays'),
  saveMqtt: call('esp:saveMqtt'),
  saveNet: call('esp:saveNet'),
  saveWifi: call('esp:saveWifi'),
  pickAndUploadFirmware: call('esp:pickAndUploadFirmware'),
  sdBackup: call('esp:sdBackup'),
  sdRestore: call('esp:sdRestore'),
  sdList: call('esp:sdList'),
  sdDownload: call('esp:sdDownload'),
  sdDelete: call('esp:sdDelete'),
  sdDeleteAll: call('esp:sdDeleteAll'),
  sdFlash: call('esp:sdFlash'),
  exportConfig: call('esp:exportConfig'),
  importConfig: call('esp:importConfig'),
  setBrightness: call('esp:setBrightness'),
  setNightBrightness: call('esp:setNightBrightness'),
  toggleNight: call('esp:toggleNight'),
  saveScene: call('esp:saveScene'),
  setSceneEnabled: call('esp:setSceneEnabled'),
  runScene: call('esp:runScene'),
  saveRules: call('esp:saveRules'),
  notify: call('notify:show'),
  getPrefs: call('app:prefs'),
  setPrefs: call('app:setPrefs'),
  checkUpdate: call('app:checkUpdate'),
  downloadUpdate: call('app:downloadUpdate'),
  updateFirmware: call('app:updateFirmware'),
  openUrl: call('app:openUrl'),

  onFwProgress: (cb) => {
    const listener = (_evt, p) => {
      try {
        cb(p);
      } catch {
        /* ignore */
      }
    };
    ipcRenderer.on('app:fwProgress', listener);
    return () => ipcRenderer.removeListener('app:fwProgress', listener);
  },

  onUpdateProgress: (cb) => {
    const listener = (_evt, p) => {
      try {
        cb(p);
      } catch {
        /* ignore */
      }
    };
    ipcRenderer.on('app:updateProgress', listener);
    return () => ipcRenderer.removeListener('app:updateProgress', listener);
  },

  onProgress: (cb) => {
    const listener = (_evt, p) => {
      try {
        cb(p);
      } catch {
        /* ignore */
      }
    };
    ipcRenderer.on('esp:progress', listener);
    return () => ipcRenderer.removeListener('esp:progress', listener);
  },
});
