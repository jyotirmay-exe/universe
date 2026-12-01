/* FlowState - centralized, versioned, local-first persistence layer */
(function (root) {
  const FS = (root.FS = root.FS || {});
  const KEY = 'flowstate.save';
  const VERSION = 1;
  const uid = (p = 'id') => p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  function starterMissions() {
    const mk = (title, description, category, difficulty, xp, target, unit, recurrence) => ({
      id: uid('msn'), title, description, category, difficulty, xp, target, unit, recurrence,
      deadline: null, createdAt: Date.now(), archived: false,
    });
    return [
      mk('Read for 20 minutes', 'Fuel the mind. Any book counts.', 'daily', 'easy', 20, 20, 'min', 'daily'),
      mk('Solve two DSA problems', 'Sharpen algorithms and data structures.', 'daily', 'medium', 40, 2, 'problems', 'daily'),
      mk('Exercise for 30 minutes', 'Move the body, clear the head.', 'daily', 'medium', 40, 0, '', 'daily'),
      mk('Drink enough water', 'Stay hydrated, stay online.', 'daily', 'easy', 20, 8, 'glasses', 'daily'),
      mk('Practice Japanese', 'A little every day.', 'daily', 'easy', 20, 0, '', 'daily'),
      mk('Study a technical concept', 'Go deep on one idea this week.', 'weekly', 'hard', 75, 3, 'sessions', 'weekly'),
      mk('Ship something small', 'Finish and publish one tiny project.', 'side', 'epic', 150, 0, '', 'once'),
    ];
  }

  function defaults() {
    return {
      version: VERSION,
      createdAt: Date.now(),
      profile: { name: 'Operator' },
      xp: { total: 0, levelHistory: [] },
      settings: {
        preset: 'standard', focus: 25, short: 5, long: 15, sessionsBeforeLong: 4,
        autoBreak: true, autoFocus: false, notifications: false, sound: true,
        rarity: { common: 60, rare: 25, epic: 12, legendary: 3 },
        ambience: { traffic: true, flying: true, lights: true, weather: 'off', daynight: 'real', animations: true },
        env: 'none', volume: 0.4, muted: false,
      },
      timer: { status: 'idle', type: 'focus', totalMs: 25 * 60000, endsAt: 0, remainingMs: 25 * 60000, startedAt: 0, sessionId: null, task: '' },
      cycle: 0,
      sessions: [],
      rewardedSessions: {},
      buildings: [],
      city: { unlocked: 1 },
      pendingReveal: null,
      missions: starterMissions(),
      completions: [],
      progress: {},
      achievements: {},
    };
  }

  const isObj = (o) => o && typeof o === 'object' && !Array.isArray(o);
  function merge(base, src) {
    if (!isObj(src)) return base;
    for (const k of Object.keys(base)) {
      if (isObj(base[k])) base[k] = merge(base[k], src[k]);
      else if (src[k] !== undefined && typeof src[k] === typeof base[k] && !Array.isArray(base[k])) base[k] = src[k];
      else if (Array.isArray(base[k]) && Array.isArray(src[k])) base[k] = src[k];
    }
    return base;
  }

  // Validate + repair any loaded/imported data. Never throws.
  function sanitize(raw) {
    const s = defaults();
    if (!isObj(raw)) return s;
    // migrations by raw.version would go here (v1 is the first schema)
    merge(s, raw);
    s.version = VERSION;
    s.profile = merge(s.profile, raw.profile);
    s.settings.rarity = merge({ common: 60, rare: 25, epic: 12, legendary: 3 }, raw.settings && raw.settings.rarity);
    s.timer = merge(defaults().timer, raw.timer);
    const arr = (a, f) => (Array.isArray(a) ? a.filter((x) => isObj(x) && f(x)) : []);
    s.sessions = arr(raw.sessions, (x) => x.id);
    s.buildings = arr(raw.buildings, (x) => x.id && Number.isFinite(x.x) && Number.isFinite(x.y) && x.w > 0 && x.h > 0);
    s.missions = Array.isArray(raw.missions) ? arr(raw.missions, (x) => x.id && x.title) : s.missions;
    s.completions = arr(raw.completions, (x) => x.missionId && x.occurrence);
    s.rewardedSessions = isObj(raw.rewardedSessions) ? raw.rewardedSessions : {};
    s.progress = isObj(raw.progress) ? raw.progress : {};
    s.achievements = isObj(raw.achievements) ? raw.achievements : {};
    s.xp.levelHistory = Array.isArray(raw.xp && raw.xp.levelHistory) ? raw.xp.levelHistory : [];
    s.city.unlocked = Math.max(1, Math.floor(Number(s.city.unlocked) || 1));
    if (!Number.isFinite(s.xp.total) || s.xp.total < 0) s.xp.total = 0;
    // rebuild the reward ledger from buildings so duplicates stay impossible
    s.buildings.forEach((b) => { if (b.sessionId) s.rewardedSessions[b.sessionId] = b.id; });
    return s;
  }

  const listeners = new Set();
  const store = {
    state: null,
    uid,
    load() {
      let raw = null;
      try {
        const txt = root.localStorage.getItem(KEY);
        if (txt) raw = JSON.parse(txt);
      } catch (e) {
        try { root.localStorage.setItem(KEY + '.corrupt.' + Date.now(), root.localStorage.getItem(KEY)); } catch (_) { /* ignore */ }
        raw = null;
      }
      store.state = sanitize(raw);
      return store.state;
    },
    save() {
      try { root.localStorage.setItem(KEY, JSON.stringify(store.state)); return true; } catch (e) { return false; }
    },
    // mutate + persist + notify in one step
    update(fn) {
      const r = fn(store.state);
      store.save();
      listeners.forEach((l) => l());
      return r;
    },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    notify() { listeners.forEach((l) => l()); },
    reset() { store.state = defaults(); store.save(); listeners.forEach((l) => l()); },
    exportJSON() { return JSON.stringify({ app: 'flowstate', exportedAt: new Date().toISOString(), data: store.state }, null, 2); },
    importJSON(text) {
      const parsed = JSON.parse(text);
      const data = parsed && parsed.app === 'flowstate' ? parsed.data : parsed;
      if (!isObj(data) || !Array.isArray(data.buildings) && !Array.isArray(data.missions)) throw new Error('Not a FlowState save file');
      store.state = sanitize(data);
      store.save();
      listeners.forEach((l) => l());
    },
    defaults, sanitize,
  };
  FS.store = store;
  FS.uid = uid;
  FS.VERSION = VERSION;
  store.load();
})(typeof window !== 'undefined' ? window : globalThis);
