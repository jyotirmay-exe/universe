/* FlowState UI core: router, chrome, overlays, toasts, timer loop, shortcuts */
(function (root) {
  const FS = root.FS, E = FS.engine, store = FS.store, doc = document;
  const S = () => store.state;
  const $ = (s, r = doc) => r.querySelector(s);
  const esc = FS.charts.esc, pad = E.date.pad;
  const fmtMin = (m) => { m = Math.round(m); return m < 60 ? m + 'm' : Math.floor(m / 60) + 'h' + (m % 60 ? ' ' + (m % 60) + 'm' : ''); };
  const fmtClock = (ms) => { const t = Math.ceil(ms / 1000); return pad(Math.floor(t / 60)) + ':' + pad(t % 60); };
  const fmtDT = (t) => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const fmtDay = (t) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const TYPE = { focus: 'Focus', short: 'Short break', long: 'Long break' };
  const TITLE = 'FlowState — Build Your Focus. Build Your World.';
  const ico = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  const NAV = [
    ['dashboard', 'Dashboard', 'Home', ico('<path d="M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z"/>')],
    ['focus', 'Focus', 'Focus', ico('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/>')],
    ['city', 'City', 'City', ico('<path d="M3 21V9l6-3v15M9 21V4l7 3v14M16 21v-9l5 2v7M3 21h18"/>')],
    ['missions', 'Missions', 'Missions', ico('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>')],
    ['progress', 'Progress', 'Stats', ico('<path d="M4 20V10M10 20V4M16 20v-7M2 20h20"/>')],
    ['settings', 'Settings', 'Settings', ico('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>')],
  ];
  const ui = (FS.ui = { pages: {}, ACT: {}, CHG: {}, INP: {}, S, E, store, $, esc, fmtMin, fmtClock, fmtDT, fmtDay, TYPE, ico, route: 'dashboard', zen: false, range: 14 });
  let cur = null;

  /* ---------- chrome ---------- */
  function chrome() {
    const lv = E.levelInfo(S().xp.total);
    const logo = '<svg width="30" height="30" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#0D1324"/><path d="M6 22h6v-8h5v-6h9v14" fill="none" stroke="#00E5FF" stroke-width="2.5"/></svg>';
    $('#side').innerHTML = `<div class="logo">${logo}<div>FLOWSTATE<small>Build Your Focus.</small></div></div>` +
      NAV.map((n, i) => `<a class="nav ${ui.route === n[0] ? 'on' : ''}" href="#/${n[0]}" aria-current="${ui.route === n[0] ? 'page' : 'false'}">${n[3]}<span>${n[1]}</span><kbd>${i + 1}</kbd></a>`).join('') +
      `<div class="sp"></div><div id="mini"></div><div class="player"><div class="lv"><div class="badge">${lv.level}</div><div><b>${esc(lv.title)}</b><small>${esc(S().profile.name)} · ${lv.into}/${lv.need} XP</small></div></div><div class="bar" style="margin-top:10px"><i style="width:${(lv.pct * 100).toFixed(1)}%"></i></div></div>`;
    $('#bottom').innerHTML = NAV.map((n) => `<a class="nav ${ui.route === n[0] ? 'on' : ''}" href="#/${n[0]}">${n[3]}<span>${n[2]}</span></a>`).join('');
    ui.miniKey = null;
  }

  /* ---------- router ---------- */
  function render() {
    const name = (location.hash.match(/^#\/(\w+)/) || [])[1];
    const key = ui.pages[name] ? name : 'dashboard';
    if (cur && cur.unmount) cur.unmount();
    if (ui.zen) ui.setZen(false);
    ui.route = key; cur = ui.pages[key];
    const pg = $('#page'); pg.className = cur.bleed ? 'bleed' : '';
    pg.innerHTML = cur.render(); chrome();
    if (cur.mount) cur.mount(pg);
    $('#main').scrollTop = 0; paintTimer();
  }
  ui.refresh = () => {
    if (!cur) return;
    const sc = $('#main').scrollTop;
    if (cur.unmount) cur.unmount();
    const pg = $('#page'); pg.innerHTML = cur.render(); chrome();
    if (cur.mount) cur.mount(pg);
    $('#main').scrollTop = sc; paintTimer();
  };
  ui.go = (name) => { if (location.hash === '#/' + name) render(); else location.hash = '#/' + name; };
  ui.cur = () => cur;
  store.subscribe(() => {
    applyBody(); chrome(); paintTimer();
    if (!cur) return;
    if (cur.update) cur.update(); else ui.refresh();
  });
  function applyBody() { doc.body.classList.toggle('noanim', !S().settings.ambience.animations); }

  /* ---------- toasts / overlays / effects ---------- */
  ui.toast = (html, cls = '') => {
    const t = doc.createElement('div'); t.className = 'toast ' + cls; t.innerHTML = html; t.onclick = () => t.remove();
    $('#toasts').appendChild(t); setTimeout(() => t.remove(), 5200);
  };
  ui.overlay = (html, dismiss = true) => { const o = $('#overlay'); o.innerHTML = html; o.dataset.dismiss = dismiss ? '1' : ''; };
  ui.closeOverlay = () => { $('#overlay').innerHTML = ''; };
  ui.overlayOpen = () => !!$('#overlay').firstChild;
  ui.confirm = (title, msg, okLabel, cb) => {
    ui.overlay(`<div class="modal" role="dialog" aria-modal="true"><h2>${esc(title)}</h2><p class="sub">${esc(msg)}</p><div class="row" style="justify-content:flex-end;margin-top:18px"><button class="btn" data-act="close-overlay">Cancel</button><button class="btn danger" data-act="confirm-ok">${esc(okLabel)}</button></div></div>`);
    ui.confirmCb = cb;
  };
  ui.xpFloat = (rect, text) => {
    const e = doc.createElement('div'); e.className = 'xpfloat'; e.textContent = text;
    e.style.left = (rect.left + rect.width / 2 - 30) + 'px'; e.style.top = (rect.top - 6) + 'px';
    doc.body.appendChild(e); setTimeout(() => e.remove(), 1300);
  };
  ui.confetti = (n = 60) => {
    const cols = ['#00E5FF', '#A855F7', '#EC4899', '#FBBF24', '#34D399', '#438BFF'];
    for (let i = 0; i < n; i++) {
      const c = doc.createElement('i'); c.className = 'confetti'; c.style.left = Math.random() * 100 + 'vw'; c.style.background = cols[i % cols.length];
      const d = 1.8 + Math.random() * 1.8; c.style.animationDuration = d + 's'; c.style.animationDelay = Math.random() * 0.6 + 's';
      doc.body.appendChild(c); setTimeout(() => c.remove(), (d + 0.8) * 1000);
    }
  };
  ui.achToasts = (list) => (list || []).forEach((a, i) => setTimeout(() => { ui.toast(`<span class="ic">${a.icon}</span><div><b>Achievement unlocked</b><div>${esc(a.name)}</div><small class="sub">${esc(a.desc)}</small></div>`, 'ach'); FS.env.beep([784, 988, 1175]); }, i * 700));
  ui.notify = (title, body) => {
    try { if (S().settings.notifications && 'Notification' in root && Notification.permission === 'granted') new Notification(title, { body }); } catch (e) { /* ignore */ }
  };

  ui.showReward = () => {
    const s = S(); const b = s.buildings.find((x) => x.id === s.pendingReveal); if (!b) return;
    const R = E.RARITY[b.rarity], d = E.design(b.design);
    ui.overlay(`<div class="reward" style="--rc:${R.color}"><div class="burst"></div><div class="burst b2"></div>
      <div class="eyebrow step">Pomodoro complete · +1 building</div>
      <h2 class="step" style="animation-delay:.25s;margin-top:6px">Your focus created something new.</h2>
      <div class="rcard"><canvas id="rv"></canvas><div class="tag r-${b.rarity}" style="margin-top:10px">${R.name}</div><h3 style="margin-top:6px;font-size:18px">${esc(b.name)}</h3><div class="sub">${esc(b.category)} · ${b.w}×${b.h} plot</div></div>
      <p class="sub step" style="animation-delay:1.3s;max-width:380px;margin:0 auto">${esc(d ? d.desc : '')}${b.task ? '<br><b style="color:#E6ECFA">Built from: ' + esc(b.task) + '</b>' : ''}</p>
      <div class="step" style="animation-delay:1.6s;margin-top:18px"><button class="btn pri" data-act="reward-go">Watch it rise in your city →</button></div></div>`, false);
    FS.drawPreview($('#rv'), b.design, b.rarity, 190);
    ui.confetti(b.rarity === 'legendary' ? 110 : b.rarity === 'epic' ? 60 : 24);
    FS.env.beep(b.rarity === 'legendary' ? [523, 659, 784, 1047, 1319] : [523, 784, 1047]);
  };
  ui.showLevelUp = (lu) => {
    const rw = (lu.rewards || []).map((r) => `<div class="item"><span>🎁</span><div class="grow t">${esc(r)}</div></div>`).join('');
    ui.overlay(`<div class="modal levelup" style="text-align:center"><div class="eyebrow">Level up</div><div class="lvnum">${lu.to}</div><h2>${esc(lu.title)}</h2><p class="sub">Your habits are building you.</p>${rw ? '<div class="list" style="margin:14px 0;text-align:left"><b class="sub">New cosmetics unlocked</b>' + rw + '</div>' : ''}<button class="btn pri" data-act="close-overlay">Continue</button></div>`, false);
    ui.confetti(90); FS.env.beep([523, 659, 784, 1047]);
  };
  // shared mission completion feedback (rect captured before the re-render)
  ui.missionResult = (r, rect) => {
    if (!r || r.xp == null) return;
    if (rect) ui.xpFloat(rect, '+' + r.xp + ' XP');
    FS.env.beep([587, 880]);
    ui.toast(`<span class="ic">✅</span><div><b>Mission complete</b><div>${esc(r.mission.title)} · +${r.xp} XP</div></div>`);
    ui.achToasts(r.achievements);
    if (r.levelUp) setTimeout(() => ui.showLevelUp(r.levelUp), 450);
  };

  /* ---------- timer loop ---------- */
  const C = 2 * Math.PI * 92;
  function paintTimer() {
    const v = E.timer.view();
    const tm = $('#tm-time'); if (tm) tm.textContent = fmtClock(v.remainingMs);
    const rg = $('#tm-ring'); if (rg) rg.style.strokeDashoffset = C * (1 - v.progress);
    const mk = v.status + v.type + (v.status === 'idle' ? '' : fmtClock(v.remainingMs));
    if (mk !== ui.miniKey) {
      ui.miniKey = mk; const m = $('#mini');
      if (m) m.innerHTML = v.status === 'idle' ? '' : `<a class="minitimer" href="#/focus" style="text-decoration:none;margin-bottom:10px"><span>${v.status === 'paused' ? 'PAUSED' : TYPE[v.type].toUpperCase()}</span><span>${fmtClock(v.remainingMs)}</span></a>`;
    }
    doc.title = v.status === 'idle' ? TITLE : `${fmtClock(v.remainingMs)} · ${TYPE[v.type]} — FlowState`;
  }
  ui.paintTimer = paintTimer; ui.C = C;
  function onEvent(ev) {
    if (ev.type === 'focusComplete') {
      FS.env.beep([660, 880, 1320]);
      ui.notify('Pomodoro complete', ev.building ? 'Your focus created: ' + ev.building.name : 'Nice work.');
      ui.achToasts(ev.achievements);
    } else {
      FS.env.beep([880, 660]); ui.toast('<span class="ic">⏰</span><div><b>Break over</b><div>Ready for the next focus session?</div></div>');
      ui.notify('Break complete', 'Ready for the next focus session?');
    }
  }
  function loop() {
    E.timer.tick().forEach(onEvent);
    if (!ui.overlayOpen() && S().pendingReveal) ui.showReward();
    paintTimer();
  }
  ui.loop = loop;

  /* ---------- events ---------- */
  ui.ACT['close-overlay'] = () => ui.closeOverlay();
  ui.ACT['confirm-ok'] = () => { const cb = ui.confirmCb; ui.closeOverlay(); ui.confirmCb = null; if (cb) cb(); };
  ui.ACT['reward-go'] = () => {
    const id = S().pendingReveal; ui.closeOverlay(); ui.constructId = id;
    store.update((s) => { s.pendingReveal = null; });
    if (ui.route === 'city') ui.refresh(); else ui.go('city');
  };
  ui.ACT['goto'] = (el) => ui.go(el.dataset.v);
  doc.addEventListener('click', (e) => {
    if (e.target.id === 'overlay' && e.target.dataset.dismiss) return ui.closeOverlay();
    const t = e.target.closest('[data-act]'); if (!t) return;
    const f = ui.ACT[t.dataset.act]; if (f) f(t, e);
  });
  doc.addEventListener('change', (e) => { const t = e.target.closest('[data-chg]'); if (t && ui.CHG[t.dataset.chg]) ui.CHG[t.dataset.chg](t, e); });
  doc.addEventListener('input', (e) => { const t = e.target.closest('[data-inp]'); if (t && ui.INP[t.dataset.inp]) ui.INP[t.dataset.inp](t, e); });
  doc.addEventListener('visibilitychange', () => { if (!doc.hidden) loop(); });
  root.addEventListener('hashchange', render);
  root.addEventListener('storage', (e) => { if (e.key === 'flowstate.save') { store.load(); ui.refresh(); } });

  ui.setZen = (on) => {
    ui.zen = on; const b = $('#tbox'); if (b) b.classList.toggle('zen', on);
    try { if (on && !doc.fullscreenElement && doc.documentElement.requestFullscreen) doc.documentElement.requestFullscreen().catch(() => {}); if (!on && doc.fullscreenElement) doc.exitFullscreen().catch(() => {}); } catch (e) { /* ignore */ }
  };
  doc.addEventListener('fullscreenchange', () => { if (!doc.fullscreenElement && ui.zen) { ui.zen = false; const b = $('#tbox'); if (b) b.classList.remove('zen'); } });

  const HELP = [['Space', 'Start / pause / resume timer (Focus page)'], ['1 – 6', 'Go to Dashboard, Focus, City, Missions, Progress, Settings'], ['F', 'Toggle distraction-free fullscreen focus'], ['M', 'Mute / unmute sounds'], ['N', 'New mission'], ['?', 'Show this help'], ['Esc', 'Close dialog / exit fullscreen']];
  ui.ACT['help'] = () => ui.overlay(`<div class="modal"><h2>Keyboard shortcuts</h2><div class="skeys">${HELP.map((h) => `<kbd>${h[0]}</kbd><span>${h[1]}</span>`).join('')}</div><div style="text-align:right;margin-top:16px"><button class="btn" data-act="close-overlay">Close</button></div></div>`);
  doc.addEventListener('keydown', (e) => {
    const tg = e.target; if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Escape') { if (ui.overlayOpen() && $('#overlay').dataset.dismiss) ui.closeOverlay(); else if (ui.zen) ui.setZen(false); return; }
    if (tg && /INPUT|TEXTAREA|SELECT/.test(tg.tagName)) return;
    if (ui.overlayOpen()) return;
    const k = e.key;
    if (k >= '1' && k <= '6') ui.go(NAV[+k - 1][0]);
    else if (k === ' ' && ui.route === 'focus') { e.preventDefault(); ui.ACT['timer-toggle'](); }
    else if (k === 'f' || k === 'F') { ui.go('focus'); setTimeout(() => ui.setZen(!ui.zen), 30); }
    else if (k === 'm' || k === 'M') { store.update((s) => { s.settings.muted = !s.settings.muted; }); FS.env.audio.setVolume(); ui.toast(S().settings.muted ? '🔇 Muted' : '🔊 Sound on'); }
    else if (k === 'n' || k === 'N') { ui.go('missions'); setTimeout(() => ui.ACT['mission-new'](), 30); }
    else if (k === '?') ui.ACT['help']();
  });

  ui.boot = () => {
    applyBody();
    if (!ui.pages[(location.hash.match(/^#\/(\w+)/) || [])[1]]) location.hash = '#/dashboard';
    render(); loop();
    setInterval(loop, 250);
    root.FSDebug = { E, store, ui };
  };
})(window);
