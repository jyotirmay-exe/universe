const test=require('node:test');
const assert=require('node:assert/strict');
require('./model.js'); require('./engine.js'); require('./program.js'); require('./storage.js');
test('all starter circuits and program trees survive the JSON round trip',()=>{
  for(const key of ['blank','blink','button','motion','temperature','smart']){
    const p=Lab.template(key);
    assert.deepEqual(Lab.parseProject(JSON.stringify(p)),p);
  }
});
test('reject broken endpoints, nonfinite placement, unknown components and operations',()=>{
  for(const edit of [p=>p.wires[0].a.pin='missing',p=>p.components[0].x=null,p=>p.components[0].type='constructor',p=>p.program.loop.push({op:'unsupported'})]){
    const p=Lab.template('blink');edit(p);
    assert.throws(()=>Lab.parseProject(JSON.stringify(p)));
  }
});
