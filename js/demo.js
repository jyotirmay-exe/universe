/* FlowState demo profiles. Both are replayed or built through the real reward and XP rules, never hand-edited counters. */
(function (root) {
  const FS = root.FS, E = FS.engine, store = FS.store, D = E.date, uid = FS.uid;
  const PROFILE_KEY = 'flowstate.profile';
  const DAYS = 42;
  const TARGET_LEVEL = 10; // the demo stops one easy mission short of this level so a recording can show a level-up

  function seeded(seed) {
    return function () {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const TASKS = [
    'Refactor auth middleware', 'System design: rate limiter', 'LeetCode: graph traversal', 'Read DDIA chapter 5',
    'Write blog post draft', 'Portfolio landing page', 'Kanji deck review', 'Thesis literature review',
    'Plan the sprint', 'Sketch onboarding flow', 'Fix flaky integration tests', 'Study React reconciliation',
    'Prepare conference talk', 'Inbox zero + weekly review', 'Build CLI parser', 'Learn SQL window functions',
  ];
  const xpForLevel = (l) => { let t = 0; for (let i = 1; i < l; i++) t += E.xpNeeded(i); return t; };

  function build(now = new Date(), seed = 20261201) {
    const r = seeded(seed), pick = (a) => a[Math.floor(r() * a.length)];
    const S = store.defaults();
    const day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const start = D.addDays(day0, -DAYS);
    const nowMs = now.getTime(), min = 60000, hr = 3600000;
    S.createdAt = start.getTime();
    S.profile.name = 'Kai';
    S.settings.ambience.daynight = 'night';
    S.missions.forEach((m) => { m.createdAt = start.getTime(); });
    const extra = (title, description, category, difficulty, xp, deadline) => ({
      id: uid('msn'), title, description, category, difficulty, xp, target: 0, unit: '',
      recurrence: category === 'daily' ? 'daily' : category === 'weekly' ? 'weekly' : 'once', deadline, createdAt: start.getTime(), archived: false,
    });
    S.missions.splice(5, 0, extra('Morning journal', 'Three lines before the screen goes on.', 'daily', 'easy', 20, null));
    S.missions.push(extra('Publish portfolio site', 'Deploy it, share it, stop polishing.', 'side', 'epic', 150, D.dayKey(D.addDays(day0, 6))));
    const M = (title) => S.missions.find((m) => m.title === title);

    const events = [], removable = [], slack = [];
    const mission = (m, t) => ({ t, kind: 'mission', m, occ: E.missions.occKey(m, new Date(t)) });
    for (let i = 0; i <= DAYS; i++) {
      const day = D.addDays(start, i), base = day.getTime(), isToday = i === DAYS;
      const wd = day.getDay(), weekend = wd === 0 || wd === 6, ramp = i / DAYS;
      // focus sessions: weekdays busier, consistency improves over time
      let n = isToday ? (nowMs - base > 2 * hr ? 2 : 0) : weekend ? pick([0, 1, 2, 2, 3]) : pick([2, 3, 3, 4, 4, 5, 6]);
      let t = isToday ? nowMs - 100 * min : base + (8 + r() * 2) * hr;
      if (i === 5) t = base + 6 * hr; // early bird
      for (let k = 0; k < n; k++) {
        let dur = r() < 0.14 ? 50 : 25;
        if ((i === 19 || i === 33) && k === 0) dur = 90;
        if (isToday) dur = 25;
        const end = t + dur * min;
        if (end > base + 23.9 * hr) break;
        events.push({ t: end, kind: 'focus', session: { id: uid('ses'), task: pick(TASKS), type: 'focus', durationMin: dur, startedAt: t, completedAt: end, status: 'completed', buildingId: null } });
        t = isToday ? end + 10 * min : end + (5 + r() * 35) * min + (r() < 0.22 ? 2 * hr : 0);
      }
      if (i === 12) { const st = base + 22.75 * hr; events.push({ t: st + 25 * min, kind: 'focus', session: { id: uid('ses'), task: 'Late-night bug hunt', type: 'focus', durationMin: 25, startedAt: st, completedAt: st + 25 * min, status: 'completed', buildingId: null } }); }
      if (!isToday && r() < 0.16) {
        const st = base + (13 + r() * 6) * hr, el = (4 + r() * 14) * min;
        events.push({ t: st + el, kind: 'abandon', session: { id: uid('ses'), task: pick(TASKS), type: 'focus', durationMin: 25, startedAt: st, completedAt: null, elapsedMs: Math.round(el), status: 'abandoned', buildingId: null } });
      }
      if (isToday) continue;
      // daily missions
      S.missions.filter((m) => m.category === 'daily').forEach((m) => {
        const ev = mission(m, base + (7 + r() * 15) * hr);
        if (r() < 0.5 + 0.32 * ramp - (weekend ? 0.08 : 0)) { events.push(ev); removable.push(ev); } else slack.push(ev);
      });
      // weekly mission: finished on a late weekday of each completed week
      if (wd === 4 && D.addDays(day, 4) <= day0 && r() < 0.88) events.push(mission(M('Study a technical concept'), base + (18 + r() * 3) * hr));
      if (i === 29) events.push(mission(M('Ship something small'), base + 20.5 * hr));
    }
    // today: two missions already done, one easy mission left to trigger a level-up
    const todayAt = (back) => Math.max(day0.getTime() + min, nowMs - back);
    events.push(mission(M('Exercise for 30 minutes'), todayAt(150 * min)));
    events.push(mission(M('Solve two DSA problems'), todayAt(40 * min)));

    // tune history (not today) so total XP sits within one 20 XP mission of the target level
    const hi = xpForLevel(TARGET_LEVEL) - 1, lo = hi - 19;
    let total = events.reduce((a, e) => a + (e.kind === 'mission' ? e.m.xp : 0), 0);
    const draw = (list, maxXp) => { const c = list.filter((e) => e.m.xp <= maxXp); if (!c.length) return null; const e = c[Math.floor(r() * c.length)]; list.splice(list.indexOf(e), 1); return e; };
    while (total > hi) { const e = draw(removable, total - lo); if (!e) break; events.splice(events.indexOf(e), 1); total -= e.m.xp; }
    while (total < lo) { const e = draw(slack, hi - total); if (!e) break; events.push(e); total += e.m.xp; }

    events.sort((a, b) => a.t - b.t);
    const prev = E.rng; E.rng = r;
    try {
      for (const ev of events) {
        const at = new Date(ev.t);
        if (ev.kind === 'focus') {
          S.sessions.push(ev.session);
          ev.session.buildingId = E.awardBuilding(S, ev.session).id;
          S.cycle++;
        } else if (ev.kind === 'abandon') {
          S.sessions.push(ev.session);
        } else {
          const m = ev.m, h = S.xp.levelHistory.length;
          S.completions.push({ id: uid('cmp'), missionId: m.id, title: m.title, occurrence: ev.occ, at: ev.t, day: D.dayKey(at), xp: m.xp, category: m.category });
          E.applyXp(S, m.xp);
          S.xp.levelHistory.slice(h).forEach((x) => { x.at = ev.t; });
        }
        E.checkAchievementsFor(S, at);
      }
    } finally { E.rng = prev; }
    S.pendingReveal = null;
    const occ = (m) => m.id + '|' + E.missions.occKey(m, now);
    S.progress[occ(M('Read for 20 minutes'))] = 12;
    S.progress[occ(M('Drink enough water'))] = 5;
    S.progress[occ(M('Study a technical concept'))] = 1;
    return S;
  }

  // a brand-new player: day zero, empty city, starter missions only
  function newcomer(now = new Date()) {
    const S = store.defaults();
    S.createdAt = now.getTime();
    S.profile.name = 'Nova';
    S.settings.ambience.daynight = 'night';
    return S;
  }

  const BUILDERS = { veteran: build, newcomer };

  // Writes the profile once per browser origin, so a recording session keeps its own progress on reload.
  // Pass force (or open the page with ?reset) to rebuild it from scratch.
  function seed(name, force) {
    const make = BUILDERS[name];
    if (!make) return false;
    let have = null, wanted = force;
    try {
      have = root.localStorage.getItem(PROFILE_KEY);
      wanted = wanted || have !== name || !root.localStorage.getItem('flowstate.save');
    } catch (e) { wanted = true; }
    if (!wanted) return false;
    store.state = make(new Date());
    store.save();
    try { root.localStorage.setItem(PROFILE_KEY, name); } catch (e) { /* ignore */ }
    return true;
  }

  // Alt+Shift+S: jump a running focus timer to its last 3 seconds so a recording does not wait 25 minutes
  function skipTimer(now = Date.now()) {
    const t = store.state.timer;
    if (t.status !== 'running' || t.endsAt - now <= 3000) return false;
    t.endsAt = now + 3000;
    store.save();
    return true;
  }

  FS.demo = {
    build, newcomer, seed, skipTimer,
    // called from the page when served by demo/serve.js
    start(name) {
      const reset = /[?&]reset\b/.test(root.location.search);
      seed(name, reset);
      if (reset) root.history.replaceState(null, '', root.location.pathname + root.location.hash);
      root.addEventListener('keydown', (e) => { if (e.altKey && e.shiftKey && e.code === 'KeyS') { e.preventDefault(); skipTimer(); } });
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
