(() => {
  const {defs}=Lab;
  const record=o=>o && typeof o==='object' && !Array.isArray(o);
  const text=(s,n)=>typeof s==='string' && s.length>0 && s.length<=n;
  const finite=n=>Number.isFinite(n) && Math.abs(n)<=100000;
  function parseProject(json) {
    if(typeof json!=='string'||json.length>1_000_000) throw Error('Project exceeds the 1 MB import limit.');
    const p=JSON.parse(json,(key,value)=>{
      if(['__proto__','prototype','constructor'].includes(key)) throw Error('Invalid project property.');
      return value;
    });
    if(!record(p)||p.version!==1||!text(p.id,100)||!text(p.name,100)||!record(p.metadata)||!Array.isArray(p.components)||p.components.length>128||!Array.isArray(p.wires)||p.wires.length>512||!record(p.program)) throw Error('Expected an ESP32 Playground version 1 project.');
    const ids=new Map();
    for(const c of p.components){
      if(!record(c)||!text(c.id,100)||ids.has(c.id)||!Object.hasOwn(defs,c.type)||!text(c.name,100)||![c.x,c.y,c.rotation].every(finite)||!record(c.props)) throw Error('A component has invalid placement, properties or identity.');
      for(const [k,v] of Object.entries(c.props)){
        if(!['number','string','boolean'].includes(typeof v)||typeof v==='number'&&!Number.isFinite(v)||typeof v==='string'&&v.length>100)throw Error('Invalid component property.');
        if(k==='color'&&!/^#[a-f\d]{6}$/i.test(v))throw Error('LED color must be a six-digit hex color.');
      }
      for(const [k,v] of Object.entries(defs[c.type].defaults))if(typeof c.props[k]!==typeof v)throw Error(`${c.name} needs a valid ${k} property.`);
      ids.set(c.id,c);
    }
    const wires=new Set();
    for(const w of p.wires){
      if(!record(w)||!text(w.id,100)||wires.has(w.id))throw Error('Invalid wire identity.');
      for(const e of [w.a,w.b])if(!record(e)||!ids.has(e.id)||!defs[ids.get(e.id).type].pins.includes(e.pin))throw Error('A wire points to a missing terminal.');
      wires.add(w.id);
    }
    const bad=Lab.validateProgram(p).find(i=>i.level==='error');
    if(bad)throw Error(bad.message);
    return p;
  }
  let connection;
  function open(){
    return connection ||= new Promise((ok,no)=>{
      const req=indexedDB.open('esp32-playground-local',1);
      req.onupgradeneeded=()=>{req.result.createObjectStore('projects',{keyPath:'id'});req.result.createObjectStore('prefs')};
      req.onerror=()=>no(req.error);req.onblocked=()=>no(Error('Close other Playground tabs to finish opening storage.'));
      req.onsuccess=()=>ok(req.result);
    });
  }
  async function operation(table,mode,fn){
    const db=await open();
    return new Promise((ok,no)=>{const tx=db.transaction(table,mode),r=fn(tx.objectStore(table));tx.oncomplete=()=>ok(r.result);tx.onabort=()=>no(tx.error||Error('Storage transaction aborted'));tx.onerror=()=>no(tx.error)});
  }
  const store={list:()=>operation('projects','readonly',s=>s.getAll()),save:p=>operation('projects','readwrite',s=>s.put(p)),delete:id=>operation('projects','readwrite',s=>s.delete(id)),get:k=>operation('prefs','readonly',s=>s.get(k)),pref:(k,v)=>operation('prefs','readwrite',s=>s.put(v,k))};
  function download(name,content,type){const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
  Object.assign(Lab,{store,parseProject,download});
})();
