(() => {
  const { defs, gpios } = globalThis.Lab;
  const adc = new Set([0, 2, 4, 12, 13, 14, 15, 25, 26, 27, 32, 33, 34, 35, 36, 39]);
  const n = value => Number.isFinite(Number(value)) ? Number(value) : 0;
  const clamp = (v, max) => Math.min(max, Math.max(0, Math.trunc(n(v))));
  const list = a => Array.isArray(a) ? a : [];
  const lookup = (o, k) => Object.hasOwn(o, k) ? o[k] : undefined;
  const terminal = (id, pin) => JSON.stringify([id, String(pin)]);
  function groups() {
    const parents = new Map();
    const root = key => {
      if (!parents.has(key)) parents.set(key, key);
      let r = key;
      while (r !== parents.get(r)) r = parents.get(r);
      while (key !== r) {
        const next = parents.get(key); parents.set(key, r); key = next;
      }
      return r;
    };
    return { root, join(a, b) { parents.set(root(a), root(b)); } };
  }
  function circuit(p = {}) {
    const issues = [], parts = new Map(), copper = groups(), signal = groups();
    const warn = (level, message) => issues.push({ level, message });
    const join = (a, b) => { copper.join(a, b); signal.join(a, b); };
    for (const c of list(p?.components)) {
      if (!c?.id || !lookup(defs, c.type) || parts.has(c.id)) { warn("error", "Unknown component or duplicate/missing component ID."); continue; }
      parts.set(c.id, c);
      if (c.type === "resistor") signal.join(terminal(c.id, "A"), terminal(c.id, "B"));
      if (c.type === "breadboard") {
        const strips = new Map();
        for (const pin of defs.breadboard.pins) {
          const strip = /^[+-]/.test(pin) ? pin[0] : `${pin.slice(1)}-${pin[0] <= "E" ? "L" : "R"}`;
          if (strips.has(strip)) join(terminal(c.id, pin), strips.get(strip));
          else strips.set(strip, terminal(c.id, pin));
        }
      }
    }
    const valid = e => defs[parts.get(e?.id)?.type]?.pins.includes(String(e?.pin));
    for (const w of list(p?.wires)) {
      if (!valid(w?.a) || !valid(w?.b)) { warn("error", "Wire has a missing component or invalid terminal."); continue; }
      const a = terminal(w.a.id, w.a.pin), b = terminal(w.b.id, w.b.pin);
      if (a === b) warn("warning", "Wire connects a terminal to itself.");
      join(a, b);
    }
    const boards = [...parts.values()].filter(c => c.type === "board");
    if (boards.length !== 1) warn("error", "Use exactly one ESP32 board.");
    const board = boards[0], gpioNets = new Map(), gpioCopper = new Map();
    const gpio = (id, pin) => {
      if (!valid({ id, pin })) return null;
      const net = gpioNets.get(signal.root(terminal(id, pin)));
      return net?.length === 1 ? net[0] : null;
    };
    const at = (id, pin, supply) => board && copper.root(terminal(id, pin)) === copper.root(terminal(board.id, supply));
    const through = (id, pin, supply) => board && signal.root(terminal(id, pin)) === signal.root(terminal(board.id, supply));
    if (board) {
      for (const pin of gpios) {
        const t = terminal(board.id, pin);
        for (const [g, table] of [[signal, gpioNets], [copper, gpioCopper]]) {
          const r = g.root(t);
          if (!table.has(r)) table.set(r, []);
          table.get(r).push(pin);
        }
      }
      if (at(board.id, "GND", "3V3")) warn("error", "Short circuit: 3V3 and GND are directly connected.");
      for (const rail of ["3V3", "GND"]) if (at(board.id, "VIN", rail)) warn("error", `Unsafe power wiring: VIN is shorted to ${rail}.`);
      for (const pin of gpios) if (through(board.id, pin, "VIN")) warn("error", `Unsafe voltage: GPIO ${pin} is connected to VIN. Use 3V3 logic.`);
      for (const net of gpioCopper.values()) if (net.length > 1) warn("warning", `GPIO ${net.join(", ")} are directly connected.`);
    }
    const isPowered = c => at(c.id, "VCC", "3V3") && at(c.id, "GND", "GND");
    return { issues, parts, gpio, at, through, isPowered, board, copper, gpioCopper };
  }
  function pinFor(project, id, pin) { return circuit(project).gpio(id, pin); }
  function validate(p) {
    const c = circuit(p), { issues } = c;
    const add = (level, message) => { if (!issues.some(i => i.message === message)) issues.push({ level, message }); };
    const driven = new Set(), sources = new Map();
    const stack = [...list(p?.program?.setup), ...list(p?.program?.loop)], seen = new Set();
    while (stack.length) {
      const s = stack.pop();
      if (!s || typeof s !== "object" || seen.has(s)) continue;
      seen.add(s);
      if (["mode", "digital", "analog", "write", "pwm"].includes(s.op)) {
        const pin = Number(s.pin), mode = String(s.mode).toUpperCase();
        if (s.pin == null || s.pin === "" || !gpios.includes(pin)) add("error", `GPIO ${s.pin} is not available on this ESP32.`);
        else {
          if (s.op === "write" || s.op === "pwm" || (s.op === "mode" && mode === "OUTPUT")) {
            driven.add(pin);
            if (pin >= 34) add("error", `GPIO ${pin} is input-only.`);
          }
          if (pin >= 34 && s.op === "mode" && ["INPUT_PULLUP", "INPUT_PULLDOWN"].includes(mode)) add("error", `GPIO ${pin} has no internal pull resistor.`);
          if (s.op === "analog" && !adc.has(pin)) add("error", `GPIO ${pin} does not support analog input.`);
        }
      }
      for (const k of ["test", "value", "ms", "count", "a", "b", "x", "y"]) if (s[k] && typeof s[k] === "object") stack.push(s[k]);
      for (const k of ["then", "else", "body"]) for (const item of list(s[k])) stack.push(item);
    }
    if (c.board) for (const pin of driven)
      if (c.at(c.board.id, pin, "GND") || c.at(c.board.id, pin, "3V3")) add("error", `Output GPIO ${pin} is wired directly to a power rail.`);
    for (const pins of c.gpioCopper.values()) if (pins.filter(pin => driven.has(pin)).length > 1)
      add("error", `Output contention: multiple output GPIOs are directly connected (${pins.join(", ")}).`);
    for (const part of c.parts.values()) {
      const pins = defs[part.type].pins;
      if (["pot", "ldr", "pir"].includes(part.type)) {
        const gpio = c.gpio(part.id, "SIG");
        if (gpio != null && (driven.has(gpio) || sources.has(gpio))) add("error", `GPIO ${gpio} has conflicting outputs. Give each sensor signal its own input pin.`);
        if (gpio != null) sources.set(gpio, part.id);
      }
      if (part.type === "resistor" && n(part.props?.resistance ?? 220) <= 0) add("error", `${part.name || "Resistor"}: resistance must be positive.`);
      if (part.type === "board" || part.type === "breadboard" || part.type === "resistor") continue;
      const label = part.name || defs[part.type].name;
      if (pins.includes("VCC") && c.gpioCopper.has(c.copper.root(terminal(part.id, "VCC")))) add("error", `${label}: do not power VCC from a GPIO; use 3V3.`);
      if (pins.includes("VCC") && (c.at(part.id, "VCC", "GND") || c.at(part.id, "VCC", "VIN"))) add("error", `${label}: VCC is connected to the wrong rail; use 3V3.`);
      if (pins.includes("VCC") && !c.at(part.id, "VCC", "3V3")) add("error", `${label}: connect VCC to 3V3.`);
      const ground = pins.includes("K") ? "K" : "GND";
      if (ground === "GND" && (c.at(part.id, ground, "3V3") || c.at(part.id, ground, "VIN"))) add("error", `${label}: ground is wired to a positive supply.`);
      const diode = ["led", "rgb"].includes(part.type);
      if (!(diode ? c.through(part.id, ground, "GND") || c.gpio(part.id, ground) != null : c.at(part.id, ground, "GND"))) add("error", `${label}: connect ${ground} to ground.`);
      for (const pin of pins.filter(p => !["VCC", "GND", "K"].includes(p))) {
        const g = c.gpio(part.id, pin);
        if (g == null && !(diode && c.through(part.id, pin, "3V3"))) add("error", `${label}: ${pin} needs a connection to one GPIO.`);
        else if (diode && (c.gpioCopper.has(c.copper.root(terminal(part.id, pin))) || c.at(part.id, pin, "3V3")) && (c.at(part.id, "K", "GND") || c.gpioCopper.has(c.copper.root(terminal(part.id, "K"))))) add("warning", `${label}: add a series resistor on ${pin}.`);
        else if (["oled", "dht", "led", "rgb", "relay", "buzzer"].includes(part.type) && g >= 34) add("error", `${label}: ${pin} cannot be driven from input-only GPIO ${g}.`);
        else if (["pot", "ldr"].includes(part.type) && !adc.has(g)) add("warning", `${label}: SIG needs an analog-capable GPIO.`);
      }
    }
    if (typeof Lab.validateProgram === "function") for (const i of Lab.validateProgram(p) || []) add(i.level, i.message);
    return issues;
  }
  class Runtime {
    constructor(project) { this.project = project; this.reset(); }
    reset() {
      this.c = circuit(this.project); this.time = 0; this.next = 0; this.logs = [];
      this.pins = Object.create(null);
      for (const p of gpios) this.pins[p] = { mode: "INPUT", value: 0, pwm: 0 };
      this.outputs = Object.create(null); this.vars = Object.create(null);
      this.sources = new Map(); this.devices = new Map(); this.displays = new Map();
      for (const part of this.c.parts.values()) {
        const net = Object.fromEntries(defs[part.type].pins.map(p => [p, this.c.gpio(part.id, p)]));
        const supplies = Object.fromEntries(defs[part.type].pins.flatMap(pin =>
          this.c.through(part.id, pin, "GND") ? [[pin, 0]] : this.c.through(part.id, pin, "3V3") ? [[pin, 255]] : []));
        const device = { part, net, supplies, powered: this.c.isPowered(part) };
        this.devices.set(part.id, device);
        if (["button", "switch", "pot", "pir", "ldr"].includes(part.type) && net.SIG != null && (device.powered || (["button", "switch"].includes(part.type) && this.c.at(part.id, "GND", "GND")))) {
          if (!this.sources.has(net.SIG)) this.sources.set(net.SIG, []);
          this.sources.get(net.SIG).push(part);
        }
        if (part.type === "oled") {
          this.outputs[part.id] = []; this.displays.set(part.id, { x: 0, y: 0, ok: device.powered && net.SDA != null && net.SCL != null && net.SDA !== net.SCL && net.SDA < 34 && net.SCL < 34 });
        }
      }
      this.rails = Object.fromEntries(gpios.flatMap(p => this.c.board && (this.c.at(this.c.board.id, p, "3V3") || this.c.at(this.c.board.id, p, "GND"))
        ? [[p, this.c.at(this.c.board.id, p, "3V3") ? 4095 : 0]] : []));
      this.runner = this.run(); this.log("system", "Simulation reset"); this.step(0);
      return this;
    }
    log(kind, message) {
      this.logs.push({ time: this.time, message: String(message).slice(0, 1024), kind });
      if (this.logs.length > 1024) this.logs.splice(0, 128);
    }
    read(pin, analog = false) {
      const p = this.pins[pin];
      if (!p || (analog && !adc.has(Number(pin)))) return 0;
      let raw = this.rails[pin];
      if (raw === undefined && p.mode === "OUTPUT") {
        if (!analog) return p.value;
        raw = Math.round(p.pwm * 4095 / 255);
      }
      if (raw === undefined) for (const s of this.sources.get(Number(pin)) || []) {
        if (s.type === "button" || s.type === "switch") { if (n(s.props?.value)) { raw = 0; break; } }
        else if (s.type === "pir") raw = n(s.props?.until) > this.time ? 4095 : 0;
        else raw = clamp(s.props?.value, 4095);
      }
      raw ??= p.mode === "INPUT_PULLUP" ? 4095 : 0;
      return analog ? raw : Number(raw >= 2048);
    }
    expr(e, depth = 0) {
      if (e == null || depth > 64) return 0;
      if (typeof e !== "object") return e;
      const sub = v => this.expr(v, depth + 1);
      switch (e.op) {
        case "digital": return this.read(e.pin);
        case "analog": return this.read(e.pin, true);
        case "var": return this.vars[e.name] ?? 0;
        case "not": return !sub(e.a);
        case "sensor": {
          const d = this.devices.get(e.id);
          return d?.part.type === "dht" && d.powered && d.net.DATA != null && ["temperature", "humidity"].includes(e.field) ? n(d.part.props?.[e.field]) : 0;
        }
        case "compare": {
          const a = sub(e.a);
          if (e.kind === "&&") return Boolean(a && sub(e.b));
          if (e.kind === "||") return Boolean(a || sub(e.b));
          const b = sub(e.b);
          if (e.kind === "==") return a == b;
          if (e.kind === ">") return a > b;
          if (e.kind === "<") return a < b;
          return false;
        }
        default: return 0;
      }
    }
    drive(pin, duty) {
      const p = this.pins[pin];
      if (!p || p.mode !== "OUTPUT" || Number(pin) >= 34) return;
      if (p.pwm !== duty) this.log("gpio", `GPIO ${pin} → ${duty === 255 ? "HIGH" : duty === 0 ? "LOW" : `PWM ${duty}`}`);
      p.pwm = duty; p.value = Number(duty > 0);
    }
    text(id, text) {
      const pos = this.displays.get(id);
      if (!pos?.ok) return;
      const lines = this.outputs[id];
      for (const char of String(text).slice(0, 1024)) {
        if (char === "\n") { pos.x = 0; pos.y++; continue; }
        if (pos.x >= 21) { pos.x = 0; pos.y++; }
        if (pos.y >= 8) break;
        while (lines.length <= pos.y) lines.push("");
        const line = lines[pos.y].padEnd(pos.x, " ");
        lines[pos.y] = line.slice(0, pos.x) + char + line.slice(pos.x + 1); pos.x++;
      }
    }
    *block(body, depth = 0) {
      if (depth > 64) return;
      for (const s of list(body)) {
        yield 0;
        if (!s || typeof s !== "object") continue;
        switch (s.op) {
          case "mode": {
            const p = this.pins[s.pin], mode = String(s.mode).toUpperCase();
            if (p && ["INPUT", "OUTPUT", "INPUT_PULLUP", "INPUT_PULLDOWN"].includes(mode) && (Number(s.pin) < 34 || mode === "INPUT")) {
              p.mode = mode;
              if (mode !== "OUTPUT") { p.pwm = 0; this.sample(s.pin); }
              else p.value = Number(p.pwm > 0);
            }
            break;
          }
          case "write": this.drive(s.pin, this.expr(s.value) ? 255 : 0); break;
          case "pwm":
            if (this.pins[s.pin] && Number(s.pin) < 34) this.pins[s.pin].mode = "OUTPUT";
            this.drive(s.pin, clamp(this.expr(s.value), 255)); break;
          case "delay": yield Math.max(1, clamp(this.expr(s.ms), 86400000)); break;
          case "set": this.vars[s.name] = this.expr(s.value); break;
          case "serial": this.log("serial", this.expr(s.value)); break;
          case "clear": if (this.displays.get(s.id)?.ok) { this.outputs[s.id] = []; Object.assign(this.displays.get(s.id), { x: 0, y: 0 }); } break;
          case "cursor": {
            const p = this.displays.get(s.id);
            if (p) { p.x = Math.floor(clamp(this.expr(s.x), 127) / 6); p.y = Math.floor(clamp(this.expr(s.y), 63) / 8); }
            break;
          }
          case "print": this.text(s.id, this.expr(s.value)); break;
          case "if": yield* this.block(this.expr(s.test) ? s.then : s.else, depth + 1); break;
          case "repeat": {
            const count = clamp(this.expr(s.count), 10000);
            for (let i = 0; i < count; i++) { yield 0; yield* this.block(s.body, depth + 1); }
            break;
          }
          case "while": while (this.expr(s.test)) { yield 0; yield* this.block(s.body, depth + 1); } break;
        }
      }
    }
    *run() {
      yield* this.block(this.project?.program?.setup);
      for (;;) {
        const start = this.time;
        yield* this.block(this.project?.program?.loop);
        if (this.time === start) yield 1;
      }
    }
    sample(pin) {
      const p = this.pins[pin];
      if (p.mode === "OUTPUT") return;
      const value = this.read(pin);
      if (p.value !== value) this.log("gpio", `GPIO ${pin} → ${value ? "HIGH" : "LOW"}`);
      p.value = value;
    }
    step(ms = 1) {
      const end = this.time + clamp(ms, 10000);
      const expiries = [];
      for (const [pin, sources] of this.sources) {
        this.sample(pin);
        for (const s of sources) if (s.type === "pir" && s.props?.until > this.time && s.props.until <= end) {
          expiries.push({ time: Math.ceil(s.props.until), pin });
        }
      }
      expiries.sort((a, b) => b.time - a.time);
      while (this.next <= end || expiries.length) {
        const event = expiries.at(-1);
        if (event && event.time <= this.next) {
          this.time = event.time; this.sample(event.pin); expiries.pop(); continue;
        }
        this.time = this.next;
        let wait = 0;
        // Even a delay-free while loop relinquishes control after a bounded burst.
        for (let i = 0; i < 64 && !wait; i++) wait = this.runner.next().value;
        this.next += wait || 1;
      }
      this.time = end;
      for (const pin of gpios) this.sample(pin);
      for (const { part, net, supplies, powered } of this.devices.values()) {
        const duty = p => supplies[p] ?? (this.pins[net[p]]?.mode === "OUTPUT" ? this.pins[net[p]].pwm : null);
        const light = p => Math.max(0, (duty(p) ?? 0) - (duty("K") ?? 255));
        if (part.type === "led") this.outputs[part.id] = light("A");
        else if (part.type === "rgb") this.outputs[part.id] = `rgb(${["R", "G", "B"].map(light).join(", ")})`;
        else if (part.type === "relay" || part.type === "buzzer") this.outputs[part.id] = powered ? duty("SIG") ?? 0 : 0;
      }
      return this;
    }
  }
  function Simulator(project) { return new Runtime(project); }
  Simulator.prototype = Runtime.prototype;
  Object.assign(globalThis.Lab ||= {}, { validate, pinFor, Simulator });
})();
