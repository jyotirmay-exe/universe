const test = require("node:test");
const assert = require("node:assert/strict");
require("./model.js");
require("./engine.js");
const { template, makeComponent, pinFor, validate, Simulator } = globalThis.Lab;
const part = (p, type) => p.components.find(c => c.type === type);
const add = (p, type) => { const c = makeComponent(type, 0, 0); p.components.push(c); return c; };
const wire = (p, a, pin, b, other) => p.wires.push({
  id: `test-wire-${p.wires.length}`, a: { id: a.id, pin: String(pin) }, b: { id: b.id, pin: String(other) }
});

test("blink crosses a resistor, switches on schedule, and resets", () => {
  const p = template("blink"), led = part(p, "led");
  assert.deepEqual(validate(p), []);
  assert.equal(pinFor(p, led.id, "A"), 14);
  const s = Simulator(p);
  assert.equal(s.outputs[led.id], 255);
  assert.equal(s.step(999).outputs[led.id], 255);
  assert.equal(s.step(1).outputs[led.id], 0);
  assert.equal(s.step(1000).outputs[led.id], 255);
  assert.deepEqual(s.logs.filter(l => l.kind === "gpio").map(l => l.time), [0, 1000, 2000]);
  s.reset();
  assert.equal(s.time, 0);
  assert.equal(s.outputs[led.id], 255);
});
test("button closes to ground against an internal pull-up", () => {
  const p = template("button"), b = part(p, "button"), led = part(p, "led"), s = new Simulator(p);
  assert.deepEqual(validate(p), []);
  assert.equal(s.outputs[led.id], 0);
  assert.equal(s.pins[27].value, 1);
  b.props.value = 1;
  assert.equal(s.step(1).outputs[led.id], 255);
  assert.equal(s.step(2500).outputs[led.id], 255);
  b.props.value = 0;
  assert.equal(s.step(1).outputs[led.id], 0);
  s.step(2500);
  assert.deepEqual(s.logs.filter(l=>l.message.startsWith("GPIO 14")).map(l=>l.message),["GPIO 14 → HIGH","GPIO 14 → LOW"]);
});
test("motion pulse expires on the virtual clock", () => {
  const p = template("motion"), sensor = part(p, "pir"), led = part(p, "led");
  assert.deepEqual(validate(p), []);
  sensor.props.until = 100;
  const s = Simulator(p);
  assert.equal(s.outputs[led.id], 255);
  assert.equal(s.step(100).outputs[led.id], 0);
});
test("temperature template reads live DHT data to OLED and serial", () => {
  const p = template("temperature"), sensor = part(p, "dht"), oled = part(p, "oled");
  assert.deepEqual(validate(p), []);
  const s = Simulator(p);
  sensor.props.temperature = -3.2; sensor.props.humidity = 63;
  s.step(1000);
  assert.deepEqual(s.outputs[oled.id], ["Temp C: -3.2", "", "RH %: 63"]);
  assert.ok(s.logs.some(l => l.kind === "serial" && l.time === 1000 && l.message === "-3.2"));
});
test("smart lamp compares light level to the live dial setting", () => {
  const p = template("smart"), dial = part(p, "pot"), light = part(p, "ldr"), led = part(p, "led");
  assert.deepEqual(validate(p), []);
  const s = Simulator(p);
  dial.props.value = 1600; light.props.value = 4095;
  assert.equal(s.step(50).outputs[led.id], 0);
  light.props.value = 900;
  assert.equal(s.step(50).outputs[led.id], 255);
  dial.props.value = 500;
  assert.equal(s.step(50).outputs[led.id], 0);
});
test("breadboard strips are separated by row and trench; rails span all rows", () => {
  const p = template("blink"), board = part(p, "board"), led = part(p, "led"), r = part(p, "resistor"), bread = add(p, "breadboard");
  p.wires = [];
  wire(p, board, 14, bread, "C1"); wire(p, bread, "E1", r, "A");
  wire(p, r, "B", bread, "F1"); wire(p, bread, "J1", led, "A");
  wire(p, led, "K", bread, "-1"); wire(p, bread, "-8", board, "GND");
  wire(p, board, "3V3", bread, "+1");
  assert.deepEqual(validate(p), []);
  assert.equal(pinFor(p, led.id, "A"), 14);
  assert.equal(pinFor(p, bread.id, "E2"), null);
  assert.equal(Simulator(p).outputs[led.id], 255);
  p.wires = p.wires.filter(w => w.b.id !== r.id);
  assert.equal(pinFor(p, bread.id, "F1"), null);
  wire(p, bread, "+8", bread, "-4");
  assert.ok(validate(p).some(x => x.level === "error" && /short/i.test(x.message)));
});
test("invalid GPIO use is caught inside nested statements and expressions", () => {
  const p = template("blank");
  p.program.setup = [{ op: "mode", pin: 34, mode: "OUTPUT" }, { op: "mode", pin: 35, mode: "INPUT_PULLUP" }];
  p.program.loop = [{ op: "if", test: { op: "analog", pin: 23 }, then: [{ op: "pwm", pin: 39, value: 120 }], else: [{ op: "write", pin: 6, value: 1 }] }];
  const messages = validate(p).filter(x => x.level === "error").map(x => x.message).join("\n");
  for (const re of [/34.*input-only/, /35.*pull resistor/, /23.*analog/, /39.*input-only/, /6.*not available/]) assert.match(messages, re);
  const s = Simulator(p);
  assert.equal(s.pins[34].mode, "INPUT");
  assert.equal(s.pins[35].mode, "INPUT");
});
test("shorted output, invalid terminal and missing resistor are reported", () => {
  const p = template("blink"), b = part(p, "board"), led = part(p, "led");
  wire(p, b, 14, led, "A"); wire(p, b, 14, b, "GND"); wire(p, b, 9, led, "K");
  const issues = validate(p);
  assert.ok(issues.some(i => i.level === "error" && /rail/.test(i.message)));
  assert.ok(issues.some(i => i.level === "error" && /terminal/.test(i.message)));
  assert.ok(issues.some(i => /series resistor/.test(i.message)));
});
test("empty while bodies yield and huge steps stay bounded", () => {
  const p = template("blank");
  p.program.setup = [{ op: "while", test: true, body: [] }];
  p.program.loop = [{ op: "serial", value: "unreachable" }];
  const s = Simulator(p).step(1e9);
  assert.equal(s.time, 10000);
  assert.ok(!s.logs.some(l => l.kind === "serial"));
});
test("variables, nested branches and repeats resume after a delay", () => {
  const p = template("blank");
  const get = { op: "var", name: "flag" };
  p.program.setup = [{ op: "set", name: "flag", value: true }, { op: "while", test: get, body: [
    { op: "repeat", count: 2, body: [{ op: "delay", ms: 5 }, { op: "serial", value: "pulse" }] },
    { op: "set", name: "flag", value: false }
  ] }];
  p.program.loop = [{ op: "if", test: get, then: [], else: [{ op: "serial", value: "done" }] }, { op: "delay", ms: 50 }];
  assert.deepEqual(Simulator(p).step(11).logs.filter(x => x.kind === "serial").map(x => [x.time, x.message]), [[5, "pulse"], [10, "pulse"], [10, "done"]]);
});
test("PWM and independent RGB channels retain 8-bit intensity", () => {
  const p = template("blank"), b = add(p, "board"), rgb = add(p, "rgb");
  for (const [channel, pin, duty] of [["R", 14, 127], ["G", 25, 30], ["B", 26, 255]]) {
    wire(p, b, pin, rgb, channel);
    p.program.setup.push({ op: "mode", pin, mode: "OUTPUT" }, { op: "pwm", pin, value: duty });
  }
  wire(p, b, "GND", rgb, "K");
  const s = Simulator(p);
  assert.equal(s.outputs[rgb.id], "rgb(127, 30, 255)");
  assert.deepEqual(s.pins[14], { mode: "OUTPUT", pwm: 127, value: 1 });
});
test("unsafe supply connections include raw VIN and reversed polarity", () => {
  const p = template("blank"), b = add(p, "board"), pir = add(p, "pir");
  wire(p, b, "VIN", b, "32");
  wire(p, b, "GND", pir, "VCC"); wire(p, b, "3V3", pir, "GND");
  const errors = validate(p).filter(x => x.level === "error").map(x => x.message).join("\n");
  assert.match(errors, /32.*VIN/); assert.match(errors, /VCC/); assert.match(errors, /ground/i);
});
test("a series resistor works on the cathode as well as the anode", () => {
  const p = template("blink"), b = part(p, "board"), led = part(p, "led"), r = part(p, "resistor");
  p.wires = [];
  wire(p, b, 14, led, "A"); wire(p, led, "K", r, "A"); wire(p, r, "B", b, "GND");
  assert.deepEqual(validate(p), []);
  const s = Simulator(p);
  assert.equal(s.outputs[led.id], 255);
  assert.equal(s.step(1000).outputs[led.id], 0);
});
