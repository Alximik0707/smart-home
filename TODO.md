# Заметки на будущее

Дата: 2026-12-26.

## Сделано 26 декабря (обновление прошивок плат из релиза, 1.0.15)

- Приложение 1.0.15: в «Настройках» кнопки «Обновить дисплей из релиза» и «Обновить ворота
  из релиза». Программа берёт прошивку из последнего релиза GitHub, скачивает во временную
  папку и заливает по Wi-Fi (`POST /update`). Для ворот задаётся «IP платы ворот» (хранится
  в настройках программы). Батарейный узел ворот по Wi-Fi не обновляется (нет Wi-Fi).
- Модули: update.js — `pickFirmwareAsset`, `downloadFirmware`; esp.js — `uploadFirmwareTo`;
  main.js — `app:updateFirmware`; preload.js — `updateFirmware`, `onFwProgress`.
- Тесты: npm test — 169, npm run test:ui — 45.
- Release v1.0.15: установщик и прошивки (дисплей, ворота).

## Сделано 26 декабря (обновление сразу после проверки, 1.0.14)

- Приложение 1.0.14: после «Проверить обновления» при наличии новой версии программа
  сама скачивает установщик и запускает его; кнопки «Скачать и установить» и «Открыть
  страницу релиза» убраны.
- Тесты: npm test — 157, npm run test:ui — 41 (добавлена проверка автообновления).
- Исправлена сборка дисплея в CI: исправленная esp32_smartdisplay лежит в
  sunny-display/lib/esp32_smartdisplay; CI зелёный (дисплей + ворота + тесты).
- Release v1.0.14: установщик и прошивки (дисплей, ворота).

## Сделано 26 декабря (автообновление, подмодуль, прошивки в релизе)

- `sunny-display` подключён подмодулем к корневому репозиторию; CI собирает и дисплей.
- Приложение 1.0.13: кнопка «Скачать и установить» в окне «О программе» — программа
  скачивает установщик из последнего релиза GitHub, запускает его и закрывается.
  В модуль update.js добавлены выбор установщика, скачивание с переадресацией и прогрессом.
- Тесты: npm test — 157, npm run test:ui — 39.
- В Release v1.0.13 прикреплены установщик программы и прошивки (дисплей, ворота).

## Сделано 26 декабря (GitHub и проверка обновлений)

- Репозитории на GitHub: https://github.com/Alximik0707/smart-home (корень) и
  https://github.com/Alximik0707/sunny-display (прошивка дисплея, отдельный репозиторий).
- CI на GitHub проходит: pc-app — тесты, firmware — сборка ворот, сборка дисплея пропускается,
  пока `sunny-display` не входит в корневой репозиторий.
- Приложение 1.0.12: в `package.json` поле `updateRepo` = `Alximik0707/smart-home`.
  Проверка обновлений ищет последний Release этого репозитория. Установщик —
  pc-app/releases/Умный дом Setup 1.0.12.exe.
- Опубликован Release v1.0.12 с установщиком.

## Сделано 26 декабря (приложение 1.0.11, git и CI)

- Приложение 1.0.11: автозапуск с Windows (запуск сразу в трее), уведомления Windows о тревогах с переключателем, исправлен дубль кода в трее, при закрытии окно уходит в трей.
- Проверка обновлений через GitHub Releases: модуль electron/update.js, кнопка в окне «О программе», поле updateRepo в package.json (пустое — проверка выключена).
- Тесты: npm test — 146, npm run test:ui — 38 (добавлены проверки окна «О программе» и настроек программы).
- Установщик: pc-app/releases/Умный дом Setup 1.0.11.exe; старые версии удалены из dist и releases.
- Корень C:\myproject стал git-репозиторием (ветка main). sunny-display ведётся отдельным репозиторием и в корневой не входит (см. .gitignore).
- В .github/workflows/ci.yml сборка дисплея условная (если папка sunny-display есть в репозитории).

## Сделано 26 декабря (порядок и версия 1.0.10)

