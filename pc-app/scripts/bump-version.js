'use strict';

// Увеличивает patch-версию приложения перед сборкой установщика,
// чтобы каждая сборка имела свой номер и не было путаницы.
const fs = require('node:fs');
const path = require('node:path');

const pkgPath = path.join(__dirname, '..', 'package.json');
const raw = fs.readFileSync(pkgPath, 'utf8');
const m = raw.match(/"version"\s*:\s*"(\d+)\.(\d+)\.(\d+)"/);
if (!m) {
  console.error('Не найдено поле version в package.json');
  process.exit(1);
}
const next = `${m[1]}.${m[2]}.${Number(m[3]) + 1}`;
const out = raw.replace(m[0], `"version": "${next}"`);
fs.writeFileSync(pkgPath, out, 'utf8');
console.log('Версия приложения: ' + next);
