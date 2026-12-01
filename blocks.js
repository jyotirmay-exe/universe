(() => {
  'use strict';
  const Lab = globalThis.Lab ||= {};
  const families = {
    io: ['Pins', { mode: 'Pin mode', write: 'Digital write', pwm: 'PWM write' }],
    flow: ['Control', { delay: 'Wait', if: 'If / else', repeat: 'Repeat', while: 'While' }],
    data: ['Data', { set: 'Set variable', serial: 'Serial print' }],
    display: ['OLED', { clear: 'Clear display', cursor: 'Set cursor', print: 'Print text' }],
  };
  const ops = Object.fromEntries(Object.entries(families).flatMap(([family, [, group]]) =>
    Object.entries(group).map(([op, title]) => [op, {family, title}])));
  const kinds = { number:'Number', string:'Text', boolean:'Boolean', digital:'Digital read', analog:'Analog read', sensor:'DHT reading', var:'Variable', compare:'Compare / logic', not:'Not' };
  const states = new WeakMap(), clone = x => structuredClone(x);
  const get = (o,path) => path.reduce((v,k) => v[k], o);
  const eq = (a,b) => JSON.stringify(a) === JSON.stringify(b);
  const inside = (a,b) => a.length <= b.length && a.every((k,i) => k === b[i]);
  function move(program, from, to, index) {
    if (inside(from,to)) return false;
    const src = get(program,from.slice(0,-1)), dest = get(program,to), old = from.at(-1);
    if (src === dest && (index === old || index === old + 1)) return false;
    const [item] = src.splice(old,1);
    dest.splice(index - (src === dest && old < index ? 1 : 0),0,item);
    return true;
  }
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function button(text, label, action, cls='') {
    const node = el('button',cls,text); node.type = 'button'; node.title = label;
    node.setAttribute('aria-label',label);
    node.addEventListener('click', action);
    return node;
  }
  function select(label, value, options, oninput) {
    const node = el('select','be-input');
    node.setAttribute('aria-label',label); node.title = label;
    let found = false;
    for (const [v,caption] of options) {
      const option = el('option','',caption); option.value = String(v); node.append(option);
      if (String(value) === option.value) found = true;
    }
    if (!found) { const opt = el('option','',value === '' ? 'Choose…' : 'Invalid value'); opt.value = String(value); node.prepend(opt); }
    node.value = String(value);
    node.addEventListener('change',() => oninput(node.value));
    return node;
  }
  function input(label, value, numeric, save, maxLength=512) {
    const node = el('input','be-input'); node.type = numeric ? 'number' : 'text';
    node.title = label; node.setAttribute('aria-label',label);
    if (numeric) { node.step = 'any'; node.min = '-1000000000'; node.max = '1000000000'; node.required = true; }
    else node.maxLength = maxLength;
    node.value = String(value ?? '');
    node.style.setProperty('--chars', `${Math.min(22,Math.max(4,node.value.length+2))}ch`);
    node.addEventListener('keydown',e => { if (e.key === 'Enter') { e.preventDefault(); node.blur(); } });
    node.addEventListener('change',() => {
      if (!node.checkValidity()) { node.reportValidity(); node.value = String(value); return; }
      save(numeric ? node.valueAsNumber : node.value);
    });
    return node;
  }
  const pairs = xs => xs.map(x => [x,x]);
  function renderBlocks(container, project, onChange) {
    let state = states.get(container);
    if (!state || state.id !== project.id) { state = {id:project.id}; states.set(container,state); }
    if (state.program !== project.program) { state.moving = null; state.menu = null; }
    state.program = project.program;
    const scroll = container.querySelector('.be-scroll')?.scrollTop || 0;
    const active = container.contains(document.activeElement) ? document.activeElement?.dataset.focus : '';
    const chips = project.components || [], gpios = Lab.gpios || [];
    const component = type => chips.find(c => c.type === type)?.id || '';
    const out = gpios.includes(14) ? 14 : gpios[0], read = gpios.includes(27) ? 27 : out;
    const defaultExpr = k => ({
      number:0,string:'Hello!',boolean:true,digital:{op:'digital',pin:read},analog:{op:'analog',pin:34},
      sensor:{op:'sensor',id:component('dht'),field:'temperature'},var:{op:'var',name:'value'},
      compare:{op:'compare',kind:'>',a:{op:'analog',pin:34},b:2048},not:{op:'not',a:{op:'digital',pin:read}}
    })[k];
    const defaultStmt = op => ({
      mode:{op,pin:out,mode:'OUTPUT'},write:{op,pin:out,value:1},pwm:{op,pin:out,value:128},
      delay:{op,ms:500},if:{op,test:defaultExpr('digital'),then:[],else:[]},repeat:{op,count:3,body:[]},while:{op,test:defaultExpr('digital'),body:[]},
      set:{op,name:'value',value:0},serial:{op,value:'Hello!'},clear:{op,id:component('oled')},
      cursor:{op,id:component('oled'),x:0,y:0},print:{op,id:component('oled'),value:'Hello!'}
    })[op];
    function drawAgain() { renderBlocks(container,project,onChange); }
    const root = el('div','be-root'), header = el('div','be-head'), area = el('div','be-scroll');
    const notice = el('span','be-notice'); notice.setAttribute('role','status');
    function commit(edit, focus) {
      const next = clone(project.program);
      if (edit(next) === false) return;
      let n = 0;
      function fits(x, d) {
        if (d > 40 || ++n > 7000) return false;
        return !x || typeof x !== 'object' || Object.values(x).every(v => fits(v,d+1));
      }
      if (!fits(next,0) || Lab.validateProgram({...project,program:next}).some(i => /exceeds|oversized statement list/.test(i.message))) {
        notice.textContent = 'Program limit reached. Remove a block or reduce nesting.'; return;
      }
      state.menu = state.moving = null; state.focus = focus;
      onChange(next);
    }
    const focusId = (path,key) => JSON.stringify(path) + '/' + key;
    function keyed(node,path,key) { node.dataset.focus = focusId(path,key); return node; }
    const change = (path,v,key='edit') => commit(p => { get(p,path.slice(0,-1))[path.at(-1)] = v; },focusId(path,key));
    function gpioField(path,value,pins=gpios) {
      return keyed(select('GPIO pin',value,pins.map(n => [n,`GPIO ${n}`]),v => change(path,Number(v))),path,'edit');
    }
    function deviceField(path,id,type) {
      const opts = chips.filter(c => c.type === type).map(c => [c.id,c.name || type.toUpperCase()]);
      if (!opts.length) opts.push(['',`Add ${type.toUpperCase()} to circuit`]);
      return keyed(select(`${type.toUpperCase()} component`,id,opts,v => change(path,v)),path,'edit');
    }
    function expression(x,path,depth=0,hint='Value') {
      const wrap = el('span','be-expr');
      if (++drawn > 1024) { wrap.textContent = 'Program limit reached'; return wrap; }
      const kind = x === null ? '?' : typeof x === 'object' ? x.op : typeof x;
      wrap.append(keyed(select(`${hint}: expression type`,kind,Object.entries(kinds),k => change(path,defaultExpr(k),'kind')),path,'kind'));
      if (depth > 16) return wrap;
      if (kind === 'number' || kind === 'string') wrap.append(keyed(input(hint,x,kind === 'number',v => change(path,v)),path,'edit'));
      if (kind === 'boolean') wrap.append(keyed(select(hint,x,[[true,'true'],[false,'false']],v => change(path,v === 'true')),path,'edit'));
      if (kind === 'digital' || kind === 'analog') wrap.append(gpioField([...path,'pin'],x.pin,kind === 'analog' ? gpios.filter(n => [0,2,4,12,13,14,15,25,26,27,32,33,34,35,36,39].includes(n)) : gpios));
      if (kind === 'sensor') {
        wrap.append(deviceField([...path,'id'],x.id,'dht'),keyed(select('Sensor field',x.field,pairs(['temperature','humidity']),v => change([...path,'field'],v)),[...path,'field'],'edit'));
      }
      if (kind === 'var') wrap.append(keyed(input('Read variable',x.name,false,v => change([...path,'name'],v),32),[...path,'name'],'edit'));
      if (kind === 'compare' || kind === 'not') wrap.append(expression(x.a,[...path,'a'],depth+1,'Operand'));
      if (kind === 'compare') wrap.append(keyed(select('Operator',x.kind,pairs(['<','>','==','&&','||']),v => change([...path,'kind'],v)),[...path,'kind'],'edit'),expression(x.b,[...path,'b'],depth+1,'Right operand'));
      return wrap;
    }
    function drag(handle, payload) {
      handle.draggable = true;
      handle.addEventListener('dragstart',e => {
        state.drag = payload; e.dataTransfer.effectAllowed = payload.op ? 'copy' : 'move';
        e.dataTransfer.setData('text/plain',payload.op || 'ESP32 block'); root.classList.add('be-drag');
      });
      handle.addEventListener('dragend',() => { state.drag = null; root.classList.remove('be-drag'); root.querySelectorAll('.be-over').forEach(n => n.classList.remove('be-over')); });
    }
    function zone(path,index,last=false) {
      const id = focusId(path,index), opened = state.menu === id;
      const zone = el('div','be-zone' + (last ? ' be-last' : '') + (opened ? ' be-open' : ''));
      function receive(payload) {
        state.drag = null;
        if (payload.from && inside(payload.from,path)) { notice.textContent = 'Choose a position outside this block.'; return; }
        commit(p => payload.op ? get(p,path).splice(index,0,defaultStmt(payload.op)) : move(p,payload.from,path,index), focusId([...path,index],'actions'));
      }
      function open() {
        if (state.moving) { receive({from:state.moving}); return; }
        state.menu = opened ? null : id; state.focus = focusId(path,`add${index}`); drawAgain();
      }
      const b = keyed(button(state.moving ? '↳ Move here' : last ? '+ Add block' : '+', state.moving ? 'Move block here' : 'Insert block here',open,'be-insert'),path,`add${index}`);
      if (state.moving && inside(state.moving,path)) b.disabled = true;
      b.setAttribute('aria-expanded',String(opened)); zone.append(b);
      zone.addEventListener('dragover',e => { if (!state.drag) return; e.preventDefault(); e.stopPropagation(); zone.classList.add('be-over'); });
      zone.addEventListener('dragleave',e => { if (!zone.contains(e.relatedTarget)) zone.classList.remove('be-over'); });
      zone.addEventListener('drop',e => { if (!state.drag) return; e.preventDefault(); e.stopPropagation(); receive(state.drag); });
      if (opened) {
        const palette = el('div','be-palette');
        for (const [family,[title,group]] of Object.entries(families)) {
          const row = el('div','be-choices be-'+family); row.append(el('strong','',title));
          for (const [op,title] of Object.entries(group)) {
            const add = button(title,`Insert ${title}`,() => receive({op}),'be-choice');
            drag(add,{op}); row.append(add);
          }
          palette.append(row);
        }
        zone.append(palette);
      }
      return zone;
    }
    let drawn = 0;
    function stack(xs,path,depth) {
      const list = el('div','be-stack');
      if (!Array.isArray(xs) || depth > 16) { list.append(el('span','be-hint','Invalid block list')); return list; }
      for (let i=0; i<xs.length && drawn<1024; i++) {
        drawn++;
        const s = xs[i] || {}, p = [...path,i], info = Object.hasOwn(ops,s.op) ? ops[s.op] : {family:'data',title:'Unknown block'};
        list.append(zone(path,i));
        const node = el('div','be-block be-'+info.family), line = el('div','be-line');
        const handle = el('span','be-grip','⠿'); handle.title = 'Drag block'; handle.setAttribute('aria-hidden','true'); drag(handle,{from:p});
        line.append(handle,el('b','be-op',info.title));
        if (['mode','write','pwm'].includes(s.op)) line.append(gpioField([...p,'pin'],s.pin,s.op === 'mode' ? gpios : gpios.filter(n => n < 34)));
        if (s.op === 'mode') line.append(keyed(select('Pin mode',s.mode,pairs(['INPUT','OUTPUT','INPUT_PULLUP','INPUT_PULLDOWN']),v => change([...p,'mode'],v)),[...p,'mode'],'edit'));
        if (s.op === 'set') line.append(keyed(input('Set variable name',s.name,false,v => change([...p,'name'],v),32),[...p,'name'],'edit'),el('span','be-word','to'));
        if (info.family === 'display') line.append(deviceField([...p,'id'],s.id,'oled'));
        if (['write','pwm','serial','print','set'].includes(s.op)) line.append(expression(s.value,[...p,'value']));
        if (s.op === 'delay') line.append(expression(s.ms,[...p,'ms'],0,'Delay'),el('span','be-word','ms'));
        if (s.op === 'repeat') line.append(expression(s.count,[...p,'count'],0,'Repeat count'),el('span','be-word','times'));
        if (s.op === 'if' || s.op === 'while') line.append(expression(s.test,[...p,'test'],0,'Condition'));
        if (s.op === 'cursor') for (const k of ['x','y']) line.append(el('span','be-word',k),expression(s[k],[...p,k],0,k));
        const controls = keyed(select(`${info.title}: block actions`,'',[
          ['','•••'],['up','Move up'],['down','Move down'],['move','Move to…'],['dup','Duplicate'],['del','Remove']
        ], action => {
          if (action === 'move') { state.moving = p; state.menu = null; drawAgain(); return; }
          commit(prog => {
            const arr = get(prog,path);
            if (action === 'dup') arr.splice(i+1,0,clone(arr[i]));
            if (action === 'del') arr.splice(i,1);
            if (action === 'up' || action === 'down') return move(prog,p,path,action === 'up' ? i-1 : i+2);
          }, focusId([...path, action === 'up' ? i-1 : action === 'down' || action === 'dup' ? i+1 : Math.max(0, Math.min(i,xs.length-2))],'actions'));
        }),p,'actions');
        controls.classList.add('be-actions'); controls.options[1].disabled = i===0; controls.options[2].disabled = i===xs.length-1;
        line.append(controls); node.append(line);
        if (state.moving && eq(state.moving,p)) node.classList.add('be-moving');
        for (const k of s.op === 'if' ? ['then','else'] : s.op === 'repeat' || s.op === 'while' ? ['body'] : []) {
          const sub = el('div','be-sub'); sub.append(el('span','be-branch',k === 'body' ? 'do' : k),stack(s[k],[...p,k],depth+1)); node.append(sub);
        }
        list.append(node);
      }
      list.append(zone(path,xs.length,true)); return list;
    }
    root.classList.toggle('be-placement',Boolean(state.moving));
    header.append(el('h2','','Block workspace'));
    if (state.moving) header.append(button('Cancel move','Cancel move',() => { state.moving = null; drawAgain(); },'be-cancel'));
    else header.append(el('span','be-header-note','Drag to reorder · changes apply instantly'));
    header.append(notice); root.append(header,area);
    for (const key of ['setup','loop']) {
      const section = el('section','be-track'), tag = el('div','be-track-head');
      tag.append(el('span','be-track-sign',key === 'setup' ? '▷' : '↻'),el('h3','',`${key}()`),el('span','be-hint',key === 'setup' ? 'Runs once on start' : 'Repeats continuously'));
      section.append(tag,stack(project.program?.[key],[key],0)); area.append(section);
    }
    root.addEventListener('keydown',e => {
      if (e.key === 'Escape' && (state.moving || state.menu)) { state.menu = state.moving = null; drawAgain(); }
    });
    container.replaceChildren(root); area.scrollTop = scroll;
    const target = state.focus || active;
    if (target) [...root.querySelectorAll('[data-focus]')].find(n => n.dataset.focus === target)?.focus({preventScroll:true});
    state.focus = null;
  }
  Object.assign(Lab,{renderBlocks});
})();
