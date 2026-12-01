const test = require('node:test');
const assert = require('node:assert/strict');
require('./model.js');
require('./engine.js');
require('./artwork.js');
require('./workspace.js');

function renderLamp(project, outputs) {
  const ws = Object.assign(Object.create(Lab.Workspace.prototype), {
    host: { clientWidth: 800, clientHeight: 450, dataset: {}, querySelector: () => ({style:{}}) },
    svg: {}, cb: {}, mode:'3d', yaw:.35, tilt:1.04, project, outputs
  });
  ws.frame(false);
  ws.draw();
  const paint = ws.svg.innerHTML.match(/<radialGradient id="lw-lamp-D1"[^>]*>([\s\S]*?)<\/radialGradient>/)[1];
  return {paint, glow:ws.svg.innerHTML.includes('fill="url(#lw-lamp-D1-spill)"')};
}

test('the 3D lens itself changes while the simulated switch is held and goes dark on release', () => {
  const project = Lab.template('button');
  const button = project.components.find(c=>c.type==='button');
  const sim = Lab.Simulator(project);
  const off = renderLamp(project,sim.outputs);
  button.props.value = 1;
  const on = renderLamp(project,sim.step(1).outputs);
  assert.notEqual(on.paint,off.paint);
  assert.equal(off.glow,false);
  assert.equal(on.glow,true);
  button.props.value = 0;
  assert.deepEqual(renderLamp(project,sim.step(1).outputs),off);
});

test('3D RGB lens paint tracks channel color and PWM brightness independently', () => {
  const rgb = Lab.makeComponent('rgb',100,100);
  const project = {components:[rgb],wires:[]};
  const render = value=>renderLamp(project,{[rgb.id]:value});
  assert.notEqual(render('rgb(0,255,0)').paint,render('rgb(255,0,0)').paint);
  assert.notEqual(render('rgb(0,128,0)').paint,render('rgb(0,255,0)').paint);
  assert.equal(render('rgb(0,0,0)').glow,false);
});
