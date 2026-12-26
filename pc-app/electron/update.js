'use strict';

/*
 * Проверка новой версии программы через GitHub Releases.
 * Репозиторий задаётся полем updateRepo в package.json ("владелец/репозиторий")
 * или переменной окружения SMARTHOME_UPDATE_REPO.
 */

const https = require('node:https');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');

function parseVersion(v) {
  const s = String(v || '').trim().replace(/^v/i, '');
  const core = s.split('-')[0].split('+')[0];
  const parts = core.split('.').map((x) => Number(x));
  if (!parts.length || parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  while (parts.length < 3) parts.push(0);
  return parts.slice(0, 3);
}

function compareVersions(a, b) {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1;
  }
  return 0;
}

const isNewer = (latest, current) => compareVersions(latest, current) > 0;

function buildLatestUrl(repo) {
  const clean = String(repo || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(clean)) {
    throw new Error('Неверный репозиторий обновлений: нужен вид владелец/репозиторий');
  }
  return `https://api.github.com/repos/${clean}/releases/latest`;
}

function httpsGetJson(url, { timeout = 6000 } = {}) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'SmartHome-Desktop',
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          let json = null;
          try {
            json = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          } catch {
            /* не JSON */
          }
          resolve({ status: res.statusCode, json });
        });
        res.on('error', reject);
      },
    );
    req.setTimeout(timeout, () => req.destroy(new Error('таймаут запроса обновлений')));
    req.on('error', reject);
  });
}

function parseRelease(json) {
  if (!json || typeof json !== 'object') return null;
  const version = String(json.tag_name || json.name || '').trim();
  if (!parseVersion(version)) return null;
  return {
    version: version.replace(/^v/i, ''),
    url: /^https?:\/\//i.test(String(json.html_url || '')) ? String(json.html_url) : '',
    notes: String(json.body || '').trim().slice(0, 800),
    publishedAt: json.published_at || '',
  };
}

/* Имя файла без путей и запрещённых в Windows символов. */
function safeFileName(name, fallback = 'setup.exe') {
  const base = String(name || '').split(/[\\/]/).pop();
  const clean = base.replace(/[<>:"|?*\x00-\x1f]/g, '_').replace(/^[. ]+|[. ]+$/g, '');
  return clean || fallback;
}

/* Из файлов релиза выбираем установщик (.exe). */
function pickInstallerAsset(assets) {
  const list = Array.isArray(assets) ? assets : [];
  const exes = list.filter(
    (a) =>
      a &&
      typeof a.name === 'string' &&
      typeof a.browser_download_url === 'string' &&
      /^https?:\/\//i.test(a.browser_download_url) &&
      /\.exe$/i.test(a.name),
  );
  const pick = exes.find((a) => /setup/i.test(a.name)) || exes[0];
  if (!pick) return null;
  return {
    name: safeFileName(pick.name),
    url: pick.browser_download_url,
    size: Number(pick.size) || 0,
  };
}

/* Из файлов релиза выбираем прошивку платы: display...bin или gates...bin (кроме батарейного узла). */
function pickFirmwareAsset(assets, kind) {
  const list = Array.isArray(assets) ? assets : [];
  const bins = list.filter(
    (a) =>
      a &&
      typeof a.name === 'string' &&
      typeof a.browser_download_url === 'string' &&
      /^https?:\/\//i.test(a.browser_download_url) &&
      /\.bin$/i.test(a.name),
  );
  const pick =
    kind === 'gates'
      ? bins.find((a) => /^gates/i.test(a.name) && !/batter/i.test(a.name))
      : bins.find((a) => /^display/i.test(a.name));
  if (!pick) return null;
  return {
    name: safeFileName(pick.name, kind === 'gates' ? 'gates.bin' : 'display.bin'),
    url: pick.browser_download_url,
    size: Number(pick.size) || 0,
  };
}

/* Скачивает файл по ссылке (с переадресацией GitHub) и сообщает о прогрессе. */
function downloadFile(url, dest, { onProgress, maxRedirects = 5, timeout = 30000 } = {}) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      reject(new Error('Неверная ссылка на обновление'));
      return;
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      reject(new Error('Ссылка на обновление должна начинаться с http:// или https://'));
      return;
    }
    const lib = parsed.protocol === 'http:' ? http : https;
    const req = lib.get(
      parsed,
      { headers: { 'User-Agent': 'SmartHome-Desktop', Accept: 'application/octet-stream' } },
      (res) => {
        const code = res.statusCode || 0;
        if ([301, 302, 303, 307, 308].includes(code) && res.headers.location) {
          res.resume();
          if (maxRedirects <= 0) {
            reject(new Error('Слишком много переадресаций при скачивании'));
            return;
          }
          let next;
          try {
            next = new URL(res.headers.location, parsed).href;
          } catch {
            reject(new Error('Неверная ссылка переадресации'));
            return;
          }
          downloadFile(next, dest, { onProgress, maxRedirects: maxRedirects - 1, timeout }).then(resolve, reject);
          return;
        }
        if (code !== 200) {
          res.resume();
          reject(new Error(`Не удалось скачать обновление: GitHub ответил кодом ${code}`));
          return;
        }
        const total = Number(res.headers['content-length']) || 0;
        let received = 0;
        let lastPercent = -1;
        let lastTime = 0;
        const out = fs.createWriteStream(dest);
        const fail = (err) => {
          out.destroy();
          fs.rm(dest, { force: true }, () => reject(err));
        };
        res.on('data', (chunk) => {
          received += chunk.length;
          const now = Date.now();
          const percent = total ? Math.floor((received / total) * 100) : -1;
          if (onProgress && (percent !== lastPercent || now - lastTime > 500)) {
            lastPercent = percent;
            lastTime = now;
            try {
              onProgress({ received, total, percent: Math.max(0, percent) });
            } catch {
              /* ошибка показа прогресса не мешает скачиванию */
            }
          }
        });
        res.on('aborted', () => fail(new Error('Скачивание прервано')));
        res.on('error', (err) => fail(new Error('Ошибка сети при скачивании: ' + (err.message || err))));
        out.on('error', (err) => fail(new Error('Не удалось сохранить файл: ' + (err.message || err))));
        out.on('finish', () => {
          if (total && received !== total) {
            fs.rm(dest, { force: true }, () => reject(new Error('Файл скачался не полностью')));
            return;
          }
          resolve({ bytes: received });
        });
        res.pipe(out);
      },
    );
    req.setTimeout(timeout, () => req.destroy(new Error('таймаут скачивания обновления')));
    req.on('error', (err) => reject(new Error('Ошибка сети при скачивании: ' + (err.message || err))));
  });
}

/* Скачивает прошивку платы в папку dir. */
async function downloadFirmware({ firmware, dir, onProgress, download = downloadFile } = {}) {
  if (!firmware || !firmware.url) throw new Error('В релизе нет файла прошивки');
  const name = safeFileName(firmware.name, 'firmware.bin');
  if (!/\.bin$/i.test(name)) throw new Error('Файл прошивки должен иметь расширение .bin');
  if (!dir) throw new Error('Не указана папка для скачивания');
  await fs.promises.mkdir(dir, { recursive: true });
  const dest = path.join(dir, name);
  const res = await download(firmware.url, dest, { onProgress });
  return { path: dest, name, bytes: res && res.bytes ? res.bytes : undefined };
}

/* Скачивает установщик обновления в папку dir. */
async function downloadUpdate({ installer, dir, onProgress, download = downloadFile } = {}) {
  if (!installer || !installer.url) throw new Error('В релизе нет установщика обновления');
  const name = safeFileName(installer.name);
  if (!/\.exe$/i.test(name)) throw new Error('Файл обновления должен быть установщиком .exe');
  if (!dir) throw new Error('Не указана папка для скачивания');
  await fs.promises.mkdir(dir, { recursive: true });
  const dest = path.join(dir, name);
  const res = await download(installer.url, dest, { onProgress });
  return { path: dest, name, bytes: res && res.bytes ? res.bytes : undefined };
}

async function checkForUpdate({ current, repo, request = httpsGetJson }) {
  const currentVersion = String(current || '').replace(/^v/i, '');
  if (!repo) return { configured: false, current: currentVersion };
  const url = buildLatestUrl(repo);
  const res = await request(url);
  if (res.status === 404) throw new Error('Релизы программы ещё не опубликованы');
  if (res.status === 403) throw new Error('GitHub ограничил запросы, попробуйте позже');
  if (res.status !== 200) throw new Error(`GitHub ответил кодом ${res.status}`);
  const rel = parseRelease(res.json);
  if (!rel) throw new Error('В последнем релизе не указана версия');
  return {
    configured: true,
    current: currentVersion,
    latest: rel.version,
    available: isNewer(rel.version, currentVersion),
    url: rel.url,
    notes: rel.notes,
    publishedAt: rel.publishedAt,
    installer: pickInstallerAsset(res.json && res.json.assets),
    firmwares: {
      display: pickFirmwareAsset(res.json && res.json.assets, 'display'),
      gates: pickFirmwareAsset(res.json && res.json.assets, 'gates'),
    },
  };
}

module.exports = {
  parseVersion,
  compareVersions,
  isNewer,
  buildLatestUrl,
  parseRelease,
  pickInstallerAsset,
  pickFirmwareAsset,
  safeFileName,
  downloadFile,
  downloadUpdate,
  downloadFirmware,
  checkForUpdate,
};
