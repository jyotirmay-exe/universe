(() => {
  'use strict';
  const Lab = globalThis.Lab ||= {};
  const MAX_NODES = 1024, MAX_DEPTH = 16, MAX_REPEAT = 10000, MAX_DELAY = 86400000;
  const modes = ['INPUT', 'OUTPUT', 'INPUT_PULLUP', 'INPUT_PULLDOWN'];
  const operators = ['<', '>', '==', '&&', '||'];
  const fields = {
    mode:['pin','mode'], write:['pin','value'], pwm:['pin','value'], delay:['ms'],
    if:['test','then','else'], repeat:['count','body'], while:['test','body'],
    set:['name','value'], serial:['value'], clear:['id'], cursor:['id','x','y'], print:['id','value'],
    digital:['pin'], analog:['pin'], sensor:['id','field'], var:['name'], compare:['kind','a','b'], not:['a']
  };
  const record = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  const normalizeMode = s => typeof s === 'string' ? s.toUpperCase() : '';
  const addressOf = c => {
    const raw = c.props?.address ?? 0x3c;
    if (typeof raw !== 'number' && !(typeof raw === 'string' && /^(?:0x[\da-f]{1,2}|\d{1,3})$/i.test(raw))) return NaN;
    return Number(raw);
  };
  function analyze(project) {
    const issues = [], variables = new Map(), assigned = new Set(), devices = new Map(), types = new Map();
    const issue = (at, msg, level = 'error') => {
      if (issues.length < 50) issues.push({level, message: `${at}: ${msg}`});
      else if (level === 'error' && !issues.some(x => x.level === 'error')) issues[49] = {level, message: `${at}: ${msg}`};
    };
    const program = project?.program;
    if (!record(program) || !Array.isArray(project.components) || project.components.length > 512) {
      issue('Program', 'Expected setup, loop and a component list (at most 512 components).');
      return {issues};
    }
    if (Object.keys(program).some(k => k !== 'setup' && k !== 'loop')) issue('Program', 'Only setup and loop are supported.');
    if (!Array.isArray(project.wires) || project.wires.length > 4096) { issue('Circuit', 'Expected a wire list with at most 4096 wires.'); return {issues}; }
    function shape(x, at) {
      if (typeof x.op !== 'string' || !Object.hasOwn(fields,x.op)) return;
      if (Object.keys(x).some(k => k !== 'op' && !fields[x.op].includes(k))) issue(at, 'Unexpected field on block.');
    }
    let nodes = 0, bus, serial = false;
    const count = (at, depth) => {
      if (++nodes > MAX_NODES || depth > MAX_DEPTH) {
        issue(at, `Program exceeds ${MAX_NODES} nodes or ${MAX_DEPTH} nesting levels.`);
        return false;
      }
      return true;
    };
    const parent = key => types.has(key) ? parent(types.get(key)) : key;
    function unify(a, b, at) {
      if (!a || !b) return;
      a = parent(a); b = parent(b);
      if (a === b) return;
      if (a.startsWith('$')) types.set(a, b);
      else if (b.startsWith('$')) types.set(b, a);
      else issue(at, 'Cannot mix text and numeric values here.');
    }
    function variable(name, at) {
      if (typeof name !== 'string' || !/^[a-zA-Z_][a-zA-Z0-9_]{0,31}$/.test(name)) {
        issue(at, 'Use a variable name with 1–32 letters, digits or underscores, starting with a letter or underscore.');
        return;
      }
      if (!variables.has(name)) variables.set(name, `v${variables.size + 1}_${name}`);
      return '$' + name;
    }
    const pin = (n, at, output = false) => {
      if (!Number.isInteger(n) || !Lab.gpios?.includes(n)) issue(at, 'Select an available ESP32 GPIO.');
      else if (output && n >= 34) issue(at, `GPIO ${n} is input-only.`);
    };
    const byId = new Map(project.components.filter(record).map(c => [c.id, c]));
    function device(id, type, at) {
      const c = byId.get(id);
      if (typeof id !== 'string' || !id || !c || c.type !== type) {
        issue(at, `Select a ${type.toUpperCase()} component on the board.`);
        return;
      }
      if (devices.has(id)) return;
      const d = {symbol: `device${devices.size + 1}`, type};
      devices.set(id, d);
      for (const key of type === 'dht' ? ['DATA'] : ['SDA', 'SCL']) {
        try { d[key] = Lab.pinFor(project, id, key); } catch { d[key] = null; }
        if (!Lab.gpios?.includes(d[key]) || d[key] >= 34) issue(at, `Wire ${c.name || type} ${key} to an output-capable GPIO.`);
      }
      if (type === 'oled') {
        d.address = addressOf(c);
        if (!Number.isInteger(d.address) || d.address < 8 || d.address > 119) issue(at, 'Use a valid 7-bit I²C address (0x08–0x77).');
        if (d.SDA === d.SCL) issue(at, 'SDA and SCL require different pins.');
        if (bus && (bus.SDA !== d.SDA || bus.SCL !== d.SCL)) issue(at, 'Wire all displays to the same SDA/SCL bus.');
        if ([...devices.values()].some(other => other !== d && other.type === 'oled' && other.address === d.address)) issue(at, 'Each display on the I²C bus needs a unique address.');
        bus = d;
      }
    }
    function expr(x, at, depth) {
      if (!count(at, depth)) return;
      if (typeof x === 'string') {
        if (x.length > 512 || x.includes('\0')) issue(at, 'Text must be at most 512 characters with no null bytes.');
        return 'text';
      }
      if (typeof x === 'boolean') return 'number';
      if (typeof x === 'number') {
        if (!Number.isFinite(x) || Math.abs(x) > 1e9) issue(at, 'Use a finite number between −1 billion and 1 billion.');
        return 'number';
      }
      if (!record(x)) { issue(at, 'Missing or invalid expression.'); return; }
      shape(x, at);
      switch (x.op) {
        case 'digital': case 'analog':
          pin(x.pin, at);
          if (x.op === 'analog' && ![0,2,4,12,13,14,15,25,26,27,32,33,34,35,36,37,38,39].includes(x.pin)) issue(at, 'Choose an ADC-capable GPIO for analog read.');
          break;
        case 'sensor':
          device(x.id, 'dht', at);
          if (!['temperature','humidity'].includes(x.field)) issue(at, 'Choose temperature or humidity.');
          break;
        case 'var': return variable(x.name, at);
        case 'not': unify(expr(x.a, at + '.a', depth + 1), 'number', at); break;
        case 'compare': {
          if (!operators.includes(x.kind)) issue(at, 'Select a supported comparison operator.');
          const a = expr(x.a, at + '.a', depth + 1), b = expr(x.b, at + '.b', depth + 1);
          unify(a, b, at);
          if (x.kind !== '==') unify(a, 'number', at);
          break;
        }
        default: issue(at, 'Unknown expression operation.');
      }
      return 'number';
    }
    function list(xs, at, depth) {
      if (!Array.isArray(xs) || xs.length > MAX_NODES || depth > MAX_DEPTH) { issue(at, 'Invalid or oversized statement list.'); return; }
      for (let i = 0; i < xs.length; i++) {
        const s = xs[i], loc = `${at}[${i + 1}]`;
        if (!count(loc, depth)) break;
        if (!record(s)) { issue(loc, 'Expected a statement.'); continue; }
        shape(s, loc);
        const value = key => expr(s[key], `${loc}.${key}`, depth + 1);
        const num = (key, min, max) => {
          unify(value(key), 'number', loc);
          if (typeof s[key] === 'number' && (s[key] < min || s[key] > max)) issue(loc, `${key} must be between ${min} and ${max}.`);
        };
        switch (s.op) {
          case 'mode': {
            const mode = normalizeMode(s.mode);
            pin(s.pin, loc, mode === 'OUTPUT');
            if (!modes.includes(mode)) issue(loc, 'Unknown GPIO mode.');
            if (s.pin >= 34 && mode.startsWith('INPUT_PULL')) issue(loc, 'Input-only GPIOs need external pull resistors.');
            break;
          }
          case 'write': case 'pwm': pin(s.pin, loc, true); num('value', 0, s.op === 'write' ? 1 : 255); break;
          case 'delay': num('ms', 0, MAX_DELAY); break;
          case 'if': num('test'); list(s.then, loc + '.then', depth + 1); list(s.else, loc + '.else', depth + 1); break;
          case 'while':
            num('test'); list(s.body, loc + '.body', depth + 1);
            if (s.test === true || typeof s.test === 'number' && s.test) issue(loc, 'This while loop never exits.', 'warning');
            break;
          case 'repeat': num('count', 0, MAX_REPEAT); list(s.body, loc + '.body', depth + 1); break;
          case 'set': { const v = variable(s.name, loc); if (v) assigned.add(s.name); unify(v, value('value'), loc); break; }
          case 'serial': serial = true; value('value'); break;
          case 'clear': case 'cursor': case 'print':
            device(s.id, 'oled', loc);
            if (s.op === 'cursor') { num('x', 0, 127); num('y', 0, 63); }
            if (s.op === 'print') value('value');
            break;
          default: issue(loc, 'Unknown statement operation.');
        }
      }
    }
    list(program.setup, 'setup', 0); list(program.loop, 'loop', 0);
    for (const name of variables.keys()) if (!assigned.has(name)) issue('Variables', `“${name}” is read but never set.`);
    return {issues, variables, devices, bus, serial, type: name => parent('$' + name)};
  }
  const validateProgram = project => analyze(project).issues;
  function generate(project) {
    const a = analyze(project);
    const errors = a.issues.filter(i => i.level === 'error');
    if (errors.length) throw Error(errors.map(i => i.message).join('\n'));
    const circuitErrors = Lab.validate?.(project).filter(i => i.level === 'error') || [];
    if (circuitErrors.length) throw Error(circuitErrors.map(i => i.message).join('\n'));
    const has = type => [...a.devices.values()].some(d => d.type === type);
    const lines = ['// Generated by ESP32 Playground', '#include <Arduino.h>'];
    if (has('dht')) lines.push('#include <DHT.h>');
    if (a.bus) lines.push('#include <Wire.h>', '#include <Adafruit_GFX.h>', '#include <Adafruit_SSD1306.h>');
    lines.push('');
    for (const d of a.devices.values()) lines.push(d.type === 'oled' ? `Adafruit_SSD1306 ${d.symbol}(128, 64, &Wire, -1);` : `DHT ${d.symbol}(${d.DATA}, DHT11);`);
    for (const [k,v] of a.variables) lines.push(a.type(k) === 'text' ? `String ${v};` : `double ${v} = 0;`);
    if (a.devices.size || a.variables.size) lines.push('');
    const escape = s => Array.from(new TextEncoder().encode(s), b =>
      b < 32 || b > 126 || b === 63 ? '\\' + b.toString(8).padStart(3, '0') :
      (b === 34 || b === 92 ? '\\' : '') + String.fromCharCode(b)).join('');
    function expr(x) {
      if (typeof x === 'string') return `String("${escape(x)}")`;
      if (typeof x !== 'object') return String(x);
      switch (x.op) {
        case 'var': return a.variables.get(x.name);
        case 'sensor': return `${a.devices.get(x.id).symbol}.${x.field === 'temperature' ? 'readTemperature' : 'readHumidity'}()`;
        case 'digital': case 'analog': return `${x.op}Read(${x.pin})`;
        case 'not': return `(!${expr(x.a)})`;
        case 'compare': return `(${expr(x.a)} ${x.kind} ${expr(x.b)})`;
      }
    }
    let counter = 0;
    const bounded = (x, max) => typeof x === 'number' ? String(Math.trunc(x)) : `static_cast<long>(fmin(${max}.0, fmax(0.0, static_cast<double>(${expr(x)}))))`;
    function emit(xs, depth) {
      const add = text => lines.push('  '.repeat(depth) + text);
      for (const s of xs) {
        const d = a.devices.get(s.id)?.symbol;
        switch (s.op) {
          case 'mode': add(`pinMode(${s.pin}, ${normalizeMode(s.mode)});`); break;
          case 'write': add(`digitalWrite(${s.pin}, ${typeof s.value === 'boolean' || typeof s.value === 'number' ? (s.value ? 'HIGH' : 'LOW') : `(${expr(s.value)}) ? HIGH : LOW`});`); break;
          case 'pwm': add(`analogWrite(${s.pin}, ${bounded(s.value, 255)});`); break;
          case 'delay': add(`delay(${bounded(s.ms, MAX_DELAY)});`); break;
          case 'if':
            add(`if (${expr(s.test)}) {`); emit(s.then, depth + 1);
            if (s.else.length) { add('} else {'); emit(s.else, depth + 1); } add('}'); break;
          case 'while': add(`while (${expr(s.test)}) {`); emit(s.body, depth + 1); add('  delay(1);'); add('}'); break;
          case 'repeat': {
            const i = ++counter;
            add(`for (long i${i} = 0, n${i} = ${bounded(s.count, MAX_REPEAT)}; i${i} < n${i}; ++i${i}) {`);
            emit(s.body, depth + 1); add('}'); break;
          }
          case 'set': add(`${a.variables.get(s.name)} = ${expr(s.value)};`); break;
          case 'serial': add(`Serial.println(${expr(s.value)});`); break;
          case 'clear': add(`${d}.clearDisplay();`); add(`${d}.display();`); break;
          case 'cursor': add(`${d}.setCursor(${bounded(s.x,127)}, ${bounded(s.y,63)});`); break;
          case 'print': add(`${d}.print(${expr(s.value)});`); add(`${d}.display();`); break;
        }
      }
    }
    lines.push('void setup() {');
    if (a.serial) lines.push('  Serial.begin(115200);');
    if (a.bus) lines.push(`  Wire.begin(${a.bus.SDA}, ${a.bus.SCL});`);
    for (const d of a.devices.values()) {
      if (d.type === 'dht') lines.push(`  ${d.symbol}.begin();`);
      else lines.push(`  if (!${d.symbol}.begin(SSD1306_SWITCHCAPVCC, 0x${d.address.toString(16).toUpperCase()}, true, false)) {`, '    while (true) delay(1000);', '  }', `  ${d.symbol}.clearDisplay();`, `  ${d.symbol}.setTextSize(1);`, `  ${d.symbol}.setTextColor(SSD1306_WHITE);`, `  ${d.symbol}.display();`);
    }
    emit(project.program.setup, 1); lines.push('}', '', 'void loop() {'); emit(project.program.loop, 1); lines.push('}', '');
    return lines.join('\n');
  }
  Object.assign(Lab, {validateProgram, generate});
})();
