const test = require('node:test');
const assert = require('node:assert');
const mem = {};
globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
require('../js/storage.js');
require('../js/engine.js');
const { store, engine: E } = globalThis.FS;
const fresh = () => store.reset();
const MIN = 60000;

test('completed pomodoro awards exactly one building and zero XP', () => {
  fresh();
  const t0 = 1_700_000_000_000;
  assert.ok(E.timer.start('write tests', t0));
  const ev = E.timer.tick(t0 + 25 * MIN + 5);
  assert.strictEqual(ev.filter((e) => e.type === 'focusComplete').length, 1);
  assert.strictEqual(store.state.buildings.length, 1);
  assert.strictEqual(store.state.xp.total, 0);
  assert.strictEqual(store.state.sessions[0].status, 'completed');
});

test('ticking again / reload cannot duplicate the reward', () => {
  fresh();
  const t0 = Date.now() - 30 * MIN;
  E.timer.start('x', t0);
  E.timer.tick(Date.now());
  E.timer.tick(Date.now() + 1000);
  store.state = store.sanitize(JSON.parse(JSON.stringify(store.state))); // simulated refresh
  E.timer.tick(Date.now() + 2000);
  assert.strictEqual(store.state.buildings.length, 1);
  // direct re-award of same session is idempotent
  const s = store.state.sessions[0];
  E.awardBuilding(store.state, s);
  assert.strictEqual(store.state.buildings.length, 1);
});

test('pause/resume preserves remaining time; reset abandons with no building', () => {
  fresh();
  const t0 = 1_000_000;
  E.timer.start('', t0);
  E.timer.pause(t0 + 10 * MIN);
  assert.strictEqual(E.timer.view(t0 + 999 * MIN).remainingMs, 15 * MIN);
  E.timer.resume(t0 + 20 * MIN);
  assert.strictEqual(E.timer.view(t0 + 25 * MIN).remainingMs, 10 * MIN);
  assert.strictEqual(E.timer.tick(t0 + 29 * MIN).length, 0);
  E.timer.reset(t0 + 29 * MIN);
  assert.strictEqual(store.state.buildings.length, 0);
  assert.strictEqual(store.state.sessions[0].status, 'abandoned');
});

test('auto break after focus; break completion never rewards', () => {
  fresh();
  const t0 = 5_000_000;
  E.timer.start('', t0);
  E.timer.tick(t0 + 25 * MIN);
  assert.strictEqual(store.state.timer.type, 'short');
  assert.strictEqual(store.state.timer.status, 'running');
  E.timer.tick(t0 + 31 * MIN);
  assert.strictEqual(store.state.buildings.length, 1);
  assert.strictEqual(store.state.timer.type, 'focus');
  assert.strictEqual(store.state.timer.status, 'idle');
});

test('buildings never overlap and all sit on plots (not roads); city expands', () => {
  fresh();
  for (let i = 0; i < 150; i++) {
    const d = E.rollDesign(store.state.settings.rarity);
    const p = E.layout.place(store.state, d);
    store.state.buildings.push({ id: 'b' + i, design: d.key, ...p, rarity: d.rar, category: d.cat });
  }
  const seen = new Set();
  for (const b of store.state.buildings) {
    for (const c of E.layout.cellsOf(b)) {
      assert.ok(!seen.has(c), 'overlap at ' + c);
      seen.add(c);
      const [x, y] = c.split(',').map(Number);
      assert.ok(((x % 7) + 7) % 7 !== 0 && ((y % 7) + 7) % 7 !== 0, 'building on road ' + c);
      const [bx, by] = E.layout.blockOfTile(x, y);
      assert.ok(E.layout.blockIndex(bx, by) < store.state.city.unlocked, 'building in locked block');
    }
  }
  assert.ok(store.state.city.unlocked > 4);
});

test('weighted rarity roll approximates 60/25/12/3', () => {
  const n = 20000; const c = { common: 0, rare: 0, epic: 0, legendary: 0 };
  for (let i = 0; i < n; i++) c[E.rollRarity({ common: 60, rare: 25, epic: 12, legendary: 3 })]++;
  assert.ok(Math.abs(c.common / n - 0.6) < 0.02 && Math.abs(c.rare / n - 0.25) < 0.02 && Math.abs(c.legendary / n - 0.03) < 0.01);
  assert.strictEqual(E.rollRarity({ common: 0, rare: 0, epic: 0, legendary: 0 }), 'common');
});

test('missions award XP exactly once per occurrence; targets gate completion', () => {
  fresh();
  const water = store.state.missions.find((m) => m.title.startsWith('Drink'));
  assert.strictEqual(E.missions.complete(water.id), null); // target not reached
  const noTarget = store.state.missions.find((m) => m.title.startsWith('Practice'));
  const r = E.missions.complete(noTarget.id);
  assert.strictEqual(r.xp, 20);
  assert.strictEqual(E.missions.complete(noTarget.id), null);
  assert.strictEqual(store.state.xp.total, 20);
  for (let i = 0; i < 7; i++) E.missions.addProgress(water.id, 1);
  assert.strictEqual(store.state.xp.total, 20);
  const done = E.missions.addProgress(water.id, 1);
  assert.strictEqual(done.xp, 20);
  assert.strictEqual(E.missions.addProgress(water.id, 1), null);
  assert.strictEqual(store.state.xp.total, 40);
  // tomorrow is a new occurrence
  const tomorrow = new Date(Date.now() + 86400000);
  assert.ok(E.missions.complete(noTarget.id, tomorrow));
});

