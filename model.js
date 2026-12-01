(() => {
  const gpios = [0, 1, 2, 3, 4, 5, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23, 25, 26, 27, 32, 33, 34, 35, 36, 39];
  const boardPins = [...gpios.map(String), "3V3", "GND", "VIN"];
  const breadPins = Array.from({ length: 8 }, (_, i) =>
    [..."ABCDEFGHIJ+-"].map(letter => `${letter}${i + 1}`)).flat();
  const def = (name, category, description, pins, defaults = {}) => ({ name, category, description, pins, defaults });
  const defs = {
    board: def("ESP32 DevKit", "Boards", "Classic ESP32 with 3.3 V logic. GPIO 34–39 are input-only.", boardPins),
    breadboard: def("Breadboard", "Prototyping", "A–E and F–J form separate strips at each row number. + and − form two continuous rails.", breadPins),
    resistor: def("Resistor", "Passive", "Series resistance, in ohms.", ["A", "B"], { resistance: 220 }),
    led: def("LED", "Outputs", "Connect anode A through a resistor and cathode K to ground.", ["A", "K"], { color: "#ff524d" }),
    rgb: def("RGB LED", "Outputs", "Common-cathode LED with independent red, green and blue channels.", ["R", "G", "B", "K"]),
    buzzer: def("Buzzer", "Outputs", "Powered module controlled by a digital signal.", ["VCC", "SIG", "GND"]),
    relay: def("Relay", "Outputs", "Active-high relay module.", ["VCC", "SIG", "GND"]),
    button: def("Pushbutton", "Inputs", "Run the simulation, then press and hold to connect SIG to ground. Release to open the switch. Use INPUT_PULLUP on the input pin.", ["SIG", "GND"], { value: 0 }),
    switch: def("Slide switch", "Inputs", "Close to connect SIG to ground; use INPUT_PULLUP.", ["SIG", "GND"], { value: 0 }),
    pot: def("Potentiometer", "Inputs", "Analog dial with a 12-bit reading.", ["VCC", "SIG", "GND"], { value: 2048 }),
    dht: def("DHT11", "Sensors", "Temperature and relative humidity sensor.", ["VCC", "DATA", "GND"], { temperature: 24, humidity: 48 }),
    pir: def("Motion sensor", "Sensors", "Signal goes high while motion is present.", ["VCC", "SIG", "GND"], { until: 0 }),
    ldr: def("Light sensor", "Sensors", "Analog light level, from 0 to 4095.", ["VCC", "SIG", "GND"], { value: 2048 }),
    oled: def("OLED display", "Outputs", "128 × 64 I²C text display; use GPIO 21/22 for SDA/SCL.", ["VCC", "GND", "SDA", "SCL"])
  };
  let sequence = 0;
  const uid = type => globalThis.crypto?.randomUUID?.() || `${type}-${Date.now().toString(36)}-${++sequence}`;
  function makeComponent(type, x = 0, y = 0) {
    if (!Object.hasOwn(defs, type)) throw new Error(`Unknown component: ${type}`);
    return { id: uid(type), type, name: defs[type].name, x, y, rotation: 0, props: { ...defs[type].defaults } };
  }
  function template(key = "blank") {
    const titles = { blank: "Untitled project", blink: "LED Blink", button: "Button Controlled LED", motion: "Motion Activated Light", temperature: "Temperature Monitor", smart: "Smart Light Controller" };
    if (!Object.hasOwn(titles, key)) throw new Error(`Unknown template: ${key}`);
    const project = { id: uid("project"), name: titles[key], version: 1, components: [], wires: [], program: { setup: [], loop: [] }, metadata: {} };
    const add = (type, x, y) => {
      const c = makeComponent(type, x, y);
      project.components.push(c);
      return c.id;
    };
    if (key === "blank") return project;
    const board = add("board", 295, 205);
    const wire = (id, pin, otherId, otherPin) => project.wires.push({
      id: uid("wire"), a: { id, pin: String(pin) }, b: { id: otherId, pin: String(otherPin) }
    });
    const attach = (id, pin, gpio) => wire(id, pin, board, gpio);
    const power = id => { attach(id, "VCC", "3V3"); attach(id, "GND", "GND"); };
    const mode = (pin, mode) => ({ op: "mode", pin, mode });
    const write = (pin, value) => ({ op: "write", pin, value });
    const delay = ms => ({ op: "delay", ms });
    const digital = pin => ({ op: "digital", pin });
    const addLED = pin => {
      const r = add("resistor", 475, 135), led = add("led", 605, 205);
      attach(r, "A", pin); wire(r, "B", led, "A"); attach(led, "K", "GND");
    };
    const { setup, loop } = project.program;
    if (key === "blink" || key === "button") {
      addLED(14); setup.push(mode(14, "OUTPUT"));
      if (key === "blink") loop.push(write(14, 1), delay(1000), write(14, 0), delay(1000));
      else {
        const button = add("button", 480, 320);
        attach(button, "SIG", 27); attach(button, "GND", "GND");
        setup.push(mode(27, "INPUT_PULLUP"));
        loop.push(write(14, { op: "not", a: digital(27) }));
      }
    } else if (key === "motion") {
      addLED(14);
      const pir = add("pir", 475, 310);
      power(pir); attach(pir, "SIG", 27);
      setup.push(mode(27, "INPUT"), mode(14, "OUTPUT"));
      loop.push(write(14, digital(27)), delay(50));
    } else if (key === "temperature") {
      const dht = add("dht", 480, 135), oled = add("oled", 580, 280);
      power(dht); power(oled); attach(dht, "DATA", 4); attach(oled, "SDA", 21); attach(oled, "SCL", 22);
      const reading = field => ({ op: "sensor", id: dht, field });
      loop.push({ op: "clear", id: oled }, { op: "cursor", id: oled, x: 0, y: 0 },
        { op: "print", id: oled, value: "Temp C: " }, { op: "print", id: oled, value: reading("temperature") },
        { op: "cursor", id: oled, x: 0, y: 16 }, { op: "print", id: oled, value: "RH %: " },
        { op: "print", id: oled, value: reading("humidity") }, { op: "serial", value: reading("temperature") }, delay(1000));
    } else if (key === "smart") {
      addLED(14);
      const pot = add("pot", 475, 320), ldr = add("ldr", 615, 320);
      power(pot); power(ldr); attach(ldr, "SIG", 34); attach(pot, "SIG", 35);
      setup.push(mode(34, "INPUT"), mode(35, "INPUT"), mode(14, "OUTPUT"));
      loop.push(write(14, { op: "compare", kind: "<", a: { op: "analog", pin: 34 }, b: { op: "analog", pin: 35 } }), delay(50));
    }
    return project;
  }
  Object.assign(globalThis.Lab ||= {}, { defs, gpios, makeComponent, template });
})();
