/* FlowState engine - pure game logic (no DOM): dates, progression, buildings, placement, timer, missions, achievements, stats */
(function (root) {
  const FS = (root.FS = root.FS || {});
  const store = FS.store;
  const uid = store.uid;
  const st = () => store.state;
  const E = (FS.engine = { rng: Math.random });

  /* ---------------- dates ---------------- */
  const pad = (n) => String(n).padStart(2, '0');
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const startOfWeek = (d = new Date()) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const parseKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const dayNum = (k) => { const [y, m, d] = k.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 86400000); };
  const fmtDur = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`; };
  E.date = { dayKey, addDays, startOfWeek, parseKey, dayNum, fmtDur, pad };

  /* ---------------- progression ---------------- */
  const need = (l) => Math.round(60 * Math.pow(l, 1.3));
  const TITLES = [[30, 'Cyber Overlord'], [20, 'Neon Architect'], [10, 'City Builder'], [5, 'District Resident'], [1, 'New Arrival']];
  const titleFor = (l) => TITLES.find((t) => l >= t[0])[1];
  const LEVEL_REWARDS = {
    2: 'Profile frame: Cyan Pulse', 3: 'Lamp tint: Magenta Streetlights', 5: 'HUD accent: Violet Glow', 8: 'Profile badge: Holo Wing',
    10: 'Profile frame: Gold Circuit', 15: 'Lamp tint: Amber Sodium', 20: 'HUD accent: Aurora Trim', 25: 'Profile badge: Skyline Crown', 30: 'Profile frame: Overlord Prism',
  };
  function levelInfo(total) {
    let l = 1, r = total;
    while (r >= need(l)) { r -= need(l); l++; }
    return { level: l, into: r, need: need(l), pct: r / need(l), total, title: titleFor(l) };
  }
  function applyXp(S, xp) {
    const before = levelInfo(S.xp.total);
    S.xp.total += xp;
    const after = levelInfo(S.xp.total);
    if (after.level <= before.level) return null;
    const rewards = [];
    for (let l = before.level + 1; l <= after.level; l++) {
      S.xp.levelHistory.push({ level: l, at: Date.now(), xp: S.xp.total });
      if (LEVEL_REWARDS[l]) rewards.push(LEVEL_REWARDS[l]);
    }
    return { from: before.level, to: after.level, title: after.title, rewards };
  }
  E.levelInfo = levelInfo; E.applyXp = applyXp; E.xpNeeded = need; E.titleFor = titleFor; E.LEVEL_REWARDS = LEVEL_REWARDS;
  E.DIFFICULTY = { easy: { label: 'Easy', xp: 20 }, medium: { label: 'Medium', xp: 40 }, hard: { label: 'Hard', xp: 75 }, epic: { label: 'Epic', xp: 150 } };

  /* ---------------- building catalogue ---------------- */
  const RARITY = {
    common: { name: 'Common', color: '#94A3B8' }, rare: { name: 'Rare', color: '#438BFF' },
    epic: { name: 'Epic', color: '#A855F7' }, legendary: { name: 'Legendary', color: '#FBBF24' },
  };
  // pal: [body, accent, accent2]
  const D = (key, name, cat, rar, fp, style, h, pal, desc) => ({ key, name, cat, rar, fp, style, h, pal, desc });
  const DESIGNS = [
    D('slumblock', 'Slumblock Stack', 'Residential', 'common', [[2, 2], [2, 1]], 'block', 2, ['#1a2440', '#ff5fa2', '#00e5ff'], 'Stacked living cells wired with cheap neon.'),
    D('capsule', 'Capsule Apartments', 'Residential', 'common', [[2, 1], [2, 2]], 'capsule', 2, ['#16203a', '#34d399', '#00e5ff'], 'Modular sleeping pods for the overworked.'),
    D('skyflats', 'Skyline Flats', 'Residential', 'common', [[2, 2]], 'block', 3, ['#1c2848', '#438bff', '#ec4899'], 'Mid-rise flats with rooftop gardens and signs.'),
    D('noodle', 'Noodle Arcade', 'Commercial', 'common', [[1, 1], [2, 1]], 'arcade', 1, ['#201830', '#fbbf24', '#ec4899'], 'Steam, neon and the best ramen in the sector.'),
    D('mart', 'Corner Mart', 'Commercial', 'common', [[2, 1], [1, 1]], 'arcade', 1, ['#122a34', '#00e5ff', '#34d399'], 'Open 24/7. Sells everything, asks nothing.'),
    D('bazaar', 'Neon Bazaar', 'Commercial', 'common', [[3, 2], [2, 2]], 'arcade', 2, ['#2a1838', '#a855f7', '#fbbf24'], 'A canopy market of holo-stalls and street vendors.'),
    D('substation', 'Power Substation', 'Infrastructure', 'common', [[1, 1], [2, 1]], 'substation', 1, ['#1a2030', '#fbbf24', '#00e5ff'], 'Keeps the grid humming.'),
    D('transit', 'Transit Hub', 'Infrastructure', 'common', [[3, 1], [2, 2]], 'transit', 1, ['#141c30', '#00e5ff', '#438bff'], 'Maglev platforms and pulsing guidance lights.'),
    D('axiom', 'Axiom Tower', 'Corporate', 'rare', [[2, 2]], 'tower', 4, ['#18284a', '#438bff', '#00e5ff'], 'A tiered corporate tower with a rooftop helipad.'),
    D('helix', 'Helix Lab', 'Research', 'rare', [[2, 2]], 'lab', 3, ['#13302f', '#34d399', '#00e5ff'], 'Genetic research under a spiralling dome.'),
    D('pulse', 'Pulse Club', 'Entertainment', 'rare', [[2, 2]], 'club', 2, ['#220f34', '#ec4899', '#a855f7'], 'A dance floor that never stops pulsing.'),
    D('prism', 'Prism Spire', 'Neon Skyscraper', 'rare', [[2, 2]], 'spire', 5, ['#1c1840', '#00e5ff', '#a855f7'], 'A crystalline needle that refracts the skyline.'),
    D('arcology', 'Arcology Terrace', 'Residential', 'rare', [[3, 2]], 'arcology', 4, ['#14301f', '#34d399', '#fbbf24'], 'Terraced megablock with hanging gardens.'),
    D('holomall', 'Holo Mall', 'Commercial', 'rare', [[3, 2]], 'mall', 2, ['#162a40', '#00e5ff', '#ec4899'], 'A glass atrium streaming holographic storefronts.'),
    D('fusion', 'Fusion Plant', 'Infrastructure', 'rare', [[2, 2]], 'plant', 3, ['#1c2236', '#fbbf24', '#ff5f5f'], 'Cooling towers venting luminous vapour.'),
    D('kairo', 'Kairo Megatower', 'Corporate', 'epic', [[3, 3]], 'tower', 5, ['#201a4a', '#a855f7', '#00e5ff'], 'The corporate crown of the district.'),
    D('colosseum', 'Neon Colosseum', 'Entertainment', 'epic', [[3, 3]], 'colosseum', 3, ['#2a1238', '#ec4899', '#fbbf24'], 'An arena roaring under a ring of light.'),
    D('quantum', 'Quantum Array', 'Research', 'epic', [[3, 2], [2, 3]], 'array', 3, ['#102a3a', '#00e5ff', '#a855f7'], 'Rotating dishes listening to other dimensions.'),
    D('needle', 'Vaporwave Needle', 'Neon Skyscraper', 'epic', [[2, 2]], 'spire', 5, ['#2a1448', '#ec4899', '#438bff'], 'Pastel neon pierces the clouds.'),
    D('elevator', 'Orbital Elevator Base', 'Infrastructure', 'epic', [[3, 3]], 'elevator', 5, ['#16203e', '#438bff', '#fbbf24'], 'A tether to the stars.'),
    D('singularity', 'The Singularity', 'Landmark', 'legendary', [[3, 3]], 'singularity', 5, ['#0a0614', '#a855f7', '#fbbf24'], 'A contained event horizon. Do not stare.'),
    D('dragongate', 'Dragon Gate Plaza', 'Landmark', 'legendary', [[3, 3]], 'gate', 4, ['#2a0f1a', '#ff5f5f', '#fbbf24'], 'A gateway of lantern fire and chrome dragons.'),
    D('cathedral', 'Aurora Cathedral', 'Landmark', 'legendary', [[3, 3]], 'cathedral', 5, ['#10163a', '#00e5ff', '#ec4899'], 'Light-glass spires that sing at dusk.'),
  ];
  const byKey = Object.fromEntries(DESIGNS.map((d) => [d.key, d]));
  E.DESIGNS = DESIGNS; E.RARITY = RARITY; E.design = (k) => byKey[k];
  E.CATEGORIES = [...new Set(DESIGNS.map((d) => d.cat))];

  /* ---------------- weighted random generator ---------------- */
  function rollRarity(weights) {
    const keys = ['common', 'rare', 'epic', 'legendary'];
    const w = keys.map((k) => Math.max(0, Number(weights && weights[k]) || 0));
    const total = w.reduce((a, b) => a + b, 0) || 1;
    if (!w.some((x) => x > 0)) return 'common';
    let r = E.rng() * total;
    for (let i = 0; i < keys.length; i++) { if (r < w[i]) return keys[i]; r -= w[i]; }
    return 'common';
  }
  function rollDesign(weights) {
    const rar = rollRarity(weights);
    const pool = DESIGNS.filter((d) => d.rar === rar);
    return pool[Math.floor(E.rng() * pool.length)];
  }
  E.rollRarity = rollRarity; E.rollDesign = rollDesign;

  /* ---------------- city layout + placement ---------------- */
  const PITCH = 7, INNER = 6; // road every 7 tiles; each block has a 6x6 plot area
  const SPIRAL = [];
  (function () {
    let x = 0, y = 0, dx = 0, dy = -1;
    for (let i = 0; i < 400; i++) {
      SPIRAL.push([x, y]);
      if (x === y || (x < 0 && x === -y) || (x > 0 && x === 1 - y)) { const t = dx; dx = -dy; dy = t; }
      x += dx; y += dy;
    }
  })();
  const DISTRICTS = ['Core Nexus', 'Neon Heights', 'Corporate Row', 'Lumen Quarter', 'Data Docks', 'Synth Gardens', 'Chrome Bazaar', 'Ghost Market', 'Skyline Terrace', 'Vapor Ward', 'Hologram Strip', 'Circuit Yard'];
  const districtName = (i) => DISTRICTS[i % DISTRICTS.length] + (i >= DISTRICTS.length ? ' ' + (Math.floor(i / DISTRICTS.length) + 1) : '');
  const blockOfTile = (x, y) => [Math.floor(x / PITCH), Math.floor(y / PITCH)];
  const blockIndex = (bx, by) => SPIRAL.findIndex((b) => b[0] === bx && b[1] === by);
  const cellsOf = (b) => { const c = []; for (let i = 0; i < b.w; i++) for (let j = 0; j < b.h; j++) c.push(`${b.x + i},${b.y + j}`); return c; };
  function occupancy(S) { const o = new Set(); S.buildings.forEach((b) => cellsOf(b).forEach((c) => o.add(c))); return o; }
  function hash(a, b) { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0); }
  function cityBounds(S) {
    const bl = SPIRAL.slice(0, S.city.unlocked);
    const xs = bl.map((b) => b[0]), ys = bl.map((b) => b[1]);
    return { minBx: Math.min(...xs), maxBx: Math.max(...xs), minBy: Math.min(...ys), maxBy: Math.max(...ys) };
  }
  function place(S, design) {
    const base = design.fp.flatMap(([w, h]) => (w === h ? [[w, h]] : [[w, h], [h, w]]));
    for (let guard = 0; guard < 300; guard++) {
      const occ = occupancy(S);
      const total = S.city.unlocked * INNER * INNER;
      if ((total - occ.size) / total < 0.4 && S.city.unlocked < SPIRAL.length) { S.city.unlocked++; continue; }
      const fps = base.slice().sort(() => E.rng() - 0.5);
      for (const [w, h] of fps) {
        const perBlock = [];
        for (let i = 0; i < S.city.unlocked; i++) {
          const [bx, by] = SPIRAL[i];
          const ox = bx * PITCH + 1, oy = by * PITCH + 1;
          let used = 0; const cands = [];
          for (let a = 0; a < INNER; a++) for (let b = 0; b < INNER; b++) if (occ.has(`${ox + a},${oy + b}`)) used++;
          const corner = hash(bx, by) % 4; // each block packs from its own corner, leaving a plaza opposite
          for (let a = 0; a + w <= INNER; a++) for (let b = 0; b + h <= INNER; b++) {
            let ok = true;
            for (let p = 0; p < w && ok; p++) for (let q = 0; q < h; q++) if (occ.has(`${ox + a + p},${oy + b + q}`)) { ok = false; break; }
            if (!ok) continue;
            const ca = corner & 1 ? INNER - w - a : a, cb = corner & 2 ? INNER - h - b : b;
            cands.push({ x: ox + a, y: oy + b, score: ca + cb + E.rng() * 1.6 });
          }
          if (cands.length) perBlock.push({ i, fill: used / (INNER * INNER), cands });
        }
        if (!perBlock.length) continue;
        const weights = perBlock.map((p) => (p.fill < 0.8 ? 1 + p.fill * 4 : 0.4) / (1 + p.i * 0.12));
        let r = E.rng() * weights.reduce((a, b) => a + b, 0), pick = perBlock[0];
        for (let i = 0; i < perBlock.length; i++) { if (r < weights[i]) { pick = perBlock[i]; break; } r -= weights[i]; }
        const best = pick.cands.reduce((m, c) => (c.score < m.score ? c : m));
        return { x: best.x, y: best.y, w, h, block: pick.i };
      }
      if (S.city.unlocked >= SPIRAL.length) break;
      S.city.unlocked++;
    }
    throw new Error('No free plot');
  }
  E.layout = { PITCH, INNER, SPIRAL, districtName, blockOfTile, blockIndex, cityBounds, place, occupancy, cellsOf };
  E.stageOf = (n) => (n < 6 ? 'Outpost' : n < 25 ? 'Settlement' : n < 70 ? 'Neon District' : n < 150 ? 'Metropolis' : 'Megacity');

  /* ---------------- rewards: one completed Pomodoro = exactly one building ---------------- */
  function awardBuilding(S, session) {
    const existing = S.rewardedSessions[session.id];
    if (existing) return S.buildings.find((b) => b.id === existing) || null; // idempotent: never reward twice
    const design = rollDesign(S.settings.rarity);
    const p = place(S, design);
    const b = {
      id: uid('bld'), design: design.key, name: design.name, category: design.cat, rarity: design.rar,
      w: p.w, h: p.h, x: p.x, y: p.y, block: p.block, district: districtName(p.block),
      builtAt: session.completedAt, sessionId: session.id, task: session.task, durationMin: session.durationMin,
      seed: Math.floor(E.rng() * 1e9),
    };
    S.buildings.push(b);
    S.rewardedSessions[session.id] = b.id;
    S.pendingReveal = b.id;
    return b;
  }
  E.awardBuilding = awardBuilding;

  /* ---------------- timer (timestamp based) ---------------- */
  const PRESETS = { standard: [25, 5, 15], extended: [50, 10, 20], deep: [90, 15, 30] };
  E.PRESETS = PRESETS;
  const phaseMs = (S, type) => (type === 'focus' ? S.settings.focus : type === 'short' ? S.settings.short : S.settings.long) * 60000;
  function setIdle(S, type) { Object.assign(S.timer, { status: 'idle', type, totalMs: phaseMs(S, type), remainingMs: phaseMs(S, type), endsAt: 0, startedAt: 0, sessionId: null }); }
  function begin(S, type, at) {
    const total = phaseMs(S, type);
    Object.assign(S.timer, { status: 'running', type, totalMs: total, remainingMs: total, startedAt: at, endsAt: at + total, sessionId: uid('ses') });
  }
  function completeFocus(S, endedAt) {
    const t = S.timer;
    let session = S.sessions.find((s) => s.id === t.sessionId);
    if (!session) {
      session = { id: t.sessionId, task: t.task || '', type: 'focus', durationMin: Math.round(t.totalMs / 600) / 100, startedAt: t.startedAt, completedAt: endedAt, status: 'completed', buildingId: null };
      S.sessions.push(session);
    }
    const building = awardBuilding(S, session);
    session.buildingId = building ? building.id : null;
    const fresh = checkAchievements(S, new Date(endedAt));
    return { type: 'focusComplete', session, building, achievements: fresh };
  }
  const T = (E.timer = {
    view(now = Date.now()) {
      const t = st().timer;
      const remaining = t.status === 'running' ? Math.max(0, t.endsAt - now) : t.status === 'paused' ? t.remainingMs : t.totalMs;
      return { status: t.status, type: t.type, totalMs: t.totalMs, remainingMs: remaining, progress: t.totalMs ? 1 - remaining / t.totalMs : 0, task: t.task };
    },
    start(task, now = Date.now()) {
      const S = st();
      if (S.timer.status !== 'idle') return false;
      if (S.timer.type === 'focus') S.timer.task = (task || '').trim().slice(0, 120);
      begin(S, S.timer.type, now); store.save(); store.notify(); return true;
    },
    pause(now = Date.now()) {
      const S = st(); const t = S.timer;
      if (t.status !== 'running') return false;
      t.remainingMs = Math.max(0, t.endsAt - now); t.status = 'paused'; store.save(); store.notify(); return true;
    },
    resume(now = Date.now()) {
      const S = st(); const t = S.timer;
      if (t.status !== 'paused') return false;
      t.endsAt = now + t.remainingMs; t.status = 'running'; store.save(); store.notify(); return true;
    },
    // reset / abandon: an unfinished focus session is logged as abandoned and never rewards a building
    reset(now = Date.now()) {
      const S = st(); const t = S.timer;
      if (t.status === 'idle') { setIdle(S, 'focus'); store.save(); store.notify(); return; }
      if (t.type === 'focus' && !S.sessions.some((s) => s.id === t.sessionId)) {
        const left = t.status === 'running' ? Math.max(0, t.endsAt - now) : t.remainingMs;
        S.sessions.push({ id: t.sessionId, task: t.task, type: 'focus', durationMin: Math.round(t.totalMs / 600) / 100, startedAt: t.startedAt, completedAt: null, elapsedMs: t.totalMs - left, status: 'abandoned', buildingId: null });
      }
      setIdle(S, 'focus'); store.save(); store.notify();
    },
    skipBreak() { const S = st(); if (S.timer.type !== 'focus') { setIdle(S, 'focus'); store.save(); store.notify(); } },
    applySettings() { const S = st(); if (S.timer.status === 'idle') setIdle(S, S.timer.type); store.save(); store.notify(); },
    setPreset(name) {
      const S = st(); const p = PRESETS[name];
      S.settings.preset = name;
      if (p) { S.settings.focus = p[0]; S.settings.short = p[1]; S.settings.long = p[2]; }
      if (S.timer.status === 'idle') setIdle(S, S.timer.type);
      store.save(); store.notify();
    },
    // called by the UI loop, on tab focus, and on page load (restores/finishes timers after refresh or restart)
    tick(now = Date.now()) {
      const S = st(); const ev = [];
      for (let g = 0; g < 4 && S.timer.status === 'running' && now >= S.timer.endsAt; g++) {
        const t = S.timer, endedAt = t.endsAt;
        if (t.type === 'focus') {
          ev.push(completeFocus(S, endedAt));
          S.cycle++;
          const next = S.cycle % Math.max(1, S.settings.sessionsBeforeLong) === 0 ? 'long' : 'short';
          setIdle(S, next);
          if (S.settings.autoBreak) begin(S, next, endedAt);
        } else {
          ev.push({ type: 'breakComplete', breakType: t.type });
          const task = t.task;
          setIdle(S, 'focus');
          if (S.settings.autoFocus && now - endedAt < 5000) { S.timer.task = task; begin(S, 'focus', now); }
        }
      }
      if (ev.length) { store.save(); store.notify(); }
      return ev;
    },
  });

  /* ---------------- missions ---------------- */
  const occKey = (m, d = new Date()) => (m.category === 'daily' ? dayKey(d) : m.category === 'weekly' ? 'W' + dayKey(startOfWeek(d)) : 'once');
  function isDue(m, d = new Date()) {
    if (m.archived) return false;
    if (m.category !== 'daily') return true;
    const wd = d.getDay();
    if (m.recurrence === 'weekdays') return wd >= 1 && wd <= 5;
    if (m.recurrence === 'weekends') return wd === 0 || wd === 6;
    return true;
  }
  function missionState(m, d = new Date()) {
    const S = st(); const occ = occKey(m, d);
    const done = S.completions.find((c) => c.missionId === m.id && c.occurrence === occ);
    const progress = S.progress[m.id + '|' + occ] || 0;
    const expired = m.category === 'side' && !done && m.deadline && dayKey(d) > m.deadline;
    return { occ, done: !!done, doneAt: done && done.at, progress, expired: !!expired, due: isDue(m, d) };
  }
  function completeMission(id, now = new Date()) {
    const S = st(); const m = S.missions.find((x) => x.id === id);
    if (!m) return null;
    const ms = missionState(m, now);
    if (ms.done || ms.expired || !ms.due) return null; // an occurrence can only award XP once
    if (m.target > 0 && ms.progress < m.target) return null;
    S.completions.push({ id: uid('cmp'), missionId: m.id, title: m.title, occurrence: ms.occ, at: now.getTime(), day: dayKey(now), xp: m.xp, category: m.category });
    const levelUp = applyXp(S, m.xp);
    const achievements = checkAchievements(S, now);
    store.save(); store.notify();
    return { mission: m, xp: m.xp, levelUp, achievements };
  }
  function addProgress(id, n = 1, now = new Date()) {
    const S = st(); const m = S.missions.find((x) => x.id === id);
    if (!m || !(m.target > 0)) return null;
    const ms = missionState(m, now);
    if (ms.done || ms.expired || !ms.due) return null;
    const key = m.id + '|' + ms.occ;
    S.progress[key] = Math.max(0, Math.min(m.target, (S.progress[key] || 0) + n));
    store.save();
    if (S.progress[key] >= m.target) return completeMission(id, now);
    store.notify();
    return { progress: S.progress[key] };
  }
  function createMission(f) {
    const S = st();
    const category = ['daily', 'weekly', 'side'].includes(f.category) ? f.category : 'daily';
    const difficulty = E.DIFFICULTY[f.difficulty] ? f.difficulty : 'medium';
    const xp = Math.max(1, Math.min(1000, Math.round(Number(f.xp)) || E.DIFFICULTY[difficulty].xp));
    const m = {
      id: uid('msn'), title: String(f.title || '').trim().slice(0, 80) || 'Untitled mission', description: String(f.description || '').trim().slice(0, 240),
      category, difficulty, xp, target: Math.max(0, Math.floor(Number(f.target)) || 0), unit: String(f.unit || '').slice(0, 16),
      recurrence: category === 'daily' ? (['daily', 'weekdays', 'weekends'].includes(f.recurrence) ? f.recurrence : 'daily') : category === 'weekly' ? 'weekly' : 'once',
      deadline: category === 'side' && f.deadline ? f.deadline : null, createdAt: Date.now(), archived: false,
    };
    S.missions.push(m); store.save(); store.notify(); return m;
  }
  function deleteMission(id) { const m = st().missions.find((x) => x.id === id); if (m) { m.archived = true; store.save(); store.notify(); } }
  E.missions = { occKey, isDue, state: missionState, complete: completeMission, addProgress, create: createMission, remove: deleteMission };

  /* ---------------- streaks (forgiving "momentum" + strict) ---------------- */
  function streakOf(dayKeys, today = dayKey(), forgive = true) {
    const nums = [...new Set(dayKeys.map(dayNum))].sort((a, b) => a - b);
    const set = new Set(nums); const maxGap = forgive ? 2 : 1;
    let best = 0, run = 0, prev = null;
    for (const n of nums) { run = prev !== null && n - prev <= maxGap ? run + 1 : 1; best = Math.max(best, run); prev = n; }
    let cur = 0, c = dayNum(today);
    if (!set.has(c)) c -= 1; // today still pending: not a break
    while (true) {
      if (set.has(c)) { cur++; c--; } else if (forgive && set.has(c - 1)) { c -= 1; } else break;
    }
    return { current: cur, best };
  }
  E.streakOf = streakOf;

  /* ---------------- achievements ---------------- */
  const doneSessions = (S) => S.sessions.filter((s) => s.status === 'completed');
  const A = (id, name, desc, icon, rarity, test) => ({ id, name, desc, icon, rarity, test });
  const ACHIEVEMENTS = [
    A('first_contact', 'First Contact', 'Complete your first Pomodoro.', '⚡', 'common', (S) => doneSessions(S).length >= 1),
    A('brick', 'Brick by Brick', 'Construct 10 buildings.', '🧱', 'common', (S) => S.buildings.length >= 10),
    A('urban_legend', 'Urban Legend', 'Construct 50 buildings.', '🌆', 'rare', (S) => S.buildings.length >= 50),
    A('megacity', 'Megacity', 'Construct 100 buildings.', '🏙️', 'epic', (S) => S.buildings.length >= 100),
    A('mission_accepted', 'Mission Accepted', 'Complete your first mission.', '🎯', 'common', (S) => S.completions.length >= 1),
    A('consistency', 'Consistency Protocol', 'Complete missions 7 days in a row.', '🔥', 'rare', (S) => streakOf(S.completions.map((c) => c.day), dayKey(), false).best >= 7),
    A('deep_focus', 'Deep Focus', 'Complete a 90-minute session.', '🧠', 'rare', (S) => doneSessions(S).some((s) => s.durationMin >= 90)),
    A('night_owl', 'Night Owl', 'Complete a focus session late at night.', '🦉', 'common', (S) => doneSessions(S).some((s) => { const h = new Date(s.completedAt).getHours(); return h >= 23 || h < 4; })),
    A('early_bird', 'Early Bird', 'Complete a focus session before 7 AM.', '🌅', 'common', (S) => doneSessions(S).some((s) => { const h = new Date(s.completedAt).getHours(); return h >= 4 && h < 7; })),
    A('triple_flow', 'Flow Cascade', 'Complete 4 Pomodoros in one day.', '🌀', 'rare', (S) => { const m = {}; doneSessions(S).forEach((s) => { const k = dayKey(new Date(s.completedAt)); m[k] = (m[k] || 0) + 1; }); return Object.values(m).some((v) => v >= 4); }),
    A('operator', 'Operator', 'Complete 25 missions.', '🛰️', 'rare', (S) => S.completions.length >= 25),
    A('weekly_warrior', 'Weekly Warrior', 'Complete a weekly mission.', '⚔️', 'common', (S) => S.completions.some((c) => c.category === 'weekly')),
    A('level_5', 'District Resident', 'Reach player level 5.', '🏘️', 'common', (S) => levelInfo(S.xp.total).level >= 5),
    A('level_10', 'City Builder', 'Reach player level 10.', '🏗️', 'epic', (S) => levelInfo(S.xp.total).level >= 10),
    A('legend_find', 'Legendary Find', 'Construct a legendary building.', '👑', 'epic', (S) => S.buildings.some((b) => b.rarity === 'legendary')),
    A('planner', 'Urban Planner', 'Unlock 4 districts.', '🗺️', 'rare', (S) => S.city.unlocked >= 4),
  ];
  E.ACHIEVEMENTS = ACHIEVEMENTS;
  function checkAchievements(S, now = new Date()) {
    const fresh = [];
    ACHIEVEMENTS.forEach((a) => { if (!S.achievements[a.id] && a.test(S)) { S.achievements[a.id] = now.getTime(); fresh.push(a); } });
    return fresh;
  }
  E.checkAchievementsFor = checkAchievements;
  E.checkAchievements = () => { const f = checkAchievements(st()); if (f.length) { store.save(); store.notify(); } return f; };

  /* ---------------- stats (derived only from stored data) ---------------- */
  const stats = (E.stats = {
    focusByDay(days, end = new Date()) {
      const S = st(); const out = [];
      for (let i = days - 1; i >= 0; i--) { const d = addDays(end, -i); out.push({ key: dayKey(d), date: d, min: 0, count: 0, missions: 0, xp: 0 }); }
      const idx = Object.fromEntries(out.map((o, i) => [o.key, i]));
      doneSessions(S).forEach((s) => { const k = dayKey(new Date(s.completedAt)); if (k in idx) { out[idx[k]].min += s.durationMin; out[idx[k]].count++; } });
      S.completions.forEach((c) => { if (c.day in idx) { out[idx[c.day]].missions++; out[idx[c.day]].xp += c.xp; } });
      return out;
    },
    focusTotals() {
      const S = st(); const ds = doneSessions(S); const today = dayKey();
      const sum = (a) => a.reduce((x, s) => x + s.durationMin, 0);
      const wk = dayKey(startOfWeek()); const mo = today.slice(0, 7);
      const days = ds.map((s) => dayKey(new Date(s.completedAt)));
      const streak = streakOf(days);
      return {
        count: ds.length, totalMin: sum(ds), avgMin: ds.length ? sum(ds) / ds.length : 0,
        todayCount: days.filter((d) => d === today).length, todayMin: sum(ds.filter((s) => dayKey(new Date(s.completedAt)) === today)),
        weekMin: sum(ds.filter((s) => dayKey(new Date(s.completedAt)) >= wk)), monthMin: sum(ds.filter((s) => dayKey(new Date(s.completedAt)).slice(0, 7) === mo)),
        streak: streak.current, bestStreak: streak.best, abandoned: S.sessions.filter((s) => s.status === 'abandoned').length,
      };
    },
    missionTotals() {
      const S = st(); const today = new Date();
      const days = S.completions.map((c) => c.day);
      const sk = streakOf(days);
      const dailies = S.missions.filter((m) => m.category === 'daily' && !m.archived);
      let due = 0, done = 0;
      for (let i = 0; i < 7; i++) {
        const d = addDays(today, -i);
        dailies.forEach((m) => { if (new Date(m.createdAt) <= addDays(d, 1) && isDue(m, d)) { due++; if (S.completions.some((c) => c.missionId === m.id && c.occurrence === dayKey(d))) done++; } });
      }
      const per = S.missions.map((m) => {
        const dk = S.completions.filter((c) => c.missionId === m.id).map((c) => c.day);
        return { mission: m, count: dk.length, streak: streakOf(dk).current, best: streakOf(dk).best };
      }).filter((p) => p.count > 0).sort((a, b) => b.count - a.count);
      const todayKey = dayKey(today);
      const todays = S.completions.filter((c) => c.day === todayKey);
      return { total: S.completions.length, xp: S.xp.total, streak: sk.current, bestStreak: sk.best, weekPct: due ? Math.round((done / due) * 100) : 0, per, todayXp: todays.reduce((a, c) => a + c.xp, 0), todayDone: todays.length };
    },
    city() {
      const S = st();
      const byRar = {}, byCat = {};
      Object.keys(RARITY).forEach((k) => (byRar[k] = 0));
      E.CATEGORIES.forEach((k) => (byCat[k] = 0));
      S.buildings.forEach((b) => { byRar[b.rarity] = (byRar[b.rarity] || 0) + 1; byCat[b.category] = (byCat[b.category] || 0) + 1; });
      const sorted = S.buildings.slice().sort((a, b) => a.builtAt - b.builtAt);
      return { total: S.buildings.length, byRar, byCat, districts: S.city.unlocked, sorted, stage: E.stageOf(S.buildings.length) };
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
