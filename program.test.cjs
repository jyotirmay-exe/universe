const test = require('node:test');
const assert = require('node:assert/strict');
require('./model.js');
require('./program.js');
require('./engine.js');
require('./blocks.js');
const {template, validateProgram, generate, renderBlocks} = globalThis.Lab;
const withLoop = (...loop) => ({...template(), components:[Lab.makeComponent('board')], program:{setup:[],loop}});
const errors = p => validateProgram(p).filter(x => x.level === 'error');

test('all wired starter projects generate and reflect the connected device pins',() => {
  assert.throws(() => generate(template('blank')), /exactly one ESP32 board/);
  for (const k of ['blink','button','motion','temperature','smart']) {
    const p = template(k);
    assert.deepEqual(errors(p),[],k);
    assert.match(generate(p),/void setup\(\) \{[\s\S]+void loop\(\) \{/);
  }
  const p = template('temperature'), oled = p.components.find(c => c.type === 'oled');
  for (const w of p.wires) if (w.a.id === oled.id && w.a.pin === 'SDA') w.b.pin = '19';
  oled.props.address = '0x3D';
  const source = generate(p);
  assert.match(source,/Wire.begin\(19, 22\)/);
  assert.match(source,/0x3D, true, false/);
  assert.match(source,/DHT device\d+\(4, DHT11\)/);
  assert.match(source,/readTemperature\(\)/);
  assert.match(source,/readHumidity\(\)/);
  assert.match(source,/\.display\(\)/);
  assert.doesNotMatch(generate(template('blink')), /DHT|Wire\.h|Serial\.begin/);
});

test('nested flow, variable type inference, safe identifiers and quoted UTF-8 literals',() => {
  const read = {op:'var',name:'while'};
  const p = withLoop({op:'set',name:'while',value:'"\\\né'}, {op:'set',name:'second',value:read},
    {op:'repeat',count:3,body:[{op:'if',test:{op:'compare',kind:'==',a:read,b:'ok'},then:[{op:'pwm',pin:14,value:64}],
      else:[{op:'while',test:{op:'not',a:{op:'digital',pin:27}},body:[{op:'serial',value:read}]}]}]});
  const src = generate(p);
  for (const s of ['String v1_while;', 'String v2_second;', 'String("\\"\\\\\\012\\303\\251")','for (long i1', 'while ((!digitalRead(27)))', 'analogWrite(14, 64);','Serial.println(v1_while);']) assert.ok(src.includes(s),s);
  p.program.loop.push({op:'delay',ms:read});
  assert.throws(() => generate(p),/Cannot mix text/);
});

test('invalid programs produce actionable errors rather than unsafe source',() => {
  for (const stmt of [
    {op:'mode',mode:'INPUT_PULLUP',pin:34},{op:'write',pin:39,value:true},{op:'mode',mode:'OUTPUT);',pin:2},
    {op:'delay',ms:NaN},{op:'pwm',pin:200,value:2},{op:'repeat',count:10001,body:[]},
    {op:'if',test:true,then:{}},{op:'serial',value:{op:'analog',pin:21}},
    {op:'serial',value:{op:'sensor',id:'missing',field:'temperature'}},
    {op:'print',id:'fake',value:'hi'},{op:'foo'},{op:'serial',value:{op:'var',name:'never_set'}},
    {op:'set',name:'x;break;',value:1},{op:'serial',value:{op:'compare',kind:');',a:0,b:1}},
    {op:'serial',value:'x'.repeat(513)}, {op:'serial',value:'\0hi'}
  ]) {
    const p = withLoop(stmt); assert.ok(errors(p).length, JSON.stringify(stmt)); assert.throws(() => generate(p));
  }
  const p = template('temperature');
  p.wires = p.wires.filter(w => w.a.pin !== 'DATA');
  assert.throws(() => generate(p),/DATA/);
  assert.ok(errors(null).length);
  const short = template('blink'), board = short.components.find(c => c.type === 'board');
  short.wires.push({id:'unsafe',a:{id:board.id,pin:'14'},b:{id:board.id,pin:'GND'}});
  assert.throws(() => generate(short), /GPIO 14/);
});

test('size, cyclic expressions and array limits fail predictably; constant while warns',() => {
  const x = {op:'not'}; x.a=x;
  assert.throws(() => generate(withLoop({op:'serial',value:x})), /nesting/);
  assert.throws(() => generate(withLoop(...Array(1025).fill({op:'delay',ms:0}))), /oversized/);
  assert.deepEqual(validateProgram(withLoop({op:'while',test:true,body:[]})).map(i => i.level),['warning']);
});

// DOM event harness exercises the public editor contract without external packages.
class Element {
  constructor(tag) {
    this.tag=tag; this.children=[]; this.events={}; this.dataset={}; this.attrs={}; this.className=''; this.textContent=''; this.value='';
    this.style={setProperty(){}};
    this.classList={add: cls => this.className+=' '+cls, remove() {}, toggle() {}};
  }
  setAttribute(k,v) { this.attrs[k]=v; }
  append(...nodes) { this.children.push(...nodes); }
  prepend(...nodes) { this.children.unshift(...nodes); }
  replaceChildren(...nodes) { this.children=nodes; }
  addEventListener(type,fn) { this.events[type]=fn; }
  get options() { return this.children; }
  *all() { yield this; for (const n of this.children) yield* n.all(); }
  contains(n) { return [...this.all()].includes(n); }
  querySelector() { return null; }
  querySelectorAll(s) { return [...this.all()].filter(n => s === '[data-focus]' && n.dataset.focus); }
  focus() {}
}
test('editor inserts nested blocks, configures recursive expressions, moves by keyboard or drop, and preserves input IR',t => {
  globalThis.document={createElement:tag=>new Element(tag),activeElement:null}; t.after(()=>delete globalThis.document);
  const box=new Element('main'), p=withLoop({op:'if',test:true,then:[],else:[]});
  const original=p.program;
  const draw=()=>renderBlocks(box,p,program=>{p.program=program;draw();}); draw();
  const all=()=>[...box.all()];
  const field=(path,key)=>all().find(n=>n.dataset.focus===JSON.stringify(path)+'/'+key);
  const choose=(node,val)=>{node.value=val;node.events.change();};
  const nested=['loop',0,'then'];
  field(nested,'add0').events.click();
  all().find(n=>n.title==='Insert Serial print').events.click();
  assert.equal(p.program.loop[0].then[0].op,'serial'); assert.deepEqual(original.loop[0].then,[]);
  const expr=[...nested,0,'value'];
  choose(field(expr,'kind'),'compare');
  choose(field([...expr,'a'],'kind'),'not');
  assert.equal(p.program.loop[0].then[0].value.a.op,'not');
  choose(field([...nested,0],'actions'),'dup');
  assert.equal(p.program.loop[0].then.length,2);
  choose(field([...nested,1],'actions'),'move');
  field(['setup'],'add0').events.click();
  assert.equal(p.program.setup[0].op,'serial');
  const grip=all().find(n=>n.className==='be-grip');
  grip.events.dragstart({dataTransfer:{setData(){}}});
  const dest=field(['loop',0,'else'],'add0');
  all().find(n=>n.children.includes(dest)).events.drop({preventDefault(){},stopPropagation(){}});
  assert.equal(p.program.setup.length,0); assert.equal(p.program.loop[0].else[0].op,'serial');
  choose(field(['loop',0,'else',0],'actions'),'del');
  assert.deepEqual(p.program.loop[0].else,[]);
});