test('level-ups, titles and achievements', () => {
  fresh();
  const m = E.missions.create({ title: 'Huge', category: 'side', difficulty: 'epic', xp: 400 });
  const r = E.missions.complete(m.id);
  assert.ok(r.levelUp && r.levelUp.to === 3);
  assert.ok(r.achievements.some((a) => a.id === 'mission_accepted'));
  assert.strictEqual(E.levelInfo(0).title, 'New Arrival');
  assert.strictEqual(E.titleFor(10), 'City Builder');
  assert.strictEqual(E.titleFor(30), 'Cyber Overlord');
  assert.strictEqual(E.levelInfo(0).level, 1);
});

test('streaks forgive a single rest day but strict streak does not', () => {
  const k = (n) => E.date.dayKey(E.date.addDays(new Date(), -n));
  const days = [k(5), k(4), k(2), k(1), k(0)];
  assert.strictEqual(E.streakOf(days, k(0), true).current, 5);
  assert.strictEqual(E.streakOf(days, k(0), false).current, 3);
  assert.strictEqual(E.streakOf([k(0)], k(0)).current, 1);
});

test('corrupted / imported data is repaired, export round-trips', () => {
  mem['flowstate.save'] = '{not json';
  store.load();
  assert.strictEqual(store.state.buildings.length, 0);
  fresh();
  E.timer.start('a', Date.now() - 30 * MIN); E.timer.tick();
  const txt = store.exportJSON();
  fresh();
  store.importJSON(txt);
  assert.strictEqual(store.state.buildings.length, 1);
  assert.throws(() => store.importJSON('{"hello":1}'));
});

test('veteran demo profile obeys the reward rules', () => {
  require('../js/demo.js');
  const { demo } = globalThis.FS;
  const S = demo.build(new Date(2026, 11, 1, 10, 0));
  const done = S.sessions.filter((s) => s.status === 'completed');
  assert.ok(done.length > 100);
  assert.strictEqual(S.buildings.length, done.length);
  assert.ok(done.every((s) => S.buildings.filter((b) => b.sessionId === s.id).length === 1));
  assert.ok(S.sessions.filter((s) => s.status === 'abandoned').every((s) => !s.buildingId));
  const cells = new Set(); S.buildings.forEach((b) => E.layout.cellsOf(b).forEach((c) => { assert.ok(!cells.has(c), 'overlap at ' + c); cells.add(c); }));
  assert.strictEqual(S.xp.total, S.completions.reduce((a, c) => a + c.xp, 0));
  const lv = E.levelInfo(S.xp.total);
  assert.strictEqual(lv.level, 9);
  assert.ok(lv.need - lv.into <= 20);
  assert.strictEqual(S.pendingReveal, null);
});

test('newcomer starts empty; profiles seed once per origin and ?reset rebuilds', () => {
  const { demo } = globalThis.FS;
  Object.keys(mem).forEach((k) => delete mem[k]);
  assert.ok(demo.seed('newcomer'));
  assert.strictEqual(store.state.profile.name, 'Nova');
  assert.strictEqual(store.state.buildings.length, 0);
  assert.strictEqual(store.state.sessions.length, 0);
  assert.strictEqual(E.levelInfo(store.state.xp.total).level, 1);
  E.timer.start('first', Date.now() - 26 * MIN);
  E.timer.tick(Date.now());
  assert.strictEqual(store.state.buildings.length, 1);
  assert.strictEqual(demo.seed('newcomer'), false, 'a reload must keep the recorded progress');
  assert.strictEqual(store.state.buildings.length, 1);
  assert.ok(demo.seed('newcomer', true));
  assert.strictEqual(store.state.buildings.length, 0);
  assert.ok(demo.seed('veteran'), 'a different profile replaces the save');
  assert.strictEqual(store.state.profile.name, 'Kai');
  assert.strictEqual(demo.seed('nobody'), false);
});

test('skipTimer jumps a running focus session to its last seconds without finishing it', () => {
  const { demo } = globalThis.FS;
  fresh();
  assert.strictEqual(demo.skipTimer(), false, 'nothing to skip while idle');
  const t0 = Date.now();
  E.timer.start('skip me', t0);
  assert.ok(demo.skipTimer(t0 + 1000));
  assert.strictEqual(store.state.timer.endsAt, t0 + 4000);
  assert.strictEqual(store.state.buildings.length, 0);
  E.timer.tick(t0 + 4001);
  assert.strictEqual(store.state.buildings.length, 1);
  assert.strictEqual(store.state.xp.total, 0);
});
