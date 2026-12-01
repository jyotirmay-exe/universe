/* FlowState pages (1/2): Dashboard, Focus, City */
(function (root) {
  const FS = root.FS, ui = FS.ui, E = ui.E, store = ui.store, S = ui.S, $ = ui.$, esc = ui.esc, doc = document;
  const { fmtMin, fmtDT, fmtDay, TYPE, C } = ui;
  const MOTTO = ['Every session lays a new foundation.', 'Small missions, big skyline.', 'Your city grows when you focus.', 'Consistency compounds — one block at a time.', 'Protect your focus; the neon will follow.', 'Your focus builds a city. Your habits build you.'];
  const rarTag = (r) => `<span class="tag r-${r}">${E.RARITY[r].name}</span>`;
  const lastDone = (n) => S().sessions.filter((s) => s.status === 'completed').sort((a, b) => b.completedAt - a.completedAt).slice(0, n);

  function missionQuick(m) {
    const st = E.missions.state(m);
    const meas = m.target > 0;
    const act = meas
      ? `<button class="btn sm" data-act="mission-prog" data-id="${m.id}" data-n="1" title="Add progress">+1</button>`
      : `<button class="mcheck" data-act="mission-complete" data-id="${m.id}" aria-label="Complete ${esc(m.title)}" style="width:32px;height:32px;border-radius:10px"></button>`;
    return `<div class="item">${act}<div class="grow"><div class="t">${esc(m.title)}</div><div class="m">${meas ? st.progress + '/' + m.target + ' ' + esc(m.unit) + ' · ' : ''}<span class="d-${m.difficulty}">${E.DIFFICULTY[m.difficulty].label}</span></div></div><b class="xp" style="color:var(--amber);font:800 12px var(--mono)">+${m.xp} XP</b></div>`;
  }

  /* ---------------- Dashboard ---------------- */
  ui.pages.dashboard = {
    render() {
      const s = S(), lv = E.levelInfo(s.xp.total), ft = E.stats.focusTotals(), mt = E.stats.missionTotals(), cs = E.stats.city();
      const now = new Date(), h = now.getHours();
      const greet = h < 5 ? 'Late night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
      const dailies = s.missions.filter((m) => !m.archived && m.category === 'daily' && E.missions.isDue(m));
      const rem = dailies.filter((m) => !E.missions.state(m).done);
      const doneN = dailies.length - rem.length;
      const lastB = s.buildings.slice().sort((a, b) => b.builtAt - a.builtAt)[0];
      const week = E.stats.focusByDay(7);
      const recentM = s.completions.slice().sort((a, b) => b.at - a.at).slice(0, 4);
      const ach = E.ACHIEVEMENTS.filter((a) => s.achievements[a.id]).sort((a, b) => s.achievements[b.id] - s.achievements[a.id]).slice(0, 4);
      const sess = lastDone(4);
      const motto = MOTTO[E.date.dayNum(E.date.dayKey()) % MOTTO.length];
      return `<div class="dash-hero">
        <div class="card glow"><div class="eyebrow">${now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</div>
          <div class="hello" style="margin:6px 0 4px">${greet}, <em>${esc(s.profile.name)}</em></div><p class="sub">${motto}</p>
          <div class="row" style="margin:16px 0 8px;gap:14px"><div class="badge" style="width:52px;height:52px;font-size:22px">${lv.level}</div><div style="flex:1"><div class="row between"><b>${esc(lv.title)}</b><span class="sub" style="font:600 12px var(--mono)">${lv.into} / ${lv.need} XP</span></div><div class="bar" style="margin-top:6px"><i style="width:${(lv.pct * 100).toFixed(1)}%"></i></div></div></div>
          <div class="row wrap" style="margin-top:14px"><button class="btn pri" data-act="goto" data-v="focus">▶ Start Focus</button><button class="btn" data-act="goto" data-v="missions">View missions</button></div></div>
        <div class="card"><h2>Focus today</h2><div class="grid g3" style="gap:10px"><div class="stat"><b>${ft.todayCount}</b><span>Pomodoros</span></div><div class="stat"><b>${fmtMin(ft.todayMin)}</b><span>Focus time</span></div><div class="stat"><b>${ft.streak}<small style="font-size:14px">d</small></b><span>Focus streak</span></div></div>
          <div class="sub" style="margin-top:12px;font-size:12px">All time: ${ft.count} sessions · ${fmtMin(ft.totalMin)}</div></div></div>
      <div class="grid g2" style="margin-top:16px">
        <div class="card"><h2>Daily missions <span class="sub" style="margin-left:auto;font:600 12px var(--mono)">${doneN}/${dailies.length} done</span></h2>
          <div class="row" style="gap:20px;margin-bottom:12px"><div class="stat"><b>${rem.length}</b><span>Remaining</span></div><div class="stat"><b style="color:var(--amber)">${mt.todayXp}</b><span>XP earned today</span></div><div class="stat"><b>${mt.streak}<small style="font-size:14px">d</small></b><span>Mission streak</span></div></div>
          <div class="list">${rem.slice(0, 4).map(missionQuick).join('') || '<div class="empty">All daily missions complete. Nicely done. ✨</div>'}</div></div>
        <div class="card"><h2>Your city</h2><div class="preview" data-act="goto" data-v="city" id="dprev" role="button" aria-label="Open city"><canvas></canvas></div>
          <div class="row between wrap" style="margin-top:12px"><div class="row" style="gap:18px"><div class="stat"><b>${cs.total}</b><span>Buildings</span></div><div class="stat"><b style="font-size:16px;line-height:1.9">${lastB ? esc(lastB.district) : '—'}</b><span>Latest district · ${cs.stage}</span></div></div><button class="btn sm" data-act="goto" data-v="city">Explore City</button></div></div></div>
      <div class="grid g3" style="margin-top:16px">
        <div class="card"><h2>Recent focus</h2><div class="list">${sess.map((x) => { const b = s.buildings.find((q) => q.id === x.buildingId); return `<div class="item"><div class="grow"><div class="t">${esc(x.task || 'Untitled focus')}</div><div class="m">${fmtDT(x.completedAt)} · ${fmtMin(x.durationMin)}</div></div>${b ? rarTag(b.rarity) : ''}</div>`; }).join('') || '<div class="empty">No sessions yet — your first Pomodoro builds your first building.</div>'}</div></div>
        <div class="card"><h2>Recent missions</h2><div class="list">${recentM.map((c) => `<div class="item"><div class="grow"><div class="t">${esc(c.title)}</div><div class="m">${fmtDT(c.at)}</div></div><b style="color:var(--amber);font:800 12px var(--mono)">+${c.xp}</b></div>`).join('') || '<div class="empty">Complete a mission to earn XP.</div>'}</div></div>
        <div class="card"><h2>Achievements</h2><div class="list">${ach.map((a) => `<div class="item"><span style="font-size:20px">${a.icon}</span><div class="grow"><div class="t">${esc(a.name)}</div><div class="m">${fmtDay(s.achievements[a.id])}</div></div>${rarTag(a.rarity)}</div>`).join('') || '<div class="empty">Nothing unlocked yet. First Contact awaits.</div>'}</div></div></div>
      <div class="card" style="margin-top:16px"><h2>This week</h2>${FS.charts.bars(week.map((d) => ({ label: d.date.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2), value: Math.round(d.min), show: Math.round(d.min) + 'm', tip: d.key + ': ' + Math.round(d.min) + ' min focus · ' + d.count + ' pomodoros · ' + d.missions + ' missions' })), { h: 130, aria: 'Focus minutes this week' })}</div>`;
    },
    mount() {
      const cv = $('#dprev canvas'); if (!cv) return;
      this.cv = new FS.CityView(cv, { interactive: false, maxFit: 1.2 }); this.cv.start();
    },
    unmount() { if (this.cv) { this.cv.destroy(); this.cv = null; } },
  };

  /* ---------------- Focus ---------------- */
  const ringColor = (t) => (t === 'focus' ? 'var(--cyan)' : t === 'short' ? 'var(--green)' : 'var(--violet)');
  function focusControls() {
    const s = S(), v = E.timer.view(), idle = v.status === 'idle', n = s.settings.sessionsBeforeLong;
    $('#ftype').textContent = v.status === 'paused' ? 'Paused · ' + TYPE[v.type] : TYPE[v.type];
    $('#ftype').style.color = ringColor(v.type);
    $('#tm-ring').style.stroke = ringColor(v.type);
    $('#tm-lbl').textContent = v.status === 'running' ? 'in progress' : v.status === 'paused' ? 'paused' : v.type === 'focus' ? 'ready' : 'break';
    const filled = v.type === 'long' ? n : s.cycle % n;
    $('#fdots').innerHTML = Array.from({ length: n }, (_, i) => `<i class="${i < filled ? 'on' : ''}"></i>`).join('');
    $('#fdots').title = `Session ${Math.min(n, filled + (v.type === 'focus' ? 1 : 0))} of ${n} before a long break`;
    $('#task').disabled = !idle || v.type !== 'focus'; $('#task').style.opacity = v.type === 'focus' ? 1 : 0.4;
    let b = '';
    if (idle) b = `<button class="btn pri" data-act="timer-toggle">▶ ${v.type === 'focus' ? 'Start focus' : 'Start break'}</button>` + (v.type !== 'focus' ? '<button class="btn" data-act="timer-skip">Skip break</button>' : '');
    else b = `<button class="btn pri" data-act="timer-toggle">${v.status === 'running' ? '❚❚ Pause' : '▶ Resume'}</button><button class="btn" data-act="timer-reset">↺ Reset</button>`;
    $('#fctl').innerHTML = b;
    const P = [['standard', 'Standard 25/5'], ['extended', 'Extended 50/10'], ['deep', 'Deep Work 90/15'], ['custom', 'Custom']];
    let pre = P.map((p) => `<button class="chip ${s.settings.preset === p[0] ? 'on' : ''}" data-act="preset" data-v="${p[0]}" ${idle ? '' : 'disabled'}>${p[1]}</button>`).join('');
    if (s.settings.preset === 'custom') pre += `<div class="row wrap" style="width:100%;justify-content:center;gap:8px;margin-top:6px">${[['focus', 'Focus', 1, 180], ['short', 'Short', 1, 60], ['long', 'Long', 1, 90], ['sessionsBeforeLong', 'Rounds', 1, 12]].map((f) => `<label class="f" style="width:78px">${f[1]}<input type="number" min="${f[2]}" max="${f[3]}" value="${s.settings[f[0]]}" data-chg="set-num" data-k="${f[0]}" data-min="${f[2]}" data-max="${f[3]}" ${idle ? '' : 'disabled'}></label>`).join('')}</div>`;
    $('#fpre').innerHTML = pre;
  }
  function focusSide() {
    const s = S(), cur = s.settings.env, au = FS.env.audio;
    $('#fenv').innerHTML = `<div class="row wrap" style="gap:6px">${FS.env.LIST.map((e) => `<button class="chip ${cur === e.id ? 'on' : ''}" data-act="env" data-v="${e.id}" title="${esc(e.desc)}">${esc(e.name)}</button>`).join('')}</div>
      <div class="row" style="margin-top:14px;gap:10px"><button class="btn sm ${au.on ? 'pri' : ''}" data-act="sound-toggle">${au.on ? '■ Stop ambience' : '♪ Play ambience'}</button><button class="icon-btn" data-act="mute" aria-label="Mute" title="Mute (M)">${s.settings.muted ? '🔇' : '🔊'}</button><input type="range" min="0" max="100" value="${Math.round(s.settings.volume * 100)}" data-inp="volume" aria-label="Volume"></div>
      <p class="sub" style="font-size:11px;margin-top:8px">Audio is generated in your browser and only starts when you press play.</p>`;
    const hist = s.sessions.filter((x) => x.status === 'completed' || x.status === 'abandoned').sort((a, b) => (b.completedAt || b.startedAt) - (a.completedAt || a.startedAt)).slice(0, 7);
    $('#fhist').innerHTML = hist.map((x) => { const b = s.buildings.find((q) => q.id === x.buildingId); return `<div class="item"><span>${x.status === 'completed' ? '✅' : '✖️'}</span><div class="grow"><div class="t">${esc(x.task || 'Untitled focus')}</div><div class="m">${fmtDT(x.completedAt || x.startedAt)} · ${fmtMin(x.durationMin)}${b ? ' · ' + esc(b.name) : ' · no building'}</div></div>${b ? rarTag(b.rarity) : '<span class="tag r-common">Abandoned</span>'}</div>`; }).join('') || '<div class="empty">Completed and abandoned sessions appear here.</div>';
  }
  ui.pages.focus = {
    render() {
      const s = S();
      return `<div class="row between wrap" style="margin-bottom:16px"><div><div class="eyebrow">Focus</div><h1>One session. One building.</h1></div><button class="btn" data-act="zen" title="Fullscreen (F)">⛶ Fullscreen</button></div>
      <div class="grid focusgrid"><div class="card timerwrap ${s.settings.env !== 'none' ? 'env' : ''}" id="tbox"><canvas class="envc" id="envc"></canvas>
        <button class="icon-btn zenx" data-act="zen" aria-label="Exit fullscreen">✕</button>
        <div class="eyebrow" id="ftype"></div>
        <input id="task" class="taskin" type="text" maxlength="120" placeholder="What are you focusing on?" value="${esc(s.timer.task)}" data-inp="task" aria-label="Current task">
        <div class="ring"><svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="92" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="8"/><circle id="tm-ring" cx="100" cy="100" r="92" fill="none" stroke="var(--cyan)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C}" style="filter:drop-shadow(0 0 8px currentColor);transition:stroke-dashoffset .3s linear"/></svg><div class="time"><b id="tm-time">00:00</b><span id="tm-lbl"></span></div></div>
        <div class="dots" id="fdots"></div><div class="row wrap" id="fctl" style="justify-content:center"></div><div class="row wrap" id="fpre" style="justify-content:center;gap:6px"></div></div>
        <div class="col"><div class="card"><h2>Environment</h2><div id="fenv"></div></div><div class="card"><h2>Session history</h2><div class="list" id="fhist"></div></div></div></div>`;
    },
    mount() {
      this.ev = new FS.env.EnvView($('#envc')); this.ev.set(S().settings.env); this.env = S().settings.env;
      $('#tbox').classList.toggle('zen', ui.zen);
      focusControls(); focusSide();
    },
    update() { if (!$('#tbox')) return; const e = S().settings.env; if (e !== this.env) { this.env = e; this.ev.set(e); $('#tbox').classList.toggle('env', e !== 'none'); } focusControls(); focusSide(); ui.paintTimer(); },
    unmount() { if (this.ev) { this.ev.destroy(); this.ev = null; } },
  };
  const A = ui.ACT;
  A['timer-toggle'] = () => {
    const st = E.timer.view().status;
    if (st === 'idle') { const t = $('#task'); E.timer.start(t ? t.value : S().timer.task); } else if (st === 'running') E.timer.pause(); else E.timer.resume();
    if (E.timer.view().status === 'running' && ui.route !== 'focus') ui.toast('Timer running');
  };
  A['timer-reset'] = () => {
    const v = E.timer.view();
    if (v.type === 'focus') ui.confirm('Reset this session?', 'An unfinished focus session is logged as abandoned and does not create a building.', 'Reset session', () => E.timer.reset());
    else E.timer.reset();
  };
  A['timer-skip'] = () => E.timer.skipBreak();
  A.preset = (el) => { const v = el.dataset.v; if (v === 'custom') store.update((s) => { s.settings.preset = 'custom'; }); else E.timer.setPreset(v); };
  A.zen = () => { if (ui.route !== 'focus') { ui.go('focus'); setTimeout(() => ui.setZen(true), 30); } else ui.setZen(!ui.zen); };
  A.env = (el) => {
    store.update((s) => { s.settings.env = el.dataset.v; });
    if (FS.env.audio.on) FS.env.audio.start(el.dataset.v);
  };
  A['sound-toggle'] = () => {
    const au = FS.env.audio;
    if (au.on) au.stop(); else if (!au.start(S().settings.env)) ui.toast('Pick an environment first (or audio is unsupported).');
    focusSide();
  };
  A.mute = () => { store.update((s) => { s.settings.muted = !s.settings.muted; }); FS.env.audio.setVolume(); };
  ui.INP.volume = (el) => { S().settings.volume = el.value / 100; FS.env.audio.setVolume(); store.save(); };
  ui.INP.task = (el) => { if (E.timer.view().status === 'idle') { S().timer.task = el.value.slice(0, 120); store.save(); } };
  ui.CHG['set-num'] = (el) => {
    const k = el.dataset.k, v = Math.max(+el.dataset.min, Math.min(+el.dataset.max, Math.round(+el.value) || +el.dataset.min));
    store.update((s) => { s.settings[k] = v; if (['focus', 'short', 'long'].includes(k)) s.settings.preset = 'custom'; });
    E.timer.applySettings();
  };

  /* ---------------- City ---------------- */
  function cityHud(pg) {
    const s = S(), cs = E.stats.city(), cv = pg.cv, a = s.settings.ambience;
    const chips = ['<button class="chip" data-act="city-fit">All</button>'].concat(Array.from({ length: s.city.unlocked }, (_, i) => `<button class="chip" data-act="district" data-i="${i}">${esc(E.layout.districtName(i))}</button>`)).join('');
    const sample=!!cv?.showcase;
    $('#chud').innerHTML = `<div class="hud tl"><div class="harbor-title"><h1>${sample?'Meridian Harbor':cs.districts===1?esc(E.layout.districtName(0)):'Your city'}</h1><p>${sample?'Model district · architectural preview':`${esc(cs.stage)} · ${cs.total} ${cs.total===1?'building':'buildings'} · ${cs.districts} ${cs.districts===1?'district':'districts'}`}</p></div></div>
      <div class="hud tr"><button class="icon-btn glass" data-act="city-zoom" data-f="1.3" aria-label="Zoom in">+</button><button class="icon-btn glass" data-act="city-zoom" data-f="0.77" aria-label="Zoom out">−</button><button class="icon-btn glass" data-act="city-fit" aria-label="Fit city" title="Fit">⤢</button><button class="icon-btn glass" data-act="city-collection" aria-label="Building collection" title="Collection">▦</button><button class="icon-btn glass" data-act="city-amb" aria-label="Ambience" title="Ambience">☾</button></div>
      <div class="hud bl"><button class="chip harbor-switch" data-act="city-showcase" aria-pressed="${sample}">${sample?'← Your city':'Tour model district ↗'}</button>${sample?'':chips}</div>
      ${ui.ambOpen ? `<div class="glass" style="position:absolute;z-index:5;right:60px;top:14px;padding:14px;width:250px"><h3 style="margin-bottom:8px">City ambience</h3>
        ${[['traffic', 'Ground traffic'], ['flying', 'Flying cars'], ['lights', 'Window lights'], ['animations', 'Animations']].map((r) => `<div class="setrow" style="padding:6px 0"><span>${r[1]}</span><label class="switch"><input type="checkbox" ${a[r[0]] ? 'checked' : ''} data-chg="amb" data-k="${r[0]}"><i></i></label></div>`).join('')}
        <label class="f" style="margin-top:8px">Weather<select data-chg="amb" data-k="weather">${['off', 'rain', 'fog', 'storm'].map((o) => `<option ${a.weather === o ? 'selected' : ''}>${o}</option>`).join('')}</select></label>
        <label class="f" style="margin-top:8px">Day / night<select data-chg="amb" data-k="daynight">${[['real', 'Real local time'], ['sim', 'Simulated cycle'], ['day', 'Day'], ['dusk', 'Evening'], ['night', 'Night']].map((o) => `<option value="${o[0]}" ${a.daynight === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></label></div>` : ''}
      ${cs.total===0&&!sample?'<div class="harbor-empty"><p>One focus session builds your first address.</p><button class="btn sm" data-act="goto" data-v="focus">Start Focus →</button></div>':''}`;
    if (cv) cv.dirty = true;
  }
  function detail(b) {
    const box = $('#cdetail'); if (!box) return;
    if (!b) { box.innerHTML = ''; return; }
    const R = E.RARITY[b.rarity], d = E.design(b.design);
    if(b.sample){
      box.innerHTML=`<div class="glass detail"><div class="row between">${rarTag(b.rarity)}<button class="icon-btn" data-act="close-detail" aria-label="Close">✕</button></div><div class="dmin"><canvas id="dprevb"></canvas></div><h2>${esc(d.name)}</h2><p>${esc(d.desc)}</p><p class="sub">Model exhibit · ${esc(d.cat)}</p></div>`;
      FS.drawPreview($('#dprevb'),b.design,b.rarity,130);return;
    }
    box.innerHTML = `<div class="glass detail"><div class="row between"><span class="tag r-${b.rarity}">${R.name}</span><button class="icon-btn" data-act="close-detail" aria-label="Close">✕</button></div>
      <div class="dmin" style="margin-top:10px"><canvas id="dprevb"></canvas></div><h2 style="margin-bottom:2px">${esc(b.name)}</h2><p class="sub" style="font-size:12px;margin-bottom:10px">${esc(d ? d.desc : '')}</p>
      <dl class="kv"><dt>Category</dt><dd>${esc(b.category)}</dd><dt>District</dt><dd>${esc(b.district)}</dd><dt>Footprint</dt><dd>${b.w}×${b.h} · (${b.x}, ${b.y})</dd><dt>Constructed</dt><dd>${fmtDT(b.builtAt)}</dd><dt>Focus task</dt><dd>${esc(b.task || 'Untitled focus')}</dd><dt>Session length</dt><dd>${fmtMin(b.durationMin)}</dd><dt>Session ID</dt><dd style="font:600 11px var(--mono)">${esc(String(b.sessionId).slice(-8))}</dd></dl></div>`;
    FS.drawPreview($('#dprevb'), b.design, b.rarity, 130);
  }
  ui.pages.city = {
    bleed: true,
    render() { return `<div class="cityshell" id="cshell"><canvas id="ccv" aria-label="Angled waterfront city. Drag to pan, scroll or pinch to zoom, and select a building to inspect it."></canvas><div id="chud"></div><div id="cdetail"></div></div>`; },
    mount() {
      this.cv = new FS.CityView($('#ccv'), { interactive: true, onSelect: detail });
      const id = ui.constructId; ui.constructId = null;
      const b = id && S().buildings.find((x) => x.id === id);
      cityHud(this);
      if (b) this.cv.construct(b, () => ui.toast(`<span class="ic">🏙️</span><div><b>${esc(b.name)} online</b><div>${S().buildings.length === 1 ? 'Your first building is standing' : S().buildings.length + ' buildings in your city'}</div></div>`));
      this.cv.start(); ui.cityPage = this;
    },
    update() { if (!this.cv) return; cityHud(this); },
    unmount() { if (this.cv) { this.cv.destroy(); this.cv = null; } ui.cityPage = null; },
  };
  A['city-zoom'] = (el) => { const cv = ui.cityPage && ui.cityPage.cv; if (cv) cv.zoomBy(+el.dataset.f); };
  A['city-fit'] = () => { const cv = ui.cityPage && ui.cityPage.cv; if (cv) cv.fit(); };
  A['city-showcase']=()=>{const pg=ui.cityPage;if(pg?.cv){pg.cv.setShowcase(!pg.cv.showcase);cityHud(pg);}};
  A.district = (el) => { const cv = ui.cityPage && ui.cityPage.cv; if (cv) cv.focusBlock(+el.dataset.i); };
  A['close-detail'] = () => { const cv = ui.cityPage && ui.cityPage.cv; if (cv) cv.select(null); else detail(null); };
  A['city-amb'] = () => { ui.ambOpen = !ui.ambOpen; if (ui.cityPage) cityHud(ui.cityPage); };
  ui.CHG.amb = (el) => { const k = el.dataset.k; store.update((s) => { s.settings.ambience[k] = el.type === 'checkbox' ? el.checked : el.value; }); };
  A['city-collection'] = () => {
    const s = S(), own = {}; s.buildings.forEach((b) => { own[b.design] = (own[b.design] || 0) + 1; });
    const found = E.DESIGNS.filter((d) => own[d.key]).length;
    ui.overlay(`<div class="modal" style="width:min(760px,95vw)"><div class="row between"><h2>Building collection <span class="sub" style="font-size:13px">${found}/${E.DESIGNS.length} discovered</span></h2><button class="icon-btn" data-act="close-overlay" aria-label="Close">✕</button></div>
      ${E.CATEGORIES.map((c) => `<h3 style="margin:14px 0 8px" class="sub">${esc(c)}</h3><div class="row wrap" style="gap:10px">${E.DESIGNS.filter((d) => d.cat === c).map((d) => `<div style="width:110px;text-align:center;${own[d.key] ? '' : 'opacity:.4;filter:grayscale(.7)'}" title="${esc(d.desc)}"><div class="dmin" style="margin:0 0 6px"><canvas data-d="${d.key}" data-r="${d.rar}"></canvas></div><div style="font-size:11px;font-weight:700">${esc(d.name)}</div><div>${rarTag(d.rar)}</div><div class="sub" style="font-size:11px">${own[d.key] ? '×' + own[d.key] : 'undiscovered'}</div></div>`).join('')}</div>`).join('')}</div>`);
    doc.querySelectorAll('#overlay canvas[data-d]').forEach((c) => FS.drawPreview(c, c.dataset.d, c.dataset.r, 108));
  };
})(window);
