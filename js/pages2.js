/* FlowState pages (2/2): Missions, Progress (+achievements), Settings */
(function (root) {
  const FS = root.FS, ui = FS.ui, E = ui.E, store = ui.store, S = ui.S, $ = ui.$, esc = ui.esc, doc = document;
  const { fmtMin, fmtDT, fmtDay } = ui, A = ui.ACT, CH = FS.charts;
  const D = E.DIFFICULTY;
  const rarTag = (r) => `<span class="tag r-${r}">${E.RARITY[r] ? E.RARITY[r].name : r}</span>`;
  let popId = null;

  /* ---------------- Missions ---------------- */
  function card(m) {
    const st = E.missions.state(m), meas = m.target > 0, pct = meas ? Math.min(100, Math.round((st.progress / m.target) * 100)) : 0;
    const off = !st.due, dead = st.expired;
    let act;
    if (st.done) act = '<div class="mcheck" aria-label="Completed">✓</div>';
    else if (off || dead) act = '<div class="mcheck" style="opacity:.4">–</div>';
    else if (meas) act = `<div class="col" style="gap:6px;align-items:stretch"><button class="btn sm" data-act="mission-prog" data-id="${m.id}" data-n="1">+1</button>${m.target > 5 ? `<button class="btn sm" data-act="mission-prog" data-id="${m.id}" data-n="5">+5</button>` : ''}<button class="btn sm ghost" data-act="mission-prog" data-id="${m.id}" data-n="${m.target}" title="Fill to target">Done</button></div>`;
    else act = `<button class="mcheck" data-act="mission-complete" data-id="${m.id}" aria-label="Complete ${esc(m.title)}"></button>`;
    const dk = S().completions.filter((c) => c.missionId === m.id).map((c) => c.day);
    const sk = m.category === 'daily' ? E.streakOf(dk).current : 0;
    const meta = [`<span class="d-${m.difficulty}">${D[m.difficulty].label}</span>`, m.category === 'daily' && m.recurrence !== 'daily' ? m.recurrence : '', m.deadline ? 'due ' + fmtDay(E.date.parseKey(m.deadline)) : '', sk > 1 ? '🔥 ' + sk + '-day streak' : '', off ? 'rest day' : '', dead ? 'expired' : ''].filter(Boolean).join(' · ');
    return `<div class="mcard ${st.done ? 'done' : ''} ${popId === m.id ? 'pop' : ''}" style="${dead || off ? 'opacity:.55' : ''}">${act}<div class="grow" style="flex:1;min-width:0"><div class="t" style="font-weight:700">${esc(m.title)}</div>${m.description ? `<div class="m sub" style="font-size:12px">${esc(m.description)}</div>` : ''}<div class="m" style="font-size:12px;color:var(--mut)">${meta}</div>${meas ? `<div class="row" style="gap:8px;margin-top:6px"><div class="bar" style="flex:1"><i style="width:${st.done ? 100 : pct}%"></i></div><span class="sub" style="font:600 11px var(--mono)">${st.done ? m.target : st.progress}/${m.target} ${esc(m.unit)}</span></div>` : ''}</div><div class="xp">+${m.xp} XP</div><button class="icon-btn" data-act="mission-del" data-id="${m.id}" aria-label="Archive mission" title="Archive" style="width:28px;height:28px;font-size:11px">✕</button></div>`;
  }
  ui.pages.missions = {
    render() {
      const s = S(), lv = E.levelInfo(s.xp.total), mt = E.stats.missionTotals();
      const by = (c) => s.missions.filter((m) => !m.archived && m.category === c);
      const sec = (c, title, sub) => { const l = by(c); return `<div class="card" style="margin-top:16px"><h2>${title} <span class="sub" style="font:500 12px var(--sans)">${sub}</span></h2><div class="list">${l.map(card).join('') || '<div class="empty">No missions here yet.</div>'}</div></div>`; };
      const hist = s.completions.slice().sort((a, b) => b.at - a.at).slice(0, 10);
      popId = popId; const out = `<div class="row between wrap" style="margin-bottom:16px"><div><div class="eyebrow">Missions</div><h1>Habits are quests.</h1></div><button class="btn pri" data-act="mission-new">＋ New mission <kbd style="opacity:.6;font:700 10px var(--mono)">N</kbd></button></div>
      <div class="grid g4 keep2"><div class="card"><div class="stat"><b>${lv.level}</b><span>${esc(lv.title)}</span></div><div class="bar" style="margin-top:8px"><i style="width:${(lv.pct * 100).toFixed(1)}%"></i></div><div class="sub" style="font:600 11px var(--mono);margin-top:4px">${lv.into}/${lv.need} XP</div></div>
        <div class="card"><div class="stat"><b>${mt.streak}d</b><span>Momentum streak (best ${mt.bestStreak}d)</span></div></div>
        <div class="card"><div class="stat"><b>${mt.weekPct}%</b><span>Daily completion · 7 days</span></div></div>
        <div class="card"><div class="stat"><b style="color:var(--amber)">${mt.todayXp}</b><span>XP today · ${mt.total} total missions</span></div></div></div>
      ${sec('daily', 'Daily missions', 'reset every local day')}${sec('weekly', 'Weekly missions', 'progress across the week (resets Monday)')}${sec('side', 'Side quests', 'one-time tasks with optional deadlines')}
      <div class="card" style="margin-top:16px"><h2>Completion history</h2><div class="list">${hist.map((c) => `<div class="item"><span>✅</span><div class="grow"><div class="t">${esc(c.title)}</div><div class="m">${fmtDT(c.at)} · ${c.category}</div></div><b style="color:var(--amber);font:800 12px var(--mono)">+${c.xp} XP</b></div>`).join('') || '<div class="empty">Your completed missions will appear here.</div>'}</div></div>
      <p class="sub" style="margin-top:12px;font-size:12px">Missions are the only source of XP. Pomodoros build your city; they never award XP. Missing a day pauses momentum — it never resets your level.</p>`;
      return out;
    },
    mount() { popId = null; },
  };
  const grab = (el) => el.getBoundingClientRect();
  A['mission-complete'] = (el) => { const rect = grab(el), id = el.dataset.id; popId = id; ui.missionResult(E.missions.complete(id), rect); };
  A['mission-prog'] = (el) => {
    const rect = grab(el), id = el.dataset.id, m = S().missions.find((x) => x.id === id); if (!m) return;
    const st = E.missions.state(m), n = Math.min(+el.dataset.n, m.target - st.progress);
    if (n <= 0) return; popId = id; ui.missionResult(E.missions.addProgress(id, n), rect);
  };
  A['mission-del'] = (el) => { const m = S().missions.find((x) => x.id === el.dataset.id); if (m) ui.confirm('Archive mission?', `"${m.title}" will be hidden. Its completion history and earned XP are kept.`, 'Archive', () => E.missions.remove(m.id)); };

  const MM = { category: 'daily', difficulty: 'medium', xpTouched: false };
  function mmSync() {
    doc.querySelectorAll('[data-act="mm-cat"]').forEach((b) => b.classList.toggle('on', b.dataset.v === MM.category));
    doc.querySelectorAll('[data-act="mm-dif"]').forEach((b) => b.classList.toggle('on', b.dataset.v === MM.difficulty));
    $('#mm-rec').style.display = MM.category === 'daily' ? '' : 'none'; $('#mm-dl').style.display = MM.category === 'side' ? '' : 'none';
    if (!MM.xpTouched) $('#mm-xp').value = D[MM.difficulty].xp;
  }
  A['mission-new'] = () => {
    Object.assign(MM, { category: 'daily', difficulty: 'medium', xpTouched: false });
    ui.overlay(`<div class="modal" role="dialog" aria-modal="true"><h2>New mission</h2><div class="col" style="gap:12px">
      <label class="f">Title<input type="text" id="mm-title" maxlength="80" placeholder="e.g. Read for 20 minutes"></label>
      <label class="f">Description (optional)<textarea id="mm-desc" rows="2" maxlength="240"></textarea></label>
      <div><div class="sub" style="font-size:12px;font-weight:600;margin-bottom:5px">Type</div><div class="row wrap" style="gap:6px">${[['daily', 'Daily'], ['weekly', 'Weekly'], ['side', 'Side quest']].map((c) => `<button class="chip" data-act="mm-cat" data-v="${c[0]}">${c[1]}</button>`).join('')}</div></div>
      <div><div class="sub" style="font-size:12px;font-weight:600;margin-bottom:5px">Difficulty</div><div class="row wrap" style="gap:6px">${Object.keys(D).map((k) => `<button class="chip" data-act="mm-dif" data-v="${k}">${D[k].label} · ${D[k].xp}</button>`).join('')}</div></div>
      <div class="grid g2" style="gap:12px"><label class="f">XP reward<input type="number" id="mm-xp" min="1" max="1000" data-inp="mm-xp"></label><label class="f" id="mm-rec">Repeats<select id="mm-recv"><option value="daily">Every day</option><option value="weekdays">Weekdays</option><option value="weekends">Weekends</option></select></label><label class="f" id="mm-dl">Deadline (optional)<input type="date" id="mm-dlv"></label></div>
      <div class="grid g2" style="gap:12px"><label class="f">Measurable target (optional)<input type="number" id="mm-tg" min="0" max="9999" placeholder="e.g. 20"></label><label class="f">Unit<input type="text" id="mm-un" maxlength="16" placeholder="min, pages, glasses…"></label></div>
      <div class="row" style="justify-content:flex-end"><button class="btn" data-act="close-overlay">Cancel</button><button class="btn pri" data-act="mission-save">Accept mission</button></div></div></div>`);
    mmSync(); setTimeout(() => { const t = $('#mm-title'); if (t) t.focus(); }, 30);
  };
  A['mm-cat'] = (el) => { MM.category = el.dataset.v; mmSync(); };
  A['mm-dif'] = (el) => { MM.difficulty = el.dataset.v; mmSync(); };
  ui.INP['mm-xp'] = () => { MM.xpTouched = true; };
  A['mission-save'] = () => {
    const title = $('#mm-title').value.trim();
    if (!title) { $('#mm-title').focus(); $('#mm-title').style.borderColor = 'var(--mag)'; return; }
    const m = E.missions.create({ title, description: $('#mm-desc').value, category: MM.category, difficulty: MM.difficulty, xp: $('#mm-xp').value, recurrence: $('#mm-recv').value, deadline: $('#mm-dlv').value || null, target: $('#mm-tg').value, unit: $('#mm-un').value });
    ui.closeOverlay(); ui.toast(`<span class="ic">🎯</span><div><b>Mission accepted</b><div>${esc(m.title)} · +${m.xp} XP</div></div>`);
  };

  /* ---------------- Progress ---------------- */
  ui.pages.progress = {
    render() {
      const s = S(), ft = E.stats.focusTotals(), mt = E.stats.missionTotals(), cs = E.stats.city(), R = ui.range;
      const days = E.stats.focusByDay(R);
      const lbl = (d) => d.date.toLocaleDateString(undefined, R <= 7 ? { weekday: 'short' } : { day: 'numeric' });
      const today = new Date(), dow = (today.getDay() + 6) % 7, N = 19 * 7 + dow + 1, hm = E.stats.focusByDay(N);
      const lvl = (d) => { const sc = d.min + d.missions * 12; return sc === 0 ? 0 : sc < 25 ? 1 : sc < 60 ? 2 : sc < 120 ? 3 : 4; };
      const heat = CH.heat(hm.map((d) => ({ v: lvl(d), tip: `${d.key}: ${Math.round(d.min)} min focus, ${d.count} pomodoros, ${d.missions} missions` })), 0);
      let cum = 0; const byDay = {}; cs.sorted.forEach((b) => { const k = E.date.dayKey(new Date(b.builtAt)); byDay[k] = (byDay[k] || 0) + 1; });
      const growth = Object.keys(byDay).sort().map((k) => { cum += byDay[k]; return { label: k.slice(5), value: cum, tip: k + ': ' + cum + ' buildings' }; });
      const rc = { common: '#94A3B8', rare: '#438BFF', epic: '#A855F7', legendary: '#FBBF24' };
      const catColors = ['#00E5FF', '#438BFF', '#A855F7', '#EC4899', '#34D399', '#FBBF24', '#94A3B8', '#F97316'];
      const lvl2 = E.levelInfo(s.xp.total);
      const ach = E.ACHIEVEMENTS, un = ach.filter((a) => s.achievements[a.id]).length;
      return `<div class="row between wrap" style="margin-bottom:16px"><div><div class="eyebrow">Progress</div><h1>Everything here is real, stored data.</h1></div><div class="row" style="gap:6px">${[7, 14, 30].map((r) => `<button class="chip ${R === r ? 'on' : ''}" data-act="range" data-v="${r}">${r} days</button>`).join('')}</div></div>
      <div class="grid g4 keep2"><div class="card"><div class="stat"><b>${(ft.totalMin / 60).toFixed(1)}h</b><span>Total focus</span></div></div><div class="card"><div class="stat"><b>${ft.count}</b><span>Completed Pomodoros</span></div></div><div class="card"><div class="stat"><b>${fmtMin(ft.avgMin)}</b><span>Avg session</span></div></div><div class="card"><div class="stat"><b>${ft.bestStreak}d</b><span>Longest focus streak</span></div></div></div>
      <div class="grid g2" style="margin-top:16px"><div class="card"><h2>Focus time · last ${R} days</h2>${CH.bars(days.map((d) => ({ label: lbl(d), value: Math.round(d.min), show: Math.round(d.min), tip: d.key + ': ' + Math.round(d.min) + ' min · ' + d.count + ' pomodoros' })), { aria: 'Focus minutes per day' })}<div class="row wrap" style="gap:18px;margin-top:10px"><span class="sub">Today <b style="color:var(--txt)">${fmtMin(ft.todayMin)}</b></span><span class="sub">Week <b style="color:var(--txt)">${fmtMin(ft.weekMin)}</b></span><span class="sub">Month <b style="color:var(--txt)">${fmtMin(ft.monthMin)}</b></span><span class="sub">Abandoned <b style="color:var(--txt)">${ft.abandoned}</b></span></div></div>
        <div class="card"><h2>XP earned · last ${R} days</h2>${CH.line(days.map((d) => ({ label: lbl(d), value: d.xp, tip: d.key + ': ' + d.xp + ' XP · ' + d.missions + ' missions' })), { color: '#FBBF24', aria: 'XP per day' })}<div class="row wrap" style="gap:18px;margin-top:10px"><span class="sub">Missions <b style="color:var(--txt)">${mt.total}</b></span><span class="sub">Total XP <b style="color:var(--amber)">${s.xp.total}</b></span><span class="sub">Level <b style="color:var(--txt)">${lvl2.level}</b></span><span class="sub">Week completion <b style="color:var(--txt)">${mt.weekPct}%</b></span></div></div></div>
      <div class="card" style="margin-top:16px"><h2>Activity heatmap <span class="sub" style="font:500 12px var(--sans)">focus + missions · last 20 weeks</span></h2>${heat}</div>
      <div class="grid g2" style="margin-top:16px"><div class="card"><h2>Most consistent habits</h2><div class="list">${mt.per.slice(0, 5).map((p) => `<div class="item"><div class="grow"><div class="t">${esc(p.mission.title)}</div><div class="m">${p.count} completions · best streak ${p.best}d</div></div><span class="tag r-rare">${p.streak}d now</span></div>`).join('') || '<div class="empty">Complete missions to see your most consistent habits.</div>'}</div></div>
        <div class="card"><h2>City</h2><div class="row" style="gap:24px;margin-bottom:10px"><div class="stat"><b>${cs.total}</b><span>Buildings</span></div><div class="stat"><b>${cs.districts}</b><span>Districts</span></div><div class="stat"><b style="font-size:16px;line-height:2">${cs.stage}</b><span>Stage</span></div></div>${CH.donut(Object.keys(cs.byRar).map((k) => ({ label: E.RARITY[k].name, value: cs.byRar[k], color: rc[k] })), { center: 'buildings', aria: 'Buildings by rarity' })}</div></div>
      <div class="grid g2" style="margin-top:16px"><div class="card"><h2>Buildings by category</h2>${CH.donut(E.CATEGORIES.map((c, i) => ({ label: c, value: cs.byCat[c] || 0, color: catColors[i % catColors.length] })), { center: 'buildings', aria: 'Buildings by category' })}</div><div class="card"><h2>Buildings constructed over time</h2>${growth.length ? CH.line(growth, { color: '#A855F7', aria: 'Cumulative buildings' }) : '<div class="empty">Complete Pomodoros to chart your city growth.</div>'}</div></div>
      <div class="card" style="margin-top:16px"><h2>Achievements <span class="sub" style="font:600 12px var(--mono)">${un}/${ach.length}</span></h2><div class="grid g3" style="gap:10px">${ach.map((a) => { const t = s.achievements[a.id]; return `<div class="ach ${t ? 'un' : 'lock'}"><div class="ic">${a.icon}</div><div style="min-width:0"><div class="row" style="gap:8px"><b>${esc(a.name)}</b>${rarTag(a.rarity)}</div><div class="sub" style="font-size:12px">${esc(a.desc)}</div><div class="sub" style="font:600 11px var(--mono);margin-top:3px">${t ? 'Unlocked ' + fmtDay(t) : '🔒 Locked'}</div></div></div>`; }).join('')}</div></div>`;
    },
  };
  A.range = (el) => { ui.range = +el.dataset.v; ui.refresh(); };

  /* ---------------- Settings ---------------- */
  const setPath = (k, v) => { const p = k.split('.'); let o = S().settings; while (p.length > 1) o = o[p.shift()]; o[p[0]] = v; };
  const sw = (k, on) => `<label class="switch"><input type="checkbox" ${on ? 'checked' : ''} data-chg="set-chk" data-k="${k}"><i></i></label>`;
  ui.pages.settings = {
    render() {
      const s = S(), st = s.settings, a = st.ambience, tot = Object.values(st.rarity).reduce((x, y) => x + y, 0) || 1;
      const num = (k, lab, min, max) => `<label class="f">${lab}<input type="number" min="${min}" max="${max}" value="${st[k]}" data-chg="set-num" data-k="${k}" data-min="${min}" data-max="${max}"></label>`;
      return `<div style="margin-bottom:16px"><div class="eyebrow">Settings</div><h1>Tune your world.</h1></div>
      <div class="grid g2"><div class="card"><h2>Profile</h2><label class="f">Display name<input type="text" maxlength="24" value="${esc(s.profile.name)}" data-chg="name"></label></div>
        <div class="card"><h2>Timer</h2><div class="row wrap" style="gap:6px;margin-bottom:12px">${[['standard', 'Standard 25/5'], ['extended', 'Extended 50/10'], ['deep', 'Deep Work 90/15'], ['custom', 'Custom']].map((p) => `<button class="chip ${st.preset === p[0] ? 'on' : ''}" data-act="preset" data-v="${p[0]}">${p[1]}</button>`).join('')}</div>
        <div class="grid g2" style="gap:10px">${num('focus', 'Focus (min)', 1, 180)}${num('short', 'Short break (min)', 1, 60)}${num('long', 'Long break (min)', 1, 90)}${num('sessionsBeforeLong', 'Sessions before long break', 1, 12)}</div>
        <div class="setrow"><div>Auto-start breaks<small>Begin the break the moment focus ends</small></div>${sw('autoBreak', st.autoBreak)}</div><div class="setrow"><div>Auto-start next focus<small>Only right after a break ends</small></div>${sw('autoFocus', st.autoFocus)}</div>
        <div class="setrow"><div>Browser notifications<small>Asks permission when enabled</small></div>${sw('notifications', st.notifications)}</div><div class="setrow"><div>Chimes<small>Completion sounds (never autoplays ambience)</small></div>${sw('sound', st.sound)}</div></div></div>
      <div class="grid g2" style="margin-top:16px"><div class="card"><h2>Building rarity odds</h2><p class="sub" style="margin-bottom:8px;font-size:12px">Every Pomodoro always awards exactly one building. Rarity is cosmetic only.</p>
        ${['common', 'rare', 'epic', 'legendary'].map((k) => `<div class="setrow" style="gap:10px"><span style="width:84px">${rarTag(k)}</span><input type="range" min="0" max="100" value="${st.rarity[k]}" data-inp="rar" data-chg="rar" data-k="${k}"><b id="rp-${k}" style="width:48px;text-align:right;font:700 12px var(--mono)">${((st.rarity[k] / tot) * 100).toFixed(1)}%</b></div>`).join('')}<button class="btn sm" style="margin-top:10px" data-act="rar-reset">Reset to 60 / 25 / 12 / 3</button></div>
        <div class="card"><h2>City ambience</h2>${[['traffic', 'Ground traffic'], ['flying', 'Flying cars'], ['lights', 'Window lights & signs'], ['animations', 'Animations (off = static, saves battery)']].map((r) => `<div class="setrow"><span>${r[1]}</span>${sw('ambience.' + r[0], a[r[0]])}</div>`).join('')}
        <div class="grid g2" style="gap:10px;margin-top:10px"><label class="f">Weather<select data-chg="set-sel" data-k="ambience.weather">${['off', 'rain', 'fog', 'storm'].map((o) => `<option ${a.weather === o ? 'selected' : ''}>${o}</option>`).join('')}</select></label>
        <label class="f">Day / night<select data-chg="set-sel" data-k="ambience.daynight">${[['real', 'Real local time'], ['sim', 'Simulated cycle'], ['day', 'Day'], ['dusk', 'Evening'], ['night', 'Night']].map((o) => `<option value="${o[0]}" ${a.daynight === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></label>
        <label class="f">Focus environment<select data-chg="set-sel" data-k="env">${FS.env.LIST.map((e) => `<option value="${e.id}" ${st.env === e.id ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</select></label></div></div></div>
      <div class="card" style="margin-top:16px"><h2>Data</h2><p class="sub" style="margin-bottom:12px">Everything is stored locally in this browser (save format v${FS.VERSION}). No account, no server.</p><div class="row wrap"><button class="btn" data-act="export">⬇ Export JSON</button><button class="btn" data-act="import">⬆ Import JSON</button><input type="file" id="impf" accept="application/json,.json" hidden data-chg="import"><button class="btn danger" data-act="reset">Reset all data…</button></div></div>`;
    },
  };
  ui.CHG.name = (el) => store.update((s) => { s.profile.name = el.value.trim().slice(0, 24) || 'Operator'; });
  ui.CHG['set-chk'] = (el) => {
    const k = el.dataset.k;
    if (k === 'notifications' && el.checked) {
      if (!('Notification' in root)) { el.checked = false; return ui.toast('Notifications are not supported in this browser.'); }
      Notification.requestPermission().then((p) => { store.update((s) => { s.settings.notifications = p === 'granted'; }); if (p !== 'granted') ui.toast('Notification permission was not granted.'); });
      return;
    }
    store.update(() => setPath(k, el.checked));
  };
  ui.CHG['set-sel'] = (el) => store.update(() => setPath(el.dataset.k, el.value));
  ui.INP.rar = (el) => {
    const r = S().settings.rarity; r[el.dataset.k] = +el.value;
    if (Object.values(r).every((v) => v === 0)) { r.common = 1; el.value = el.dataset.k === 'common' ? 1 : 0; }
    const tot = Object.values(r).reduce((x, y) => x + y, 0);
    Object.keys(r).forEach((k) => { const e = $('#rp-' + k); if (e) e.textContent = ((r[k] / tot) * 100).toFixed(1) + '%'; });
    store.save();
  };
  ui.CHG.rar = () => store.notify();
  A['rar-reset'] = () => store.update((s) => { s.settings.rarity = { common: 60, rare: 25, epic: 12, legendary: 3 }; });
  A.export = () => {
    const b = new Blob([store.exportJSON()], { type: 'application/json' }), u = URL.createObjectURL(b), a = doc.createElement('a');
    a.href = u; a.download = 'flowstate-save-' + E.date.dayKey() + '.json'; doc.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000);
    ui.toast('<span class="ic">💾</span><div><b>Save exported</b></div>');
  };
  A.import = () => { const f = $('#impf'); if (f) f.click(); };
  ui.CHG.import = (el) => {
    const f = el.files && el.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => { try { store.importJSON(String(r.result)); ui.toast('<span class="ic">✅</span><div><b>Save imported</b></div>'); } catch (e) { ui.toast('<span class="ic">⚠️</span><div><b>Import failed</b><div>' + esc(e.message) + '</div></div>'); } };
    r.readAsText(f);
  };
  A.reset = () => {
    ui.overlay(`<div class="modal"><h2>Reset all data?</h2><p class="sub">This permanently deletes your city, missions, XP, history and settings. Type <b>RESET</b> to confirm.</p><input type="text" id="rst" placeholder="RESET" style="margin-top:12px"><div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" data-act="close-overlay">Cancel</button><button class="btn danger" data-act="reset-ok">Delete everything</button></div></div>`);
  };
  A['reset-ok'] = () => { if ($('#rst').value.trim() !== 'RESET') { $('#rst').style.borderColor = 'var(--mag)'; return; } ui.closeOverlay(); store.reset(); ui.toast('Data reset.'); };

  ui.boot();
})(window);