- `sunny-display` закоммичен (fcca4a1): путь бинарников в firmware/display, .gitignore, README.
- `npm run test:ui` — 34 проверки пройдено.
- Приложение 1.0.10: окно «О программе» показывает папку sunny-display (firmware/display/v1.30), автора Alximik и город Нижнеудинск. Установщик — pc-app/releases/Умный дом Setup 1.0.10.exe.
- Убраны старые установщики (1.0.3–1.0.9) из pc-app/dist и releases, остался только 1.0.10.
- В package.json добавлен автор Alximik.

## Сделано 26 декабря (порядок)

- Убран мусор: корневые .ps1 (Windscribe), patch-скрипты и бэкапы в sunny-display, старые установщики в pc-app/releases.
- Обновлены README: корень, pc-app, sunny-display; добавлен gates-firmware/README.md. sunny_setup_guide.md перенесён в docs/.
- Добавлены LICENSE (MIT), gates-firmware/.gitignore, .github/workflows/ci.yml.
- Бинарники ворот теперь копируются при сборке в firmware/gates/ с версией в имени (copy_firmware.py).
- Проверка: pio run (дисплей и ворота) успешно, npm test — 135 OK.

## Сделано 25 декабря (вечер)

- Папки переименованы: display -> sunny-display, firmware-v37 -> gates-firmware. Собранные бинарники разложены в firmware/display/ и firmware/gates/.
- Создан PlatformIO-проект для прошивки ворот в gates-firmware/: platformio.ini с двумя env (gates-relay-x4 ESP32, gate2-battery ESP32-C3), исходники src/gates_main.cpp и src/gate2_battery.cpp, библиотека lib/U8g2_for_Adafruit_GFX.
- Исправлены баги прошивки ворот: handleGate/handleSend добавлен Location: /; сброс wifiStart при подключении; handleLearn проверяет a (0..5); handleSaveMqtt вызывает flush(); mqttCb игнорирует неизвестные команды; FW_VER = "gates-v2-1" и "gate2-bat-v1"; батарейный узел: чтение батареи через float, предупреждение при обоих концевиках.
- Обе прошивки ворот собираются успешно. Бинарники: firmware/gates/relay-x4/firmware_gates-v2-1.bin, firmware/gates/battery-c3/firmware_gate2-bat-v1.bin.
- Документация обновлена: README.md, ПАМЯТКА_пути.txt.

## Сделано 25 декабря (все 6 идей для SD-карты)

1. Список файлов SD в приложении и вебе (/sdlist), скачивание любого файла с карты (/sddl).
2. Автобэкап настроек (NVS) на SD при каждом изменении (/nvs_backup.json, задержка 3 с).
3. Обновление прошивки с карты (firmware.bin в корне SD) без компьютера — /sdfw, кнопка в вебе и приложении.
4. Экспорт и импорт настроек в понятный файл JSON (плитки, комнаты, сценарии, правила) — кнопки в настройках приложения.
5. Ротация log.txt: при размере больше 128 КБ старый лог сохраняется как log_old.txt.
6. Свободное место и статус карты в вебе (/sd, сводка) и приложении (/jstatus: sdFree, sdTotal).

- Прошивка: 1.30-fix1 (FW_VER в sunny-display/src/main.cpp), бинарник firmware/display/v1.30/firmware_v1.30.bin.
- Приложение: версия 1.0.3, установщик pc-app/releases/Умный дом Setup 1.0.3.exe.
- Тесты: npm test — 113/113, npm run test:ui — 27/27.

## Сделано 23 декабря

- Установщик ПК-приложения: pc-app/releases/Умный дом Setup 1.0.2.exe.
- Версия приложения сама растёт при npm run build (pc-app/scripts/bump-version.js).
- Версия передаётся в окно через IPC (app:version в main.js / preload.js).
- Прошивка: 1.29-fix1 (FW_FIX в sunny-display/src/main.cpp), бинарник в firmware/display/v1.29/firmware_v1.29.bin.
- Тесты: npm test — 93/93, npm run test:ui — 27/27.

## Текущее состояние SD

- Пины: CS=10, MOSI=11, SCK=12, MISO=13.
- Веб: /sd, лог /log.txt (ротация в log_old.txt), бэкап NVS /nvs_backup.json.
- Приложение: блок «SD-карта» в настройках (статус, свободное место, список файлов, скачивание, бэкап/восстановление, прошивка с SD).
- В /jstatus: поля fw, sd, sdFree, sdTotal.
