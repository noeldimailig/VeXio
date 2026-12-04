import { BOARD_DISPLAY_DEFS } from './boards-displays.js';
import { LIGHT_INPUT_DEFS, KEYPAD_KEYS } from './lights-inputs.js';
import { SENSOR_POWER_DEFS } from './sensors-modules.js';
import { ELECTRONICS_DEFS } from './electronics.js';

export { KEYPAD_KEYS };
import { OUTPUT_POWER_DEFS } from './outputs-power.js';

export const DEFS = {
  ...BOARD_DISPLAY_DEFS,
  ...LIGHT_INPUT_DEFS,
  ...SENSOR_POWER_DEFS,
  ...ELECTRONICS_DEFS,
  ...OUTPUT_POWER_DEFS
};

DEFS.button.press = true;

const DESCRIPTIONS = {
  uno: 'Microcontroller board that runs your sketch and controls the circuit.',
  breadboard: 'Solderless board for building circuits without permanent connections.',
  'breadboard-lg': 'Large solderless board with more tie points for bigger circuits.',
  lcd: '16x2 character display for showing text and sensor readings.',
  oled: 'Small I2C display for text and simple graphics.',
  seg: 'Single 7-segment digit that shows numbers and letters.',
  seg4: 'Four-digit display, often used as a clock or counter.',
  led: 'Light-emitting diode that glows when current flows through it.',
  rgb: 'Three LEDs in one package for mixing red, green, and blue light.',
  button: 'Momentary push button for digital input.',
  switch: 'Slide switch that stays open or closed, for power and mode selection.',
  switch3: 'Three-position slider for left/off/right mode selection.',
  pot: 'Variable resistor; turning the knob changes the voltage on the wiper.',
  joystick: 'Two-axis analog joystick with a push button, for games and menus.',
  keypad: 'Membrane 4 x 4 keypad for entering numbers, codes, and commands.',
  ldr: 'Photoresistor whose resistance falls as light increases.',
  soil: 'Soil moisture sensor with analog and threshold outputs.',
  rain: 'Rain detector with an exposed grid and analog/threshold outputs.',
  water: 'Water level sensor for tanks, planters, and low-water alarms.',
  resistor: 'Limits current; protects LEDs and sets voltage levels.',
  cap: 'Ceramic capacitor for decoupling, filtering, and AC coupling.',
  'cap-elec': 'Polarized electrolytic capacitor for smoothing and energy storage.',
  transistor: 'NPN or PNP transistor used as an electronic switch or amplifier.',
  transformer: 'AC transformer that steps voltage up or down and isolates two circuits.',
  buzzer: 'Piezo buzzer for tones and simple alerts.',
  speaker: '8 ohm speaker for tones, music, and sound effects.',
  servo: 'Motor that turns to a precise angle from a PWM signal.',
  motor: 'Brushed DC motor for wheels, fans, and simple robots.',
  stepper: 'Motor that moves in small precise steps using coil pulses.',
  sonar: 'Ultrasonic distance sensor (HC-SR04) that measures 2-400 cm.',
  dht: 'Temperature and humidity sensor (DHT11) with a one-wire data pin.',
  relay: 'Electrically controlled switch for powering larger loads.',
  buck: 'Step-down regulator that turns 5 V into a stable lower output voltage.',
  battery: '9 V battery for powering the circuit.',
  aa: '1.5 V AA cell for powering the circuit.',
  coin: '3 V coin cell for compact low-power circuits.'
};
for (const [type, desc] of Object.entries(DESCRIPTIONS)) DEFS[type].desc = desc;

export const ORDER = ['uno', 'breadboard', 'breadboard-lg', 'lcd', 'oled', 'led', 'rgb', 'seg', 'seg4', 'button', 'switch', 'switch3', 'pot', 'joystick', 'keypad', 'ldr', 'soil', 'rain', 'water', 'resistor', 'cap', 'cap-elec', 'transistor', 'transformer', 'buzzer', 'speaker', 'servo', 'motor', 'stepper', 'sonar', 'dht', 'relay', 'buck', 'battery', 'aa', 'coin'];
export const WIRE_COLORS = ['#ffd23f', '#ff6b6b', '#4ade80', '#38bdf8', '#c084fc', '#fb923c', '#f1f5f9', '#94a3b8'];
