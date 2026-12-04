const SPECIAL = {
  AREF: ['Analog reference', 'Sets the reference voltage for analogRead(). Usually leave unconnected.'],
  GND: ['Ground (0 V)', 'Common return path for power and signals.'],
  IOREF: ['I/O reference', 'Tells shields which logic voltage the board uses.'],
  RESET: ['Reset', 'Pull this pin LOW to restart the sketch.'],
  '3V3': ['3.3 V output', 'Regulated 3.3 V supply for low-power parts.'],
  '5V': ['5 V output', 'Regulated 5 V supply for sensors and modules.'],
  VIN: ['External supply', 'Power the board from a battery or adapter (7-12 V).'],
  NC: ['Not connected', 'Reserved pin. Leave it unconnected.']
};

const LCD = {
  VSS: ['Ground', '0 V return for the display.'],
  VDD: ['+5 V power', 'Powers the display logic and backlight driver.'],
  V0: ['Contrast', 'Voltage that sets contrast; usually a potentiometer wiper.'],
  RS: ['Register select', 'LOW = command, HIGH = character data.'],
  RW: ['Read / write', 'LOW writes to the display; usually tie this to GND.'],
  E: ['Enable', 'Clock pulse that latches data into the display.'],
  A: ['Backlight anode (+)', 'Positive side of the backlight LED; add a current-limiting resistor.'],
  K: ['Backlight cathode (-)', 'Ground side of the backlight LED.']
};

const LED = {
  Anode: ['Anode (+)', 'Long leg. Connects through a resistor to a positive voltage or output pin.'],
  Cathode: ['Cathode (-)', 'Short leg. Connects to ground (0 V).']
};

function segment(name) {
  return [`Segment ${name}`, 'One of the seven bars that forms the digit.'];
}

