/**********************************************************************
 * Управление воротами (плата ESP32 Relay X4 V1.2) — v2 + OTA
 *
 * Реле платы: R1=GPIO32, R2=GPIO33, R3=GPIO25, R4=GPIO26
 * Светодиод платы — GPIO23: прошивкой НЕ используется (это MOSI CC1101,
 * пересадить диод на плате нельзя — поэтому статус смотрим на OLED)
 * Ворота 1 (подъёмные): OPEN=R1(32), CLOSE=R2(33)
 * Ворота 2 (откатные):  OPEN=R3(25), CLOSE=R4(26)
 * Герконы В1: ОТКРЫТО=13, ЗАКРЫТО=14 (замыкание на GND)
 * Статус откатных — батарейный узел gate2:
 *   MQTT gate2/# (g2/opened, g2/closed) ИЛИ ESP-NOW напрямую
 *
 * === Связка с дисплеем SunnyDisplay (ESP-NOW) ===
 * Дисплей шлёт команды GATC (открыть/закрыть/стоп), плата отвечает
 * статусом GTST — раз в 30 с и при каждом изменении положения.
 * DS18B20 публикуется в общем формате узлов SENS: на дисплей заводится
 * как радиодатчик (узел = ESP-NOW ID, метрика 1 = температура).
 * node id платы (ESP-NOW ID) задаётся в вебе, по умолчанию 90.
 * Канал ESP-NOW = канал Wi-Fi/AP = 6 (как у дисплея и узлов).
 *
 * CC1101 (SmartRC): SCK=18 MISO=19 MOSI=23 CSN=5 GDO0=34(RX) GDO2=17(TX)
 * DS18B20: DATA=4 (+4.7к на 3V3), OLED 128x64: SDA=21 SCL=22
 * Кнопка BOOT (GPIO0): смена страницы OLED
 *
 * Библиотеки: Adafruit_SSD1306, Adafruit_GFX, PubSubClient, RCSwitch,
 * OneWire, DallasTemperature, U8g2, U8g2_for_Adafruit_GFX
 **********************************************************************/

#define USE_CC1101       0        // 0 = CC1101 не подключен, 1 = подключен

#include <WiFi.h>
#include <WebServer.h>
#include <Preferences.h>
#include <PubSubClient.h>
#include <Update.h>
#include <RCSwitch.h>
#if USE_CC1101
#include <ELECHOUSE_CC1101_SRC_DRV.h>
#endif
#include <OneWire.h>
#include <DallasTemperature.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <U8g2_for_Adafruit_GFX.h>
#include <esp_now.h>             // === ESP-NOW ===

// ---------------- настройки ----------------
#define NG 2
#define RELAY_ACTIVE     HIGH
#define BOOT_PIN         0
#define MOVE_PAUSE_MS    1500
#define ALARM_CLEAR_MS   120000UL
#define LEARN_MS         20000UL
#define RF_PLEN          350
#define GATE_SHOW_MS     4000
#define FW_VER           "gates-v2-1"
#define WIFI_TX_POWER    WIFI_POWER_8_5dBm

// === ESP-NOW ===
#define ESPNOW_CH        6        // канал ESP-NOW: должен совпадать с каналом роутера (у дисплея и узлов — 6)
#define G2_FRESH_MS      600000UL // положение В2 живёт 10 минут, потом «неизвестно»
#define GTST_PERIOD_MS   30000UL  // как часто рассылать статус дисплею

const uint8_t PIN_OPEN[NG]  = {32, 25};
const uint8_t PIN_CLOSE[NG] = {33, 26};

void gtstSend();   // прототип: рассылка статуса дисплею (реализация ниже по файлу)

// ---------------- герконы В1 ----------------
#define REED_OPEN_GPIO   13   // геркон «открыто», замкнут на GND
#define REED_CLOSED_GPIO 14   // геркон «закрыто», замкнут на GND
#define REED_DEBOUNCE_MS 60

const int ONE_WIRE_BUS = 4;
#define CC1101_GDO0 34
#define CC1101_GDO2 17

#define AP_SSID "GatesRelay"
#define AP_PASS "12345678"

Adafruit_SSD1306 oled(128, 64, &Wire, -1);
U8G2_FOR_ADAFRUIT_GFX u8;

const uint8_t *FONT_S  = u8g2_font_6x13_t_cyrillic;  // основной
const uint8_t *FONT_L  = u8g2_font_10x20_t_cyrillic; // крупный

OneWire oneWire(ONE_WIRE_BUS);
DallasTemperature ds(&oneWire);
RCSwitch rf;
Preferences prefs;
WebServer server(80);
WiFiClient espClient;
PubSubClient mqtt(espClient);

// ------- конфиг из памяти -------
char cfgHost[64]   = "192.168.1.10";
int  cfgPort       = 1883;
char cfgUser[32]   = "";
char cfgPass[32]   = "";
char cfgPrefix[24] = "relay4";
char cfgSsid[33]   = "ВАШ_WIFI";
char cfgWifi[64]   = "ВАШ_ПАРОЛЬ";
uint16_t gateMaxSec[NG] = {15, 20};
uint8_t  cfgNodeId = 90;         // node id платы ворот в сети ESP-NOW (меняется в вебе)

// ------- состояние -------
bool     gateMoving[NG] = {false, false};
uint8_t  gateDir[NG]    = {0, 0};
uint32_t moveStart[NG]  = {0, 0};
uint32_t lastStop[NG]   = {0, 0};
uint8_t  alarmState = 0;
uint32_t alarmStart = 0;
char     alarmMsg[48] = "";

// герконы и положение ворот
bool reedOpen = false, reedClosed = false;   // стабильное положение В1
bool g2Opened = false, g2Closed = false;     // положение В2 от батарейного узла
uint32_t reedT = 0;

// === ESP-NOW ===
// Пакет батарейного узла gate2. ВАЖНО: формат должен совпадать
// с тем, что отправляет sunny_node — сверьте с отправителем!
typedef struct {
  uint8_t  magic[4];  // 'S','N','U','N'
  uint8_t  opened;    // 1 = ворота полностью открыты
  uint8_t  closed;    // 1 = полностью закрыты
  uint16_t bat_mv;    // напряжение батареи, мВ
  uint32_t seq;       // счётчик пакетов, растёт с каждым отправом
} gate2_pkt_t;

