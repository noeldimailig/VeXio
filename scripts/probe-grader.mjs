import { runTestCases } from '../server/grader.js';

const code = `void setup() {
  Serial.begin(9600);
  pinMode(13, OUTPUT);
  Serial.println("ready");
}
void loop() {
  digitalWrite(13, HIGH);
  Serial.println("LED ON");
  delay(50);
  digitalWrite(13, LOW);
  Serial.println("LED OFF");
  delay(50);
}`;

const result = await runTestCases({
  code,
  maxScore: 100,
  testCases: [
    { id: 'c', name: 'Compiles', type: 'compile', weight: 1 },
    { id: 's', name: 'Says ready', type: 'serial_contains', expected: 'ready', weight: 1 },
    { id: 't', name: 'Pin 13 toggles', type: 'pin_toggles', pin: 13, minCount: 2, weight: 2 },
    { id: 'x', name: 'Fails', type: 'serial_contains', expected: 'nope', weight: 1 }
  ]
});
console.log(JSON.stringify(result, null, 2));
