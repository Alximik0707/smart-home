# Проекты (C:\myproject)

Умный дом: панель SunnyDisplay (ESP32), ворота (ESP32 Relay X4 + ESP32-C3), программа для Windows.

## Папки

- `sunny-display` — прошивка дисплея SunnyDisplay (PlatformIO).
- `gates-firmware` — прошивки ворот (PlatformIO): основная плата ESP32 Relay X4 и батарейный узел ESP32-C3.
- `firmware` — собранные бинарники:
  - `firmware/display/v1.xx/` — прошивки дисплея по версиям;
  - `firmware/gates/relay-x4/` — прошивка основной платы ворот;
  - `firmware/gates/battery-c3/` — прошивка батарейного узла.
- `pc-app` — программа «Умный дом» (Electron, Windows).
- `flasher` — флешер и прошивки узлов (датчики/реле).
- `docs` — общие инструкции.
- `archive` — устаревшие файлы (source_v26.cpp).
- `smart_home_alhymik_icon_ios.png` — иконка приложения.

## Сборка

Дисплей (нужен PlatformIO):

```
cd sunny-display
pio run -e esp32-8048S070N
```

Готовая прошивка копируется в `firmware/display/v<версия>/`.

Ворота:

```
cd gates-firmware
pio run -e gates-relay-x4      # основная плата
pio run -e gate2-battery       # батарейный узел
```

Готовые прошивки копируются в `firmware/gates/`.

Приложение:

```
cd pc-app
npm install
npm test
npm run test:ui
npm run build
```

Установщик появится в `pc-app/dist/`; копия для раздачи — в `pc-app/releases/`.

## Git и CI

Корень `C:\myproject` — git-репозиторий (ветка `main`), выложен на GitHub:
https://github.com/Alximik0707/smart-home. Папка `sunny-display` — отдельный
репозиторий (https://github.com/Alximik0707/sunny-display), подключённый подмодулем.
После клонирования корня его нужно получить командой `git submodule update --init`.
Тяжёлые файлы (`node_modules`, `pc-app/dist`, `pc-app/releases`, `.pio`, установщики
флешера) в git не попадают — см. `.gitignore`.

`.github/workflows/ci.yml` запускает модульные тесты приложения и сборку ворот;
если `sunny-display` получен подмодулем, собирается и прошивка дисплея.

Релизы GitHub (`Alximik0707/smart-home`, тег вида `v1.0.15`) используются для обновления
программы и прошивок: приложение само ставит новую версию, а из настроек умеет залить
по Wi-Fi свежую прошивку на дисплей или на основную плату ворот. В установочный файл
релиза входят: установщик программы и готовые прошивки (верхняя плата дисплея и ворота).

## Документация

- `docs/sunny_setup_guide.md` — подключение и запуск всего хозяйства.
- `pc-app/README.md` — программа «Умный дом».
- `sunny-display/README.md` — прошивка дисплея.
- `gates-firmware/README.md` — прошивки ворот.
- `TODO.md` — что сделано и что дальше.
