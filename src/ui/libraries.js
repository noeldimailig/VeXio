// Offline-first Arduino library registry, class signatures, and teaching examples.

export const LIBRARY_CATALOG = [
  {
    id: 'servo',
    name: 'Servo',
    version: '1.2.1',
    category: 'Actuator',
    header: 'Servo.h',
    className: 'Servo',
    parts: ['Servo motor'],
    desc: 'Control RC hobby servo motors using 50 Hz PWM pulses (0..180°).',
    methods: {
      attach: { sig: 'uint8_t attach(int pin)', doc: 'Attaches the Servo object to a digital/PWM pin.', args: [1, 3], snippet: 'attach(${1:9});' },
      write: { sig: 'void write(int angle)', doc: 'Sets the servo shaft angle in degrees (0..180).', args: [1, 1], snippet: 'write(${1:90});' },
      writeMicroseconds: { sig: 'void writeMicroseconds(int us)', doc: 'Writes pulse width in microseconds (1000..2000).', args: [1, 1], snippet: 'writeMicroseconds(${1:1500});' },
      read: { sig: 'int read()', doc: 'Returns the last written servo angle (0..180).', args: [0, 0], snippet: 'read()' },
      detach: { sig: 'void detach()', doc: 'Detaches the Servo variable from its pin.', args: [0, 0], snippet: 'detach();' }
    },
    example: `#include <Servo.h>

Servo myServo;

void setup() {
  Serial.begin(9600);
  myServo.attach(9);
}

void loop() {
  int pot = analogRead(A0);
  int angle = map(pot, 0, 1023, 0, 180);
  myServo.write(angle);
  Serial.print("Angle: ");
  Serial.println(angle);
  delay(150);
}`
  },
  {
    id: 'liquidcrystal',
    name: 'LiquidCrystal',
    version: '1.0.7',
    category: 'Display',
    header: 'LiquidCrystal.h',
    className: 'LiquidCrystal',
    parts: ['LCD 1602'],
    desc: 'Drives HD44780-compatible 16x2 character LCD modules.',
    methods: {
      begin: { sig: 'void begin(uint8_t cols, uint8_t rows)', doc: 'Initializes the LCD dimensions (e.g. 16, 2).', args: [2, 2], snippet: 'begin(${1:16}, ${2:2});' },
      clear: { sig: 'void clear()', doc: 'Clears the LCD screen and resets cursor to (0, 0).', args: [0, 0], snippet: 'clear();' },
      setCursor: { sig: 'void setCursor(uint8_t col, uint8_t row)', doc: 'Moves cursor to column (0..15) and row (0..1).', args: [2, 2], snippet: 'setCursor(${1:0}, ${2:0});' },
      print: { sig: 'size_t print(val)', doc: 'Prints text or numbers at the current LCD cursor.', args: [1, 2], snippet: 'print(${1:"Hello"});' },
      backlight: { sig: 'void backlight()', doc: 'Turns on the LCD backlight.', args: [0, 0], snippet: 'backlight();' },
      noBacklight: { sig: 'void noBacklight()', doc: 'Turns off the LCD backlight.', args: [0, 0], snippet: 'noBacklight();' }
    },
    example: `#include <LiquidCrystal.h>

LiquidCrystal lcd(12, 11, 5, 4, 3, 2);

void setup() {
  lcd.begin(16, 2);
  lcd.backlight();
  lcd.setCursor(0, 0);
  lcd.print("EmbedSim Lab");
}

void loop() {
  lcd.setCursor(0, 1);
  lcd.print("A0: ");
  lcd.print(analogRead(A0));
  lcd.print("    ");
  delay(250);
}`
  },
  {
    id: 'ssd1306',
    name: 'Adafruit_SSD1306',
    version: '2.5.10',
    category: 'Display',
    header: 'Adafruit_SSD1306.h',
    className: 'Adafruit_SSD1306',
    parts: ['OLED 0.96"'],
    desc: 'I2C OLED graphics and text driver for 128x64 SSD1306 displays.',
    methods: {
      begin: { sig: 'bool begin(uint8_t vcs, uint8_t addr)', doc: 'Initializes the SSD1306 OLED controller.', args: [0, 2], snippet: 'begin(0x02, 0x3C);' },
      clearDisplay: { sig: 'void clearDisplay()', doc: 'Clears the off-screen display buffer.', args: [0, 0], snippet: 'clearDisplay();' },
      setCursor: { sig: 'void setCursor(int16_t x, int16_t y)', doc: 'Sets pixel cursor coordinates.', args: [2, 2], snippet: 'setCursor(${1:0}, ${2:0});' },
      setTextSize: { sig: 'void setTextSize(uint8_t s)', doc: 'Sets text magnification scale.', args: [1, 1], snippet: 'setTextSize(${1:1});' },
      print: { sig: 'size_t print(val)', doc: 'Writes text into the display buffer.', args: [1, 2], snippet: 'print(${1:"OLED OK"});' },
      println: { sig: 'size_t println(val)', doc: 'Writes text line into the display buffer.', args: [0, 2], snippet: 'println(${1:"Line"});' },
      display: { sig: 'void display()', doc: 'Pushes buffered text to the OLED screen.', args: [0, 0], snippet: 'display();' }
    },
    example: `#include <Adafruit_SSD1306.h>

Adafruit_SSD1306 display(128, 64);

void setup() {
  display.begin(0x02, 0x3C);
}

void loop() {
  display.clearDisplay();
  display.setCursor(0, 0);
  display.println("OLED Live");
  display.print("Val: ");
  display.println(analogRead(A0));
  display.display();
  delay(250);
}`
  },
  {
    id: 'dht',
    name: 'DHT sensor library',
    version: '1.4.6',
    category: 'Sensor',
    header: 'DHT.h',
    className: 'DHT',
    parts: ['DHT11 sensor'],
    consts: { DHT11: 11, DHT22: 22 },
    desc: 'Reads temperature (°C) and relative humidity (%) from DHT11/DHT22 sensors.',
    methods: {
      begin: { sig: 'void begin()', doc: 'Initializes the DHT sensor pin.', args: [0, 0], snippet: 'begin();' },
      readTemperature: { sig: 'float readTemperature()', doc: 'Reads temperature in Celsius from the wired DHT11.', args: [0, 1], snippet: 'readTemperature()' },
      readHumidity: { sig: 'float readHumidity()', doc: 'Reads relative humidity (%) from the wired DHT11.', args: [0, 0], snippet: 'readHumidity()' }
    },
    example: `#include <DHT.h>

DHT dht(2, DHT11);

void setup() {
  Serial.begin(9600);
  dht.begin();
}

void loop() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  Serial.print("Temp: ");
  Serial.print(t);
  Serial.print(" C  Hum: ");
  Serial.println(h);
  delay(800);
}`
  },
  {
    id: 'stepper',
    name: 'Stepper',
    version: '1.1.3',
    category: 'Actuator',
    header: 'Stepper.h',
    className: 'Stepper',
    parts: ['Stepper motor'],
    desc: 'Drives 4-wire unipolar or bipolar stepper motors (28BYJ-48).',
    methods: {
      setSpeed: { sig: 'void setSpeed(long rpm)', doc: 'Sets motor rotation speed in RPM.', args: [1, 1], snippet: 'setSpeed(${1:10});' },
      step: { sig: 'void step(int steps)', doc: 'Rotates the motor shaft by the given step count.', args: [1, 1], snippet: 'step(${1:256});' }
    },
    example: `#include <Stepper.h>

Stepper myStepper(2048, 8, 9, 10, 11);

void setup() {
  Serial.begin(9600);
  myStepper.setSpeed(12);
}

void loop() {
  myStepper.step(256);
  Serial.println("Step +45 deg");
  delay(400);
}`
  },
  {
    id: 'ultrasonic',
    name: 'Ultrasonic',
    version: '3.0.0',
    category: 'Sensor',
    header: 'Ultrasonic.h',
    className: 'Ultrasonic',
    parts: ['HC-SR04'],
    desc: 'Distance measurement helper for HC-SR04 ultrasonic ranging sensors (cm).',
    methods: {
      read: { sig: 'unsigned int read()', doc: 'Triggers a ping and returns measured distance in cm.', args: [0, 1], snippet: 'read()' },
      ping_cm: { sig: 'unsigned int ping_cm()', doc: 'Returns measured distance in centimeters.', args: [0, 0], snippet: 'ping_cm()' }
    },
    example: `#include <Ultrasonic.h>

Ultrasonic sonar(7, 6);

void setup() {
  Serial.begin(9600);
}

void loop() {
  int cm = sonar.read();
  Serial.print("Distance: ");
  Serial.print(cm);
  Serial.println(" cm");
  delay(300);
}`
  }
];

export const HEADER_TO_LIB = Object.fromEntries(LIBRARY_CATALOG.map((lib) => [lib.header, lib]));
export const LIB_BY_ID = Object.fromEntries(LIBRARY_CATALOG.map((lib) => [lib.id, lib]));
export const CLASS_TO_LIB = Object.fromEntries(LIBRARY_CATALOG.map((lib) => [lib.className, lib]));