typedef struct {
  uint8_t  magic[4];  // 'S','N','A','C' — подтверждение доставки
  uint32_t seq;       // seq подтверждаемого пакета
} gate2_ack_t;

// Команда от дисплея: открыть/закрыть/стоп
typedef struct {
  uint8_t  magic[4];  // 'G','A','T','C'
  uint8_t  node;      // адресат — node id этой платы
  uint8_t  gate;      // 0 = В1, 1 = В2
  uint8_t  act;       // 0 = открыть, 1 = закрыть, 2 = стоп
  uint8_t  rsv;
} gatc_pkt_t;         // 8 байт

// Статус для дисплея
typedef struct {
  uint8_t  magic[4];  // 'G','T','S','T'
  uint8_t  node;
  uint8_t  pos1;      // В1: 0 ЗАКРЫТО, 1 ЧАСТИЧНО, 2 ОТКРЫТО, 3 НЕТ ДАННЫХ
  uint8_t  mov1;      // 1 = движется
  uint8_t  dir1;      // 0 = открывается, 1 = закрывается
  uint8_t  pos2;      // В2
  uint8_t  mov2;
  uint8_t  dir2;
  uint8_t  bat;       // батарея узла В2: десятые доли вольта (41 = 4.1В), 255 = нет данных
  uint8_t  rsv;
} gtst_pkt_t;         // 12 байт

// Датчик DS18B20 — общий формат узлов (дисплей принимает как SENS)
typedef struct {
  uint8_t  magic[4];  // 'S','E','N','S'
  uint8_t  node;
  uint8_t  metric;    // 1 = температура C
  int16_t  val10;     // температура *10
  uint8_t  batt;      // 255 = нет данных
  uint8_t  rsv;
} sens_pkt_t;         // 10 байт

gate2_pkt_t  g2rx;
volatile bool g2rxNew = false;
volatile int  g2rssi = 0;
uint8_t  g2mac[6] = {0};
bool     g2macKnown = false;
uint32_t lastG2Ms = 0;    // время последнего обновления В2 (ESP-NOW или MQTT)
uint32_t g2pktCnt = 0;

gatc_pkt_t  gatcRx;
volatile bool gatcNew = false;
uint8_t  bcastMac[6] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};
uint32_t lastGtst = 0;
uint32_t lastSens = 0;
bool     espNowOk = false;

bool g2Fresh() {
  return lastG2Ms && (millis() - lastG2Ms < G2_FRESH_MS);
}

// статус для MQTT: 0=IDLE, 1=OPENING, 2=CLOSING
uint8_t gateState[NG] = {0, 0};

const char* ST_MQTT[3] = {"IDLE", "OPENING", "CLOSING"};

void publishState(int g) {
  char t[40];
  sprintf(t, "%s/g%d/state", cfgPrefix, g + 1);
  mqtt.publish(t, ST_MQTT[gateState[g]], true);   // retain — состояние живёт в брокере
}

// ---------------- публикация положения В1 ----------------
void publishG1Pos() {
  const char* pos = reedOpen ? "OPEN" : (reedClosed ? "CLOSED" : "PARTIAL");
  char t[40];
  sprintf(t, "%s/g1/pos", cfgPrefix);    mqtt.publish(t, pos, true);
  sprintf(t, "%s/g1/opened", cfgPrefix); mqtt.publish(t, reedOpen  ? "1" : "0", true);
  sprintf(t, "%s/g1/closed", cfgPrefix); mqtt.publish(t, reedClosed ? "1" : "0", true);
}

void reedInit() {
  pinMode(REED_OPEN_GPIO, INPUT_PULLUP);
  pinMode(REED_CLOSED_GPIO, INPUT_PULLUP);
}

void reedTick() {
  if (millis() - reedT < REED_DEBOUNCE_MS) return;
  reedT = millis();
  bool o = digitalRead(REED_OPEN_GPIO) == LOW;
  bool c = digitalRead(REED_CLOSED_GPIO) == LOW;
  if (o != reedOpen || c != reedClosed) {
    reedOpen = o; reedClosed = c;
    if (mqtt.connected()) publishG1Pos();
    gtstSend();                    // дисплей сразу видит изменение положения
  }
}

float    tempC = -99;
bool     tempReq = false;
uint32_t tempMark = 0;

int8_t   oledPage = 0;
uint32_t oledNext = 0, techSince = 0;
uint32_t gateShowUntil = 0;

bool     learnMode = false;
uint8_t  learnAct = 0;
uint32_t learnUntil = 0;

uint32_t lastCode = 0;
uint8_t  lastBits = 0;
float    gate2Bat = 0;

// ------- привязки 433 -------
#define MAX_BIND 10
uint32_t bindCode[MAX_BIND];
uint8_t  bindAct[MAX_BIND];
uint8_t  bindCnt = 0;

const char* ACT_NAME[6] = {
  "В1 открыть", "В1 закрыть", "В1 стоп",
  "В2 открыть", "В2 закрыть", "В2 стоп"
};

// ================= реле и движение =================
void relaysOff(int g) {
  digitalWrite(PIN_OPEN[g],  !RELAY_ACTIVE);
  digitalWrite(PIN_CLOSE[g], !RELAY_ACTIVE);
}

void relaySet(int g, uint8_t dir) {
  digitalWrite(PIN_OPEN[g],  dir == 0 ? RELAY_ACTIVE : !RELAY_ACTIVE);
  digitalWrite(PIN_CLOSE[g], dir == 1 ? RELAY_ACTIVE : !RELAY_ACTIVE);
}

void startMove(int g, uint8_t dir) {
  uint32_t now = millis();
  if (gateMoving[g]) return;
  if (now - lastStop[g] < MOVE_PAUSE_MS) return;
  relaySet(g, dir);
  gateMoving[g] = true;
  gateDir[g] = dir;
  moveStart[g] = now;
  gateShowUntil = now + GATE_SHOW_MS;
  oledNext = 0;
  gateState[g] = (dir == 0) ? 1 : 2;
  publishState(g);
  char t[40];
  sprintf(t, "%s/g%d/moving", cfgPrefix, g + 1);
  mqtt.publish(t, "1", true);
  gtstSend();                      // дисплей сразу видит начало движения
}

