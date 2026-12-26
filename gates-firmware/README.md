# Прошивка ворот (PlatformIO)

Два устройства в одном проекте:

- `gates-relay-x4` — основная плата ESP32 Relay X4 V1.1 (ESP32): 4 реле (2 ворот),
  OLED 128×64, DS18B20, 433 МГц, привязка брелоков, веб, MQTT, ESP-NOW, OTA.
- `gate2-battery` — батарейный узел ESP32-C3 SuperMini: герконы, напряжение батареи,
  передача по ESP-NOW.

## Сборка

```
pio run -e gates-relay-x4
pio run -e gate2-battery
```

Готовые прошивки копируются в `../firmware/gates/relay-x4/` и
`../firmware/gates/battery-c3/` скриптом `copy_firmware.py`.

## Файлы

- `platformio.ini` — окружения и библиотеки.
- `src/gates_main.cpp` — прошивка основной платы.
- `src/gate2_battery.cpp` — прошивка батарейного узла.
- `lib/U8g2_for_Adafruit_GFX` — вывод кириллицы на OLED.
- `*.txt` — те же исходники в кодировке CP1251 для Arduino IDE.
- `copy_firmware.py` — копирование бинарника после сборки.

Версии: основная плата — `gates-v2-1`, батарейный узел — `gate2-bat-v1`
(`FW_VER` в исходниках).
