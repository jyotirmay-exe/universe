const test=require('node:test');
const assert=require('node:assert/strict');
globalThis.localStorage={getItem:()=>null,setItem(){}};
require('../js/storage.js');
require('../js/engine.js');
require('../js/architecture.js');
require('../js/city.js');
const {engine:E, architecture:A, CityView}=globalThis.FS;

test('every catalogue footprint has elevated, pickable architecture with finite preview bounds',()=>{
  for(const d of E.DESIGNS)for(const [w,h] of d.fp){
    const m=A.model({design:d.key,w,h,rarity:d.rar,seed:42});
    const [l,t,r,b]=m.bounds;
    assert.ok(t<0&&b>0&&l<0&&r>0,d.name);
    for(const f of m.faces)for(const [x,y] of f.pts)assert.ok(x>=l&&x<=r&&y>=t&&y<=b,d.name);
    assert.ok(m.solids.length>=3,d.name);
  }
});

test('roof/facade picking respects camera translation, zoom and foreground occlusion',()=>{
  const cv=Object.create(CityView.prototype);
  Object.assign(cv,{cam:{x:12,y:35,z:1.75},W:640,H:410,o:{interactive:true}});
  const b={design:'prism',w:2,h:2,rarity:'rare',seed:42},m=A.model(b),[x,y]=A.project(-2,4);
  const roof=m.solids.at(-1),center=roof.reduce(([x,y],p)=>[x+p[0]/roof.length,y+p[1]/roof.length],[0,0]);
  cv.hits=[{x,y,b:{id:'occluded'},sprite:m},{x,y,b,sprite:m}];
  assert.equal(cv.hit((x+center[0]-12)*1.75+320,(y+center[1]-35)*1.75+cv.anchor()),b);
  assert.equal(cv.hit(-900,-900),null);
});
