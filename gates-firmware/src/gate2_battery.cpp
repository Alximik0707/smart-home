/**********************************************************************
 * Батарейный узел «Ворота 2» (откатные ворота) — ESP32-C3 SuperMini
 *
 * Отдельная миниатюрная плата на воротах: два геркона (полностью
 * открыто / полностью закрыто) + замер батареи. Спит почти всё время,
 * просыпается при замыкании любого геркона (или раз в 5 минут по
 * таймеру — держать свежесть статуса и батарею) и рассылает статус
 * по ESP-NOW. Плата ворот подтверждает приём (SNAC).
 *
 * Протокол совпадает с gates_firmware_v2 (плата ESP32 Relay X4):
 *   SNUN (узел > плата, 12 Б): «SNUN», opened, closed, bat_mv (мВ), seq
 *   SNAC (плата > узел,  8 Б): «SNAC», seq — подтверждение доставки
 *
 * Подключение (C3 SuperMini):
 *   Геркон «ОТКРЫТО»  > GPIO4, второй контакт на GND
 *   Геркон «ЗАКРЫТО»  > GPIO5, второй контакт на GND
 *   Батарея > делитель (например 100к/100к) > GPIO3 (ADC1_CH3),
 *             средняя точка делителя — на GND (GPIO4/5 — LP-пины,
 *             могут будить из глубокого сна; GPIO3 — ADC1, работает
 *             вместе с Wi-Fi)
 *   Светодиод: встроенный на GPIO8 (активен низким уровнем)
 *   Питание: 3.3–5 В; напряжение батареи не выше BAT_MULT ? 3.3 В
 *
 * Прошивка: PlatformIO / Arduino, плата esp32c3, Serial 115200.
 * Веб-морды нет и не нужна — всё настраивается в шапке ниже.
 **********************************************************************/

#include <WiFi.h>
#include <esp_now.h>
#include <esp_sleep.h>
#include <esp_wifi.h>
#include <driver/gpio.h>

// ---------------- настройки ----------------
#define CHANNEL          6        // канал = каналу роутера (как у дисплея и плат)
#define REED_OPEN_GPIO   4        // геркон «полностью открыто» (замкнут на GND)
#define REED_CLOSED_GPIO 5        // геркон «полностью закрыто» (замкнут на GND)
#define BAT_ADC_GPIO     3        // батарея через делитель (ADC1_CH3)
#define BAT_MULT         2.0f     // множитель делителя: 2.0 = 100к/100к (средняя точка на GND)
#define LED_GPIO         8        // светодиод SuperMini (активен низким уровнем)

#define SEND_RETRIES     5        // попыток отправки до сна
#define RETRY_GAP_MS     1000     // ожидание ACK между попытками
#define SLEEP_MIN        5        // фоновая отправка раз в N минут. ВАЖНО: должно быть < 10 —
                                  // свежесть статуса В2 на плате ворот = 600 с
#define SLEEP_US         ((uint64_t)SLEEP_MIN * 60ULL * 1000000ULL)
#define FW_VER           "gate2-bat-v1"

// Пакет узла: 12 байт — формат должен совпадать с приёмником платы ворот
typedef struct __attribute__((packed)) {
  uint8_t  magic[4];  // 'S','N','U','N'
  uint8_t  opened;    // 1 = ворота полностью открыты
  uint8_t  closed;    // 1 = ворота полностью закрыты (оба 0 = где-то посередине)
  uint16_t bat_mv;    // напряжение батареи, мВ (0 = нет данных)
  uint32_t seq;       // счётчик пакетов, растёт с каждым отправом
} gate2_pkt_t;

// Подтверждение платы ворот: 8 байт
typedef struct __attribute__((packed)) {
  uint8_t  magic[4];  // 'S','N','A','C'
  uint32_t seq;
} gate2_ack_t;

static const uint8_t BC[6] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};
RTC_DATA_ATTR static uint32_t seq = 0;      // переживает глубокий сон
static gate2_pkt_t pkt;
static volatile bool acked = false;
static volatile uint32_t ackSeq = 0;