export function pinHelp(type, def, pin) {
  const name = String(pin.n);
  const label = name.replace(/\s*\(.*?\)\s*$/, '').trim();

  if (type === 'uno') {
    const dm = name.match(/^D(\d+)/);
    if (dm) {
      const d = Number(dm[1]);
      const pwm = [3, 5, 6, 9, 10, 11].includes(d);
      let text = 'Digital input or output. Reads HIGH/LOW or drives a pin.';
      if (pwm) text += ' Supports PWM (analogWrite) for dimming and speed.';
      if (d <= 1) text += ' Serial RX/TX - avoid while the Serial Monitor is in use.';
      if (d === 13) text += ' The built-in LED is on this pin.';
      return { title: `Digital pin ${d}`, text };
    }
    const am = name.match(/^A(\d+)/);
    if (am) {
      const a = Number(am[1]);
      let text = 'Analog input: reads 0-5 V as a value from 0 to 1023.';
      if (a === 4) text += ' Also the I2C SDA (data) line.';
      else if (a === 5) text += ' Also the I2C SCL (clock) line.';
      return { title: `Analog input ${a}`, text };
    }
    if (SPECIAL[name]) return { title: SPECIAL[name][0], text: SPECIAL[name][1] };
  }

  if (type === 'breadboard' || type === 'breadboard-lg') {
    if (/^(Top|Bottom) -/.test(name)) return { title: 'Ground rail (-)', text: 'All holes on this blue rail are connected to each other.' };
    if (/^(Top|Bottom) \+/.test(name)) return { title: 'Power rail (+)', text: 'All holes on this red rail are connected to each other.' };
    const tie = name.match(/^([a-j])(\d+)$/);
    if (tie) {
      const half = tie[1] <= 'e' ? 'top' : 'bottom';
      return { title: `Tie point ${tie[1]}${tie[2]}`, text: `Holes in the ${half} half-column ${tie[2]} are connected; the centre gap separates the halves.` };
    }
  }

  if (type === 'lcd') {
    if (LCD[name]) return { title: LCD[name][0], text: LCD[name][1] };
    if (/^D\d$/.test(name)) return { title: `Data bit D${name[1]}`, text: 'One line of the display data bus.' };
  }

  if (type === 'oled') {
    const map = {
      GND: ['Ground', '0 V return for the display.'],
      VCC: ['Power', '3.3-5 V supply for the OLED logic.'],
      SCL: ['I2C clock', 'Serial clock line - connect to A5 on the Uno.'],
      SDA: ['I2C data', 'Serial data line - connect to A4 on the Uno.']
    };
    if (map[name]) return { title: map[name][0], text: map[name][1] };
  }

  if (type === 'seg') {
    if (/^[A-G]$/.test(name)) return { title: segment(name)[0], text: segment(name)[1] };
    if (name === 'COM') return { title: 'Common terminal', text: 'Shared return for all segments - usually GND.' };
    if (name === 'DP') return { title: 'Decimal point', text: 'Lights the dot beside the digit.' };
  }

  if (type === 'seg4') {
    if (/^Digit/.test(name)) return { title: 'Digit select', text: 'Turns one digit on at a time so the display can share segment pins.' };
    if (/^[A-G]$/.test(name)) return { title: segment(name)[0], text: segment(name)[1] };
    if (name === 'DP') return { title: 'Decimal point', text: 'Lights the dots between digits.' };
  }

  if (type === 'led') {
    if (LED[label]) return { title: LED[label][0], text: LED[label][1] };
  }

  if (type === 'rgb') {
    const map = {
      R: ['Red channel', 'Drives the red LED inside the package.'],
      G: ['Green channel', 'Drives the green LED inside the package.'],
      B: ['Blue channel', 'Drives the blue LED inside the package.'],
      GND: ['Common ground (-)', 'Shared return for all three colour channels.']
    };
    if (map[label]) return { title: map[label][0], text: map[label][1] };
  }

  if (type === 'button') {
    return { title: 'Switch contact', text: 'One side of the push button. Current flows to the other side while it is pressed.' };
  }

  if (type === 'switch') {
    const map = {
      COM: ['Common contact', 'Moving contact. Wire this to the input pin or to ground, depending on the circuit.'],
      NO: ['Normally open', 'Connects to COM only while the switch is closed.'],
      NC: ['Normally closed', 'Connects to COM while the switch is open.' ]
    };
    if (map[name]) return { title: map[name][0], text: map[name][1] };
  }

  if (type === 'switch3') {
    const map = {
      COM: ['Common contact', 'Moving contact. Wire it to the input pin and the selected throw to ground (or vice versa).'],
      L: ['Left throw', 'Connects to COM only when the slider is in the left position.'],
      R: ['Right throw', 'Connects to COM only when the slider is in the right position.' ]
    };
    if (map[name]) return { title: map[name][0], text: map[name][1] };
  }

  if (type === 'buck') {
    const map = {
      'IN+': ['Input positive', 'Connect to the Uno 5 V or VIN pin. Reversing this input can damage the module.'],
      'IN-': ['Input negative', 'Connect to GND. This is the input-side return.'],
      'OUT+': ['Regulated output positive', 'Powers the load at the selected output voltage.'],
      'OUT-': ['Regulated output negative', 'Return for the load. Usually shared with GND.' ]
    };
    if (map[name]) return { title: map[name][0], text: map[name][1] };
  }

  if (type === 'soil' || type === 'rain' || type === 'water') {
    const map = {
      VCC: ['Power (VCC)', 'Connect to 5 V, 3.3 V, or a buck output. Check the module voltage rating.'],
      GND: ['Ground', '0 V return for the sensor module.'],
      DO: ['Digital output', 'Goes LOW when the reading crosses the threshold in Properties. Use digitalRead().'],
      AO: ['Analog output', 'A voltage that changes with the reading. Use analogRead().' ]
    };
    if (map[name]) return { title: map[name][0], text: map[name][1] };
  }

  if (type === 'joystick') {
    const map = {
      GND: ['Ground', '0 V return for the joystick module.'],
      VCC: ['Power (5 V)', 'Powers the two potentiometers and the push button.'],
      VRx: ['X axis output', 'Analog voltage from 0-5 V as the stick moves left and right.'],
      VRy: ['Y axis output', 'Analog voltage from 0-5 V as the stick moves up and down.'],
      SW: ['Button switch', 'Goes LOW while the stick is pressed down. Use INPUT_PULLUP.' ]
    };
    if (map[name]) return { title: map[name][0], text: map[name][1] };
  }

  if (type === 'keypad') {
    if (/^R\d$/.test(name)) return { title: `Row ${name[1]}`, text: 'A row line. The sketch drives one row LOW at a time while scanning the keypad.' };
    if (/^C\d$/.test(name)) return { title: `Column ${name[1]}`, text: 'A column line. It reads LOW when a key in the active row is pressed.' };
  }

  if (type === 'speaker') {
    return name === '+' 
      ? { title: 'Positive (+)', text: 'Conventional positive terminal. The speaker is not polarized, so either wire order works.' }
      : { title: 'Negative (-)', text: 'Conventional negative terminal. The speaker is not polarized, so either wire order works.' };
  }

  if (type === 'motor') {
    return name.startsWith('M+')
      ? { title: 'Motor terminal (+)', text: 'One motor lead. Swapping M+ and M- reverses the direction.' }
      : { title: 'Motor terminal (-)', text: 'The other motor lead. Swapping M+ and M- reverses the direction.' };
  }

  if (type === 'pot') {
    if (label === 'Wiper') return { title: 'Wiper', text: 'Middle tap - its voltage changes as you turn the knob.' };
    return { title: 'Resistor terminal', text: 'One end of the resistive track. Connect 5 V to one side and GND to the other.' };
  }

  if (type === 'ldr') {
    return { title: 'Photoresistor lead', text: 'No polarity. Resistance falls as more light hits the sensor.' };
  }

  if (type === 'resistor') {
    return { title: 'Resistor lead', text: 'No polarity - current can flow either way. Limits current in the circuit.' };
  }

  if (type === 'cap') {
    return { title: 'Capacitor lead', text: 'No polarity on a ceramic capacitor. It blocks steady DC and is used for decoupling or AC coupling.' };
  }

  if (type === 'cap-elec') {
    return name.startsWith('+')
      ? { title: 'Positive (+)', text: 'Connect to the more positive side of the circuit. Reversing an electrolytic capacitor can damage it.' }
      : { title: 'Negative (-)', text: 'Connect to the more negative side, often ground. Match the stripe on the can.' };
  }

  if (type === 'transistor') {
    const map = {
      E: ['Emitter', 'Current leaves the transistor here in an NPN; it enters here in a PNP.'],
      B: ['Base', 'Control input. Always connect the base through a resistor, not directly to a supply.'],
      C: ['Collector', 'Switched output. It connects to the load, not directly across the supply.' ]
    };
    if (map[name]) return { title: map[name][0], text: map[name][1] };
  }

  if (type === 'transformer') {
    const map = {
      P1: ['Primary winding', 'One end of the primary. Feed it a changing signal, not steady DC.'],
      P2: ['Primary winding', 'Other end of the primary winding.'],
      S1: ['Secondary winding', 'One end of the isolated output winding.'],
      S2: ['Secondary winding', 'Other end of the isolated output winding.' ]
    };
    if (map[name]) return { title: map[name][0], text: map[name][1] };
  }

  if (type === 'buzzer') {
    return { title: name.startsWith('+') ? 'Positive (+)' : 'Negative (-)', text: name.startsWith('+') ? 'Connect to a digital pin or 5 V.' : 'Connect to ground (0 V).' };
  }

  if (type === 'servo') {
    const map = {
      GND: ['Ground', '0 V return for the motor.'],
      'V+': ['Power (5 V)', 'Motor supply - use 5 V, not a signal pin.'],
      Signal: ['Control signal', 'PWM pulse width sets the horn angle (0-180 degrees).']
    };
    if (map[label]) return { title: map[label][0], text: map[label][1] };
  }

  if (type === 'stepper') {
    if (/Red/.test(name)) return { title: 'Common power (+5 V)', text: 'Supplies the stepper coils.' };
    return { title: 'Coil wire', text: 'Drives one coil. Use a driver board, never a bare Arduino pin.' };
  }

  if (type === 'sonar') {
    const map = {
      VCC: ['Power (5 V)', 'Supply for the ultrasonic sensor.'],
      Trig: ['Trigger', 'Send a 10 us pulse here to start a distance reading.'],
      Echo: ['Echo', 'Pulse width matches the measured distance.'],
      GND: ['Ground', '0 V return for the sensor.']
    };
    if (map[name]) return { title: map[name][0], text: map[name][1] };
  }

  if (type === 'dht') {
    const map = {
      VCC: ['Power', '3.3-5 V supply for the sensor.'],
      DATA: ['Data (one-wire)', 'Sends temperature and humidity readings to the Uno.'],
      NC: ['Not connected', 'Leave this pin unconnected.'],
      GND: ['Ground', '0 V return for the sensor.']
    };
    if (map[name]) return { title: map[name][0], text: map[name][1] };
  }

  if (type === 'relay') {
    const map = {
      VCC: ['Power (5 V)', 'Powers the relay coil and indicator LED.'],
      GND: ['Ground', '0 V return for the relay module.'],
      IN: ['Control input', 'HIGH energises the coil and switches the load.'],
      NO: ['Normally open', 'Load terminal that connects to COM when energised.'],
      COM: ['Common', 'Moving contact shared by the NO and NC terminals.'],
      NC: ['Normally closed', 'Load terminal connected to COM when idle.']
    };
    if (map[name]) return { title: map[name][0], text: map[name][1] };
  }

  if (type === 'battery' || type === 'aa' || type === 'coin') {
    return name.startsWith('+')
      ? { title: 'Positive terminal (+)', text: 'Current flows out of this terminal.' }
      : { title: 'Negative terminal (-)', text: 'Current returns here; this is the 0 V reference.' };
  }

  return { title: name, text: 'Connection point on this part. Drag from it to start a wire.' };
}