void stopMove(int g, const char* why) {
  relaysOff(g);
  gateMoving[g] = false;
  lastStop[g] = millis();
  gateShowUntil = millis() + GATE_SHOW_MS;
  oledNext = 0;
  gateState[g] = 0;
  publishState(g);
  char t[40];
  sprintf(t, "%s/g%d/moving", cfgPrefix, g + 1);
  mqtt.publish(t, "0", true);
  gtstSend();                      // дисплей сразу видит остановку
  if (why) {
    alarmState = 1;
    alarmStart = millis();
    strncpy(alarmMsg, why, sizeof(alarmMsg) - 1);
    char at[24];
    sprintf(at, "%s/alarm", cfgPrefix);
    mqtt.publish(at, why, true);
    Serial.printf("ALARM: %s\n", why);
  }
}

void movePoll() {
  uint32_t now = millis();
  for (int g = 0; g < NG; g++) {
    if (!gateMoving[g]) continue;
    if (g == 0) {  // В1 — свои герконы
      if ((gateDir[g] == 0 && reedOpen) || (gateDir[g] == 1 && reedClosed)) {
        stopMove(g, NULL);  // доехали — чистая остановка без тревоги
        continue;
      }
    } else {       // В2 — состояние от батарейного узла
      // доверяем положению В2 только если оно свежее (ESP-NOW или MQTT)
      if (g2Fresh() &&
          ((gateDir[g] == 0 && g2Opened) || (gateDir[g] == 1 && g2Closed))) {
        stopMove(g, NULL);
        continue;
      }
    }
    if (now - moveStart[g] > (uint32_t)gateMaxSec[g] * 1000UL) {
      char why[48];
      sprintf(why, "В%d: концевик не сработал", g + 1);
      stopMove(g, why);
    }
  }
}

void doAction(uint8_t a) {
  switch (a) {
    case 0: startMove(0, 0); break;
    case 1: startMove(0, 1); break;
    case 2: stopMove(0, NULL); break;
    case 3: startMove(1, 0); break;
    case 4: startMove(1, 1); break;
    case 5: stopMove(1, NULL); break;
  }
}

// ================= 433 через CC1101 =================
#if USE_CC1101
void rfToRx() {
  ELECHOUSE_cc1101.SetRx();
  rf.enableReceive(CC1101_GDO0);
}

void rfSend(uint32_t code) {
  rf.disableReceive();
  ELECHOUSE_cc1101.setPA(10);
  ELECHOUSE_cc1101.SetTx();
  rf.enableTransmit(CC1101_GDO2);
  rf.setPulseLength(RF_PLEN);
  rf.send(code, 24);
  rf.disableTransmit();
  rfToRx();
}
#else
void rfToRx() {}
void rfSend(uint32_t code) {}
#endif

void bindingsLoad() {
  bindCnt = prefs.getUChar("bcnt", 0);
  if (bindCnt > MAX_BIND) bindCnt = MAX_BIND;
  char key[8];
  for (uint8_t i = 0; i < bindCnt; i++) {
    sprintf(key, "b%d", i);
    String s = prefs.getString(key, "0:0");
    bindCode[i] = strtoul(s.substring(0, s.indexOf(':')).c_str(), NULL, 16);
    bindAct[i]  = (uint8_t)s.substring(s.indexOf(':') + 1).toInt();
  }
}

void bindingsSave() {
  prefs.putUChar("bcnt", bindCnt);
  char key[8], val[16];
  for (uint8_t i = 0; i < bindCnt; i++) {
    sprintf(key, "b%d", i);
    sprintf(val, "%lX:%u", (unsigned long)bindCode[i], bindAct[i]);
    prefs.putString(key, val);
  }
}

void rfHandle() {
#if USE_CC1101
  if (!rf.available()) return;
  uint32_t code = rf.getReceivedValue();
  uint8_t bits = rf.getReceivedBitlength();
  rf.resetAvailable();
  if (!code) return;
  lastCode = code;
  lastBits = bits;
  char buf[24], ct[32];
  sprintf(buf, "%lX (%ub)", (unsigned long)code, bits);
  sprintf(ct, "%s/433/code", cfgPrefix);
  mqtt.publish(ct, buf);

  if (learnMode) {
    if (bindCnt < MAX_BIND) {
      bindCode[bindCnt] = code;
      bindAct[bindCnt] = learnAct;
      bindCnt++;
      bindingsSave();
    }
    learnMode = false;
    return;
  }
  for (uint8_t i = 0; i < bindCnt; i++)
    if (bindCode[i] == code) doAction(bindAct[i]);
#endif
}