#if ESP_ARDUINO_VERSION_MAJOR >= 3   // новое ядро ESP32: другая сигнатура callback
void recvCb(const esp_now_recv_info_t *info, const uint8_t *data, int len) {
  (void)info;
#else                                // старое ядро (1.x / 2.x)
void recvCb(const uint8_t *mac, const uint8_t *data, int len) {
  (void)mac;
#endif
  if (len != sizeof(gate2_ack_t)) return;
  gate2_ack_t a;
  memcpy((void*)&a, data, sizeof(a));
  if (memcmp(a.magic, "SNAC", 4) != 0) return;
  ackSeq = a.seq;
  acked = true;                      // проверка seq — в sendState, не в callback
}

int readBatteryMv() {
  long sum = 0;
  for (int i = 0; i < 8; i++) { sum += analogReadMilliVolts(BAT_ADC_GPIO); delay(2); }
  float mv = (sum / 8.0f) * BAT_MULT;
  int mvi = (int)mv;
  return (mvi < 50) ? 0 : mvi;         // делителя нет или провод оторван — «нет данных»
}

void ledBlip() {
  digitalWrite(LED_GPIO, LOW);
  delay(30);
  digitalWrite(LED_GPIO, HIGH);
}

void sendState() {
  for (int tryNo = 0; tryNo < SEND_RETRIES; tryNo++) {
    // свежее состояние читаем в каждой попытке: ворота могли доехать,
    // пока ждали ACK предыдущей
    pkt.opened = digitalRead(REED_OPEN_GPIO) == LOW ? 1 : 0;
    pkt.closed = digitalRead(REED_CLOSED_GPIO) == LOW ? 1 : 0;
    if (pkt.opened && pkt.closed) Serial.println("  WARN: оба концевика замкнуты!");
    pkt.bat_mv = (uint16_t)readBatteryMv();
    acked = false;
    pkt.seq = ++seq;
    ledBlip();
    esp_now_send(BC, (const uint8_t *)&pkt, sizeof(pkt));
    Serial.printf("SNUN #%lu: open=%d closed=%d bat=%d мВ\n",
                  (unsigned long)pkt.seq, pkt.opened, pkt.closed, pkt.bat_mv);
    uint32_t t0 = millis();
    while (millis() - t0 < RETRY_GAP_MS) {
      if (acked && (uint32_t)ackSeq == pkt.seq) break;
      delay(20);
    }
    if (acked && (uint32_t)ackSeq == pkt.seq) {
      Serial.printf("  ACK (seq=%lu), попытка %d\n", (unsigned long)ackSeq, tryNo + 1);
      return;
    }
  }
  Serial.println("  ACK не получен — плата ворот недоступна (повтор при следующем пробуждении)");
}

void sleepNow() {
  // проснуться, когда один из герконов замкнётся (переход в LOW),
  // или по таймеру — раз в SLEEP_MIN минут (статус + батарея)
  gpio_wakeup_enable((gpio_num_t)REED_OPEN_GPIO, GPIO_INTR_LOW_LEVEL);
  gpio_wakeup_enable((gpio_num_t)REED_CLOSED_GPIO, GPIO_INTR_LOW_LEVEL);
  esp_sleep_enable_gpio_wakeup();
  esp_sleep_enable_timer_wakeup(SLEEP_US);
  Serial.println("Сон");
  Serial.flush();
  esp_deep_sleep_start();
}

void setup() {
  Serial.begin(115200);
  Serial.println("0: узел В2 старт");
  pinMode(REED_OPEN_GPIO, INPUT_PULLUP);
  pinMode(REED_CLOSED_GPIO, INPUT_PULLUP);
  pinMode(LED_GPIO, OUTPUT);
  digitalWrite(LED_GPIO, HIGH);

  WiFi.mode(WIFI_STA);
  WiFi.setTxPower(WIFI_POWER_8_5dBm);        // можно поднять до 20, если плохо ловит
  esp_wifi_set_channel(CHANNEL, WIFI_SECOND_CHAN_NONE);

  if (esp_now_init() != ESP_OK) {
    Serial.println("ESP-NOW init FAIL");
    sleepNow();                              // уснуть и попробовать позже
  }
  esp_now_peer_info_t p = {};                // широковещательный пир: пакет уходит всем,
  memcpy(p.peer_addr, BC, 6);                // его возьмёт плата ворот (и только она)
  p.channel = 0;                             // текущий канал (6)
  p.ifidx = WIFI_IF_STA;
  esp_now_add_peer(&p);
  esp_now_register_recv_cb(recvCb);
  Serial.println("1: espnow ok, канал 6");

  sendState();
  sleepNow();
}

void loop() {
  // сюда не доходим: setup сразу засыпает после отправки
  delay(10000);
}