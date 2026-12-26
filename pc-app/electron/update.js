'use strict';

/*
 * Проверка новой версии программы через GitHub Releases.
 * Репозиторий задаётся полем updateRepo в package.json ("владелец/репозиторий")
 * или переменной окружения SMARTHOME_UPDATE_REPO.
 */

const https = require('node:https');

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
  };
}

module.exports = { parseVersion, compareVersions, isNewer, buildLatestUrl, parseRelease, checkForUpdate };