// ================= ESP-NOW (В2 + дисплей) =================
#if ESP_ARDUINO_VERSION_MAJOR >= 3   // новое ядро ESP32: другая сигнатура callback
void espnowRecv(const esp_now_recv_info_t *info, const uint8_t *data, int len) {
  const uint8_t *mac = info->src_addr;
  g2rssi = info->rx_ctrl->rssi;
#else                                // старое ядро (1.x / 2.x)
void espnowRecv(const uint8_t *mac, const uint8_t *data, int len) {
  g2rssi = 0;
#endif
  if (len == sizeof(gatc_pkt_t)) {   // команда от дисплея (GATC)
    gatc_pkt_t tmp;
    memcpy((void*)&tmp, data, sizeof(tmp));
    if (memcmp(tmp.magic, "GATC", 4) != 0) return;
    if (tmp.node != cfgNodeId) return;
    memcpy((void*)&gatcRx, &tmp, sizeof(tmp));
    gatcNew = true;                  // обработаем в loop(), не в callback
    return;
  }
  if (len != sizeof(g2rx)) return;   // не наш пакет — молча пропускаем
  memcpy((void*)&g2rx, data, sizeof(g2rx));
  if (memcmp(g2rx.magic, "SNUN", 4) != 0) return;
  if (!g2macKnown) { memcpy(g2mac, mac, 6); g2macKnown = true; }
  g2rxNew = true;                    // обработаем в loop(), не в callback
}

void espnowSetup() {
  if (esp_now_init() != ESP_OK) {
    Serial.println("espnow init FAIL");
    return;
  }
  esp_now_peer_info_t bp = {};       // широковещательный пир: GTST/SENS уходят всем,
  memcpy(bp.peer_addr, bcastMac, 6); // команды GATC от дисплея приходят на него же
  bp.channel = 0;                    // текущий канал Wi-Fi (сеть на канале 6)
  bp.ifidx = WIFI_IF_STA;
  bp.encrypt = false;
  esp_now_add_peer(&bp);
  esp_now_register_recv_cb(espnowRecv);
  espNowOk = true;
  // Внимание: ESP-NOW работает на текущем канале Wi-Fi. При работе через AP (канал 6)
  // убедитесь, что Wi-Fi тоже на канале 6, иначе ESP-NOW не дойдёт.
  Serial.println("espnow ok (узел В2 + дисплей)");
}

void espnowTick() {
  if (!g2rxNew) return;
  g2rxNew = false;
  g2Opened = g2rx.opened != 0;
  g2Closed = g2rx.closed != 0;
  if (g2rx.bat_mv > 100) gate2Bat = g2rx.bat_mv / 1000.0f;
  lastG2Ms = millis();
  g2pktCnt++;
  Serial.printf("ESP-NOW от В2: open=%d closed=%d bat=%.2fВ seq=%lu RSSI=%d\n",
                g2rx.opened, g2rx.closed, gate2Bat,
                (unsigned long)g2rx.seq, g2rssi);

  // подтверждение узлу: он знает, что пакет дошёл, и не ретранслирует зря
  if (g2macKnown) {
    if (!esp_now_is_peer_exist(g2mac)) {
      esp_now_peer_info_t p = {};
      memcpy(p.peer_addr, g2mac, 6);
      p.channel = 0;             // текущий канал (совпадает с каналом роутера)
      p.ifidx = WIFI_IF_STA;
      p.encrypt = false;
      esp_now_add_peer(&p);
    }
    gate2_ack_t ack;
    memcpy(ack.magic, "SNAC", 4);
    ack.seq = g2rx.seq;
    esp_now_send(g2mac, (uint8_t*)&ack, sizeof(ack));
  }
  gtstSend();                    // дисплей сразу видит новое положение В2
}

// === команды от дисплея и рассылка статуса ===
void gatcTick() {
  if (!gatcNew) return;
  gatcNew = false;
  if (gatcRx.gate >= NG) return;
  if      (gatcRx.act == 0) startMove(gatcRx.gate, 0);
  else if (gatcRx.act == 1) startMove(gatcRx.gate, 1);
  else if (gatcRx.act == 2) stopMove(gatcRx.gate, NULL);
  Serial.printf("GATC: ворота %d акт %d\n", gatcRx.gate + 1, gatcRx.act);
  gtstSend();
}

void gtstSend() {
  if (!espNowOk) return;
  gtst_pkt_t p;
  memcpy(p.magic, "GTST", 4);
  p.node = cfgNodeId;
  p.pos1 = reedClosed ? 0 : (reedOpen ? 2 : 1);
  p.mov1 = gateMoving[0] ? 1 : 0;
  p.dir1 = gateDir[0];
  p.pos2 = g2Fresh() ? (g2Closed ? 0 : (g2Opened ? 2 : 1)) : 3;
  p.mov2 = gateMoving[1] ? 1 : 0;
  p.dir2 = gateDir[1];
  p.bat  = (g2Fresh() && gate2Bat > 0.5f) ? (uint8_t)constrain((int)(gate2Bat * 10.0f), 0, 254) : 255;
  p.rsv  = 0;
  esp_now_send(bcastMac, (const uint8_t *)&p, sizeof(p));
  lastGtst = millis();
}

void gtstPoll() {
  if (millis() - lastGtst >= GTST_PERIOD_MS) gtstSend();
}

void sensSend() {
  if (!espNowOk || tempC <= -60) return;
  sens_pkt_t s;
  memcpy(s.magic, "SENS", 4);
  s.node = cfgNodeId; s.metric = 1;
  s.val10 = (int16_t)(tempC * 10.0f);
  s.batt = 255; s.rsv = 0;
  esp_now_send(bcastMac, (const uint8_t *)&s, sizeof(s));
}

// ================= MQTT =================
void mqttCb(char* topic, byte* payload, unsigned int len) {
  String t = String(topic);
  String p = "";
  for (unsigned int i = 0; i < len; i++) p += (char)payload[i];
  p.trim();
  Serial.printf("MQTT IN: [%s] = '%s'\n", topic, p.c_str());
  String pre = String(cfgPrefix) + "/";

  if (t.startsWith(pre + "cmd/")) {
    String c = t.substring(pre.length() + 4);
    if (!c.startsWith("g1") && !c.startsWith("g2")) return;
    int g = (c.startsWith("g1")) ? 0 : 1;
    Serial.printf("CMD: gate %d '%s'\n", g + 1, c.c_str());
    if      (c.endsWith("open"))  startMove(g, 0);
    else if (c.endsWith("close")) startMove(g, 1);
    else if (c.endsWith("stop"))  stopMove(g, NULL);
  }
  // выключатель «ворота» для Алисы: 1 = открыть, 0 = закрыть
  if (t == pre + "cmd/g1/sw") {
    if      (p == "1") startMove(0, 0);
    else if (p == "0") startMove(0, 1);
  }
  if (t == pre + "cmd/g2/sw") {
    if      (p == "1") startMove(1, 0);
    else if (p == "0") startMove(1, 1);
  }
  // положение В2 от батарейного узла (MQTT — резервный канал к ESP-NOW)
  if (t == pre + "g2/opened") { g2Opened = (p == "1"); lastG2Ms = millis(); gtstSend(); }
  if (t == pre + "g2/closed") { g2Closed = (p == "1"); lastG2Ms = millis(); gtstSend(); }
  if (t.startsWith(pre + "gate2/bat")) gate2Bat = p.toFloat();
}

void mqttConnect() {
  static uint32_t lastTry = 0;
  if (mqtt.connected() || millis() - lastTry < 5000) return;
  lastTry = millis();
  String cid = String("gates-") + String((uint32_t)ESP.getEfuseMac(), HEX);
  char st[24];
  sprintf(st, "%s/status", cfgPrefix);
  // LWT передаётся прямо в connect: при обрыве брокер сам опубликует offline
  bool ok = mqtt.connect(
      cid.c_str(),
      cfgUser[0] ? cfgUser : NULL,
      cfgPass[0] ? cfgPass : NULL,
      st,        // will topic: Vorota/status
      0,         // will QoS
      true,      // will retain
      "offline", // сообщение при обрыве связи
      true       // clean session
  );
  if (ok) {
    Serial.println("MQTT connected");
    // подтверждаем, что мы online (offline брокер пришлёт сам при обрыве)
    mqtt.publish(st, "online", true);
    String cmd = String(cfgPrefix) + "/cmd/#";
    mqtt.subscribe(cmd.c_str());
    String g2 = String(cfgPrefix) + "/gate2/#";
    mqtt.subscribe(g2.c_str());
    mqtt.subscribe((String(cfgPrefix) + "/g2/#").c_str());
    Serial.println("MQTT subscribed: cmd/# + gate2/# + g2/#");
    // панель сразу увидит положение после перезагрузки платы
    reedOpen  = digitalRead(REED_OPEN_GPIO)  == LOW;
    reedClosed = digitalRead(REED_CLOSED_GPIO) == LOW;
    publishG1Pos();
  } else {
    Serial.printf("MQTT failed, rc=%d\n", mqtt.state());
    // rc=-2 нет связи, rc=-3 нет ответа, rc=4 неверный логин/пароль, rc=5 не авторизован
  }
}

// ================= OLED =================
const char* ruName(int g) {
  if (gateMoving[g]) return (gateDir[g] == 0) ? "ОТКРЫВАЕТСЯ" : "ЗАКРЫВАЕТСЯ";
  if (g == 1 && !g2Fresh()) return "НЕТ ДАННЫХ";   // В2: данные протухли
  bool o = (g == 0) ? reedOpen : (g2Fresh() && g2Opened);
  bool c = (g == 0) ? reedClosed : (g2Fresh() && g2Closed);
  return o ? "ОТКРЫТО" : (c ? "ЗАКРЫТО" : "ЧАСТИЧНО");
}

void u8print(int x, int y, const char* s) {
  u8.setCursor(x, y);
  u8.print(s);
}

// плашка-индикатор произвольной ширины:
// ok = залитая (белый фон, чёрный текст), нет = пустая рамка
void drawInd(int x, int w, bool ok, const char* label) {
  if (ok) {
    oled.fillRect(x, 54, w, 10, WHITE);
    oled.drawRect(x, 54, w, 10, WHITE);
    u8.setForegroundColor(0);
  } else {
    oled.drawRect(x, 54, w, 10, WHITE);
    u8.setForegroundColor(1);
  }
  u8print(x + 3, 62, label);
  u8.setForegroundColor(1);
}

void drawTempView() {
  oled.setTextSize(3);
  oled.setCursor(0, 12);
  if (tempC > -60) {
    oled.printf("%.1f", tempC);
    int16_t x1, y1; uint16_t w, h;
    oled.getTextBounds("0", 0, 0, &x1, &y1, &w, &h);
    oled.drawCircle(oled.getCursorX() + h / 4, 12 + h / 4, h / 4, WHITE);
    oled.setCursor(oled.getCursorX() + h / 2 + 2, 12);
    oled.print("C");
  } else {
    oled.print("--.-");
  }
  oled.setTextSize(1);

  // плашки: Wi-Fi, MQTT, батарея В2 (показываем только когда данные свежие)
  char bat[12];
  bool batOk = g2Fresh() && gate2Bat > 0.5f;
  if (batOk) sprintf(bat, "%.1fВ", gate2Bat);
  else strcpy(bat, "Б ---");
  drawInd(0,  22, WiFi.status() == WL_CONNECTED, "W");
  drawInd(24, 22, mqtt.connected(),              "M");
  drawInd(48, 46, batOk, bat);

  u8.setFont(FONT_S);
  u8print(0, 46, WiFi.localIP().toString().c_str());
}

void drawGatesView() {
  u8.setFont(FONT_S);
  u8print(0, 14, "В1: "); u8.print(ruName(0));
  u8print(0, 34, "В2: "); u8.print(ruName(1));
  u8print(0, 52, WiFi.localIP().toString().c_str());
}

// техстраница: средний шрифт, 4 строки
void drawTechView() {
  u8.setFont(FONT_S);
  char buf[48];
  sprintf(buf, "Wi-Fi: %d dBm", WiFi.RSSI());
  u8print(0, 13, buf);
  uint32_t up = millis() / 1000;
  sprintf(buf, "Работа: %uд %uч", (unsigned)(up / 86400), (unsigned)((up % 86400) / 3600));
  u8print(0, 27, buf);
  if (gate2Bat > 0.5) sprintf(buf, "Бат %.1fВ t1:%u t2:%u", gate2Bat, gateMaxSec[0], gateMaxSec[1]);
  else sprintf(buf, "Бат ---  t1:%u t2:%u", gateMaxSec[0], gateMaxSec[1]);
  u8print(0, 41, buf);
  // 4-я строка: состояние ESP-NOW (возраст последнего пакета) + последний код 433
  char espS[10];
  if (!g2pktCnt) strcpy(espS, "---");
  else {
    uint32_t age = (millis() - lastG2Ms) / 1000;
    if (age < 600) sprintf(espS, "%lus", (unsigned long)age);
    else           sprintf(espS, "%luм", (unsigned long)(age / 60));
  }
  if (lastCode) sprintf(buf, "ESP:%s 433:%lX", espS, (unsigned long)lastCode);
  else          sprintf(buf, "ESP:%s 433:---", espS);
  u8print(0, 55, buf);
}

void oledDraw() {
  oled.clearDisplay();

  if (learnMode) {
    char buf[24];
    u8.setForegroundColor(1);
    u8.setFont(FONT_L);
    sprintf(buf, "Обучение %dс", (int)((learnUntil - millis()) / 1000) + 1);
    u8print(0, 22, buf);
    u8.setFont(FONT_S);
    u8print(0, 42, "Нажмите кнопку пульта");
    oled.display();
    return;
  }

  if (oledPage == 0) {
    if (gateMoving[0] || gateMoving[1] || millis() < gateShowUntil) drawGatesView();
    else drawTempView();
  } else {
    drawTechView();
  }

  if (alarmState) {
    oled.fillRect(0, 0, 128, 20, WHITE);
    u8.setForegroundColor(0);
    u8.setFont(FONT_L);
    u8print(6, 16, "ТРЕВОГА!");
    u8.setForegroundColor(1);
    u8.setFont(FONT_S);
    u8print(0, 32, alarmMsg);
  }
  oled.display();
}

void oledPoll() {
  uint32_t now = millis();
  bool urgent = alarmState || learnMode;
  if (!urgent && now < oledNext) return;
  if (urgent || now >= oledNext) {
    oledDraw();
    oledNext = now + (urgent ? 250 : 500);
  }
  if (oledPage == 1 && !urgent && now - techSince > 30000) oledPage = 0;
}

void bootPoll() {
  static bool wasHigh = true;
  static uint32_t lastMs = 0;
  bool hi = digitalRead(BOOT_PIN);
  if (wasHigh && !hi && millis() - lastMs > 150) {
    lastMs = millis();
    oledPage = 1 - oledPage;
    techSince = millis();
    oledDraw();
    oledNext = millis() + 1000;
    wasHigh = false;
    return;
  }
  if (!wasHigh && hi) wasHigh = true;
}

// ================= температура =================
void tempPoll() {
  uint32_t now = millis();
  if (!tempReq && now - tempMark > 5000) {
    ds.requestTemperatures();
    tempReq = true;
    tempMark = now;
  } else if (tempReq && now - tempMark > 800) {
    tempReq = false;
    float t = ds.getTempCByIndex(0);
    if (t > -60 && t < 80) tempC = t;
    if (now - lastSens > 60000) {    // раз в минуту: MQTT + ESP-NOW (SENS)
      lastSens = now;
      if (mqtt.connected() && tempC > -60) {
        char tt[24], buf[10];
        sprintf(tt, "%s/temp", cfgPrefix);
        sprintf(buf, "%.1f", tempC);
        mqtt.publish(tt, buf);
      }
      sensSend();
    }
  }
}

// ================= веб =================
String page() {
  String p = "<html><head><meta charset='utf-8'>"
             "<meta name='viewport' content='width=device-width,initial-scale=1'>"
             "<style>body{font-family:sans-serif;background:#111;color:#eee;padding:10px;font-size:18px}"
             ".card{border:1px solid #444;border-radius:8px;padding:12px;margin:10px 0}"
             "button{font-size:17px;padding:10px 18px;margin:3px;border-radius:6px;border:0;"
             "background:#2a5caf;color:#fff;cursor:pointer}"
             "button:active{background:#1d3f7a}"
             "button:disabled{background:#555}"
             "input{font-size:16px;padding:6px;margin:3px}"
             "h2{margin:4px 0}"
             "#toast{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);"
             "background:#2e7d32;color:#fff;padding:8px 16px;border-radius:6px;"
             "opacity:0;transition:opacity .3s;font-size:16px}</style></head><body>";
  p += "<h2>Управление воротами</h2>";
  for (int g = 0; g < NG; g++) {
    p += "<div class='card'><b>Ворота " + String(g + 1) + " — <span id='st" + String(g) + "'>" + ruName(g) + "</span></b><br>";
    p += "<button onclick=\"cmd('/gate?g=" + String(g) + "&a=o',this)\">Открыть</button>"
         "<button onclick=\"cmd('/gate?g=" + String(g) + "&a=c',this)\">Закрыть</button>"
         "<button onclick=\"cmd('/gate?g=" + String(g) + "&a=s',this)\">Стоп</button></div>";
  }
  p += "<div class='card'><b>Таймаут движения (сек)</b>"
       "<form action='/savetime' method='get'>"
       "В1: <input name='t1' value='" + String(gateMaxSec[0]) + "' size='4'> "
       "В2: <input name='t2' value='" + String(gateMaxSec[1]) + "' size='4'> "
       "<button type='submit'>Сохранить</button></form></div>";

  p += "<div class='card'><b>433 МГц — привязки</b><br>";
  for (uint8_t i = 0; i < bindCnt; i++) {
    p += "Код " + String((unsigned long)bindCode[i], HEX) + " > " + ACT_NAME[bindAct[i]] +
         " <a href='/del?i=" + String(i) + "'><button>удалить</button></a>"
         " <a href='/send433?i=" + String(i) + "'><button>передать</button></a><br>";
  }
  if (!bindCnt) p += "Привязок нет.<br>";
  p += "<form action='/learn' method='get'>Обучить действие: <select name='a'>";
  for (uint8_t a = 0; a < 6; a++) p += "<option value='" + String(a) + "'>" + ACT_NAME[a] + "</option>";
  p += "</select> <button type='submit'>Обучить (20с)</button></form>";
  p += "<small>Все пойманные коды: топик " + String(cfgPrefix) + "/433/code</small></div>";

  p += "<div class='card'><b>MQTT / сеть</b>"
       "<form action='/savemqtt' method='get'>"
       "IP брокера: <input name='h' value='" + String(cfgHost) + "'><br>"
       "Порт: <input name='p' value='" + String(cfgPort) + "' size='6'> "
       "Префикс: <input name='pr' value='" + String(cfgPrefix) + "'><br>"
       "Логин: <input name='u' value='" + String(cfgUser) + "'> "
       "Пароль: <input type='password' name='w' placeholder='пусто = не менять'><br>"
       "WiFi: <input name='s' value='" + String(cfgSsid) + "'> "
       "Пароль WiFi: <input type='password' name='k' placeholder='пусто = не менять'><br>"
       "ESP-NOW ID: <input name='ni' value='" + String(cfgNodeId) + "' size='4'>"
       " (должен совпадать со слотом реле/датчика на дисплее)<br>"
       "<button type='submit'>Сохранить и перезагрузить</button></form></div>";

  p += "<div class='card'><b>Система</b><br>"
       "<a href='/upd'><button type='button'>Обновление прошивки</button></a>"
       "<small> Залить .bin по Wi-Fi, плата перезагрузится сама</small></div>";

  p += "<div id='toast'></div>";
  p += "<script>"
       "var tt;"
       "function toast(m){var t=document.getElementById('toast');"
       "t.textContent=m;t.style.opacity=1;"
       "clearTimeout(tt);tt=setTimeout(function(){t.style.opacity=0;},1500);}"
       "function cmd(u,btn){"
       " if(btn){var old=btn.textContent;btn.textContent='...';btn.disabled=true;"
       " setTimeout(function(){btn.textContent=old;btn.disabled=false;},600);}"
       " fetch(u).then(function(){toast('Отправлено');upd();});}"
       "function upd(){fetch('/state').then(r=>r.text()).then(t=>{"
       "var s=t.split(',');"
       "document.getElementById('st0').textContent=s[0];"
       "document.getElementById('st1').textContent=s[1];});}"
       "setInterval(upd,2000);upd();"
       "</script></body></html>";
  return p;
}

void handleRoot()     { server.send(200, "text/html", page()); }

void handleState() {
  String s = ruName(0);
  s += ",";
  s += ruName(1);
  server.send(200, "text/plain", s);
}

void handleGate() {
  int g = server.arg("g").toInt();
  String a = server.arg("a");
  if (g >= 0 && g < NG) {
    if      (a == "o") startMove(g, 0);
    else if (a == "c") startMove(g, 1);
    else if (a == "s") stopMove(g, NULL);
  }
  server.sendHeader("Location", "/");
  server.send(303);
}

void handleSaveTime() {
  int v1 = server.arg("t1").toInt();
  int v2 = server.arg("t2").toInt();
  if (v1 > 0 && v1 <= 120) { gateMaxSec[0] = v1; prefs.putUShort("g1max", v1); }
  if (v2 > 0 && v2 <= 120) { gateMaxSec[1] = v2; prefs.putUShort("g2max", v2); }
  server.sendHeader("Location", "/");
  server.send(303);
}

void handleLearn() {
  learnAct = server.arg("a").toInt();
  if (learnAct < 0 || learnAct > 5) {
    server.send(400, "text/plain", "bad act");
    return;
  }
  learnMode = true;
  learnUntil = millis() + LEARN_MS;
  server.send(200, "text/html", "<html><head><meta charset='utf-8'></head><body><h3>Обучение: нажмите кнопку пульта в течение 20 с</h3><a href='/'>назад</a></body></html>");
}

void handleDel() {
  int i = server.arg("i").toInt();
  if (i >= 0 && i < bindCnt) {
    for (int j = i; j < bindCnt - 1; j++) { bindCode[j] = bindCode[j + 1]; bindAct[j] = bindAct[j + 1]; }
    bindCnt--;
    bindingsSave();
  }
  server.sendHeader("Location", "/");
  server.send(303);
}

void handleSend() {
  int i = server.arg("i").toInt();
  if (i >= 0 && i < bindCnt) rfSend(bindCode[i]);
  server.sendHeader("Location", "/");
  server.send(303);
}

void handleSaveMqtt() {
  server.arg("h").toCharArray(cfgHost, sizeof(cfgHost));
  server.arg("pr").toCharArray(cfgPrefix, sizeof(cfgPrefix));
  server.arg("u").toCharArray(cfgUser, sizeof(cfgUser));
  server.arg("s").toCharArray(cfgSsid, sizeof(cfgSsid));
  if (server.arg("w").length()) server.arg("w").toCharArray(cfgPass, sizeof(cfgPass));
  if (server.arg("k").length()) server.arg("k").toCharArray(cfgWifi, sizeof(cfgWifi));
  int p = server.arg("p").toInt();
  if (p > 0) cfgPort = p;
  int ni = server.arg("ni").toInt();
  if (ni >= 0 && ni <= 255) cfgNodeId = (uint8_t)ni;
  prefs.putString("host",   cfgHost);
  prefs.putUShort("port",   cfgPort);
  prefs.putString("user",   cfgUser);
  prefs.putString("pass",   cfgPass);
  prefs.putString("prefix", cfgPrefix);
  prefs.putString("ssid",   cfgSsid);
  prefs.putString("wifi",   cfgWifi);
  prefs.putUChar("nodeid",  cfgNodeId);
  server.send(200, "text/html", "<html><head><meta charset='utf-8'></head><body><h3>Сохранено, перезагрузка...</h3></body></html>");
  server.client().flush();
  delay(1000);
  ESP.restart();
}

// ================= прошивка по воздуху (OTA) =================
void otaUpload() {
  HTTPUpload &up = server.upload();
  if (up.status == UPLOAD_FILE_START) {
    Serial.printf("OTA: start %s\n", up.filename.c_str());
    if (!Update.begin(UPDATE_SIZE_UNKNOWN)) Update.printError(Serial);
  } else if (up.status == UPLOAD_FILE_WRITE) {
    if (Update.write(up.buf, up.currentSize) != up.currentSize) {
      Serial.println("OTA: write fail");
      Update.printError(Serial);
    }
  } else if (up.status == UPLOAD_FILE_END) {
    if (!Update.end(true)) { Serial.println("OTA: end fail"); Update.printError(Serial); }
    else Serial.printf("OTA: ok, %u байт\n", (unsigned)up.totalSize);
  } else if (up.status == UPLOAD_FILE_ABORTED) {
    Update.end();
    Serial.println("OTA: прервано");
  }
}

void otaHandleEnd() {
  server.sendHeader("Connection", "close");
  server.send(200, "text/plain", Update.hasError() ? "FAIL" : "OK");
  if (!Update.hasError()) {
    Serial.println("OTA: перезагрузка...");
    delay(800);
    ESP.restart();
  }
}

void handleUpdatePage() {
  String p = "<html><head><meta charset='utf-8'>"
             "<meta name='viewport' content='width=device-width,initial-scale=1'>"
             "<style>body{font-family:sans-serif;background:#111;color:#eee;padding:10px;font-size:18px}"
             ".card{border:1px solid #444;border-radius:8px;padding:12px;margin:10px 0}"
             "button{font-size:17px;padding:10px 18px;border-radius:6px;border:0;"
             "background:#2a5caf;color:#fff;cursor:pointer}"
             "#bar{height:14px;background:#333;border-radius:7px;overflow:hidden;display:none;margin-top:10px}"
             "#fill{height:100%;width:0%;background:#1f8f4d;transition:width .2s}"
             "a{color:#7ab8ff}small{color:#999}</style></head><body>";
  p += "<h2>Обновление прошивки</h2><div class='card'>";
  p += "Выбери файл .bin из сборки PlatformIO (build/&lt;env&gt;/firmware.bin)<br><br>";
  p += "<input type='file' id='f'> <button type='button' onclick='up()'>Залить</button>";
  p += "<div id='bar'><div id='fill'></div></div><small id='st'></small>";
  p += "</div><a href='/'>&larr; назад</a>";
  p += "<small> После заливки плата перезагрузится; настройки Wi-Fi/MQTT сохранятся."
       " Заливка открыта всем в локальной сети — не пользуйся ею на чужом Wi-Fi.</small>";
  p += "<script>"
       "function up(){var f=document.getElementById('f').files[0];if(!f)return;"
       "var st=document.getElementById('st');st.textContent='Загрузка...';"
       "var b=document.getElementById('bar');b.style.display='block';"
       "var x=new XMLHttpRequest();x.open('POST','/update');"
       "x.upload.onprogress=function(e){if(e.lengthComputable)"
       " document.getElementById('fill').style.width=(e.loaded*100/e.total)+'%';};"
       "x.onload=function(){st.textContent=x.responseText=='OK'?'Залито, плата перезагружается...':'Ошибка: '+x.responseText;};"
       "x.onerror=function(){st.textContent='Ошибка сети';};"
       "x.send(f);}"
       "</script></body></html>";
  server.send(200, "text/html", p);
}

// ================= setup / loop =================
void setup() {
  Serial.begin(115200);
  Serial.println("0: start");
  for (int g = 0; g < NG; g++) {
    pinMode(PIN_OPEN[g], OUTPUT);
    pinMode(PIN_CLOSE[g], OUTPUT);
    relaysOff(g);
  }
  pinMode(BOOT_PIN, INPUT_PULLUP);
  reedInit();
  Serial.println("1: pins ok");

  prefs.begin("cfg", false);
  gateMaxSec[0] = prefs.getUShort("g1max", 15);
  gateMaxSec[1] = prefs.getUShort("g2max", 20);
  cfgNodeId = prefs.getUChar("nodeid", 90);
  prefs.getString("host",   cfgHost,   sizeof(cfgHost));
  cfgPort    = prefs.getUShort("port", 1883);
  prefs.getString("user",   cfgUser,   sizeof(cfgUser));
  prefs.getString("pass",   cfgPass,   sizeof(cfgPass));
  prefs.getString("prefix", cfgPrefix, sizeof(cfgPrefix));
  prefs.getString("ssid",   cfgSsid,   sizeof(cfgSsid));
  prefs.getString("wifi",   cfgWifi,   sizeof(cfgWifi));
  bindingsLoad();

  oled.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  oled.setTextColor(WHITE);

  u8.begin(oled);
  u8.setFontMode(1);
  u8.setFontDirection(0);
  u8.setForegroundColor(1);
  u8.setFont(FONT_S);

  oled.clearDisplay();
  u8print(0, 20, "Загрузка...");
  oled.display();
  Serial.println("2: oled ok");

  ds.begin();
  ds.setWaitForConversion(false);
  Serial.println("3: ds ok");

#if USE_CC1101
  ELECHOUSE_cc1101.Init();
  ELECHOUSE_cc1101.setMHZ(433.92F);
  rfToRx();
  Serial.println("4: cc1101 ok");
#endif

  WiFi.mode(WIFI_STA);
  WiFi.setTxPower(WIFI_TX_POWER);
  WiFi.begin(cfgSsid, cfgWifi);
  Serial.println("5: wifi start");

  espnowSetup();          // === ESP-NOW: приём от В2 и от дисплея ===
  Serial.println("5a: espnow ok");

  mqtt.setServer(cfgHost, cfgPort);
  mqtt.setCallback(mqttCb);

  server.on("/", handleRoot);
  server.on("/gate", handleGate);
  server.on("/state", handleState);
  server.on("/savetime", handleSaveTime);
  server.on("/learn", handleLearn);
  server.on("/del", handleDel);
  server.on("/send433", handleSend);
  server.on("/savemqtt", handleSaveMqtt);
  server.on("/upd", handleUpdatePage);
  server.on("/update", HTTP_POST, otaHandleEnd, otaUpload);   // прошивка по воздуху
  server.begin();
  Serial.println("6: web ok");
}

void loop() {
  uint32_t now = millis();
  static uint32_t wifiStart = 0;
  static bool apOn = false;

  if (WiFi.status() == WL_CONNECTED) {
    apOn = false;
    wifiStart = 0;
  } else if (!apOn) {
    if (!wifiStart) wifiStart = now;
    if (now - wifiStart > 20000) {
      WiFi.mode(WIFI_AP_STA);
      WiFi.softAP(AP_SSID, AP_PASS, 6);   // канал 6 — иначе ESP-NOW ляжет на канал 1
      apOn = true;
    }
  }

  espnowTick();           // === ESP-NOW: разбираем пришедший пакет от В2 ===
  gatcTick();             // === ESP-NOW: команды от дисплея ===
  gtstPoll();             // === ESP-NOW: периодический статус дисплею ===

  mqttConnect();
  mqtt.loop();
  server.handleClient();

  rfHandle();
  movePoll();
  reedTick();
  tempPoll();
  bootPoll();
  oledPoll();

  if (learnMode && now > learnUntil) learnMode = false;
  if (alarmState && now - alarmStart > ALARM_CLEAR_MS) alarmState = 0;
}