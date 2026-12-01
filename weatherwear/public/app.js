// WeatherWear frontend — vanilla ES modules, talks to the REST API in src/server.mjs
const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));

const OCC_ICON = { Office: '💼', Casual: '👟', Party: '🪩', Date: '🌹', Travel: '🧳', College: '🎒', Dinner: '🍷' };
const STYLE_ICON = { Minimal: '◻️', Trendy: '⚡', Classy: '🎩', Aesthetic: '🌸', Casual: '☕' };
const ROUTES = [
  { id: '', label: 'Home', icon: '🏠' }, { id: 'wardrobe', label: 'Wardrobe', icon: '👚' }, { id: 'recommend', label: 'Outfits', icon: '✨' },
  { id: 'challenge', label: 'Challenge', icon: '🎯' }, { id: 'rewards', label: 'Rewards', icon: '🏆' }, { id: 'profile', label: 'Profile', icon: '💜' },
];

const S = {
  city: load('ww.city', null), weather: null, weatherError: null, weatherLoading: false,
  occasion: load('ww.occasion', null), style: load('ww.style', null), excluded: new Set(load('ww.excluded', [])),
  items: null, filter: 'All', result: null, genLoading: false, genError: null, autoGen: false,
  profile: null, meta: { occasions: Object.keys(OCC_ICON), styles: ['Minimal', 'Trendy', 'Classy', 'Aesthetic', 'Casual'] },
  challenge: null, challengeResult: null, preview: null,
};

async function api(path, opts = {}) {
  let res;
  try {
    res = await fetch(path, { method: opts.method || 'GET', headers: opts.body ? { 'Content-Type': 'application/json' } : undefined,
      body: opts.body ? JSON.stringify(opts.body) : undefined });
  } catch { throw new Error('Cannot reach the WeatherWear server. Is it still running?'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function toast(msg, kind = '') {
  const t = document.createElement('div');
  t.className = `toast ${kind}`; t.textContent = msg;
  $('#toasts').append(t);
  setTimeout(() => t.remove(), 4200);
}

function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div'); box.className = 'confetti';
  const colors = ['#c3b0e8', '#f2b4c4', '#e58aa4', '#9a82d4', '#f6e6ac', '#fff'];
  for (let i = 0; i < 70; i++) {
    const p = document.createElement('i');
    p.style.cssText = `left:${Math.random() * 100}%;background:${colors[i % colors.length]};animation-duration:${1.8 + Math.random() * 1.8}s;animation-delay:${Math.random() * .5}s;transform:rotate(${Math.random() * 360}deg)`;
    box.append(p);
  }
  document.body.append(box); setTimeout(() => box.remove(), 4200);
}

const loc = () => ({ lat: S.city.lat, lon: S.city.lon, city: S.city.label });
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };
const fmtTemp = (n) => `${Math.round(n)}°`;
const scoreColor = (s) => (s >= 85 ? '#4f9a7c' : s >= 65 ? '#9a82d4' : '#e58aa4');

/* ---------- data loading ---------- */
async function setCityByName(name) {
  const g = await api(`/api/geocode?city=${encodeURIComponent(name)}`);
  S.city = { label: g.city, region: g.region, country: g.country, lat: g.latitude, lon: g.longitude };
  save('ww.city', S.city);
  await loadWeather();
}
async function loadWeather() {
  S.weatherLoading = true; S.weatherError = null; S.challenge = null; S.preview = null; S.result = null; render();
  try { S.weather = await api(`/api/weather?lat=${S.city.lat}&lon=${S.city.lon}`); }
  catch (e) { S.weather = null; S.weatherError = e.message; }
  S.weatherLoading = false; render();
}
async function loadProfile() { S.profile = await api('/api/profile'); renderHeader(); return S.profile; }
async function loadItems() { if (!S.items) S.items = (await api('/api/wardrobe')).items; return S.items; }

function useMyLocation() {
  if (!navigator.geolocation) return toast('Your browser does not support location.', 'err');
  toast('Waiting for location permission…');
  navigator.geolocation.getCurrentPosition(async (pos) => {
    S.city = { label: 'Your location', region: '', country: '', lat: +pos.coords.latitude.toFixed(4), lon: +pos.coords.longitude.toFixed(4) };
    save('ww.city', S.city); await loadWeather();
  }, (err) => toast(err.code === 1 ? 'Location permission was denied. Search for a city instead.' : 'Could not get your location. Search for a city instead.', 'err'),
  { timeout: 10000, maximumAge: 300000 });
}

/* ---------- shared components ---------- */
function weatherCard() {
  if (S.weatherLoading) return '<div class="skeleton" style="min-height:300px" aria-busy="true" aria-label="Loading weather"></div>';
  if (S.weatherError) return `<div class="card"><div class="banner"><span>⚠️ ${esc(S.weatherError)}</span><button class="btn" data-act="retry-weather">Try again</button></div></div>`;
  if (!S.weather) return '';
  const w = S.weather, u = w.units;
  const place = [S.city.label, S.city.region].filter(Boolean).join(', ');
  return `<section class="card weather" aria-label="Current weather">
    <div class="icon" aria-hidden="true">${w.icon}</div>
    <div class="city">📍 ${esc(place)}</div>
    <div class="temp">${fmtTemp(w.temperature)}<small style="font-size:1.4rem">${esc(u.temperature.replace('°', ''))}</small></div>
    <div class="cond">${esc(w.condition)} · Feels like ${fmtTemp(w.feelsLike)}</div>
    <div class="stats">
      <div class="stat"><small>Humidity</small><b>${w.humidity}%</b></div>
      <div class="stat"><small>Rain chance</small><b>${w.rainProbability}%</b></div>
      <div class="stat"><small>Precipitation</small><b>${w.precipitation} mm</b></div>
      <div class="stat"><small>Wind</small><b>${Math.round(w.windSpeed)} ${esc(u.wind)}</b></div>
    </div></section>`;
}

function citySearch() {
  return `<div class="search">
    <form data-form="city" role="search"><label class="sr" for="city-in">Search city</label>
      <input id="city-in" name="city" placeholder="Search a city, e.g. Bengaluru" autocomplete="off" required maxlength="60">
      <button class="btn primary" type="submit">Search</button></form>
    <button class="btn" data-act="locate" type="button">📍 Use my location</button></div>`;
}

function stylistPanel(ctx) {
  const ready = S.occasion && S.style && S.weather;
  return `<section class="card panel" aria-label="Outfit preferences">
    <h3>${ctx === 'home' ? 'Style me for today' : 'Tell your stylist'}</h3>
    <p class="hint">Pick an occasion and a style, then generate outfits from your wardrobe${S.weather ? ` for ${Math.round(S.weather.feelsLike)}° ${esc(S.weather.condition.toLowerCase())}` : ''}.</p>
    <div class="group"><span class="lbl" id="occ-l">1 · Occasion</span>
      <div class="chips" role="group" aria-labelledby="occ-l">${S.meta.occasions.map((o) =>
        `<button class="chip" data-act="occ" data-v="${o}" aria-pressed="${S.occasion === o}">${OCC_ICON[o] || ''} ${o}</button>`).join('')}</div></div>
    <div class="group"><span class="lbl" id="sty-l">2 · Style</span>
      <div class="chips" role="group" aria-labelledby="sty-l">${S.meta.styles.map((o) =>
        `<button class="chip" data-act="sty" data-v="${o}" aria-pressed="${S.style === o}">${STYLE_ICON[o] || ''} ${o}</button>`).join('')}</div></div>
    <div class="actions">
      <button class="btn primary big" data-act="generate" ${ready && !S.genLoading ? '' : 'disabled'}>${S.genLoading ? '<span class="spin"></span> Styling…' : '✨ Generate My Outfit'}</button>
      <span class="hint">${!S.weather ? 'Waiting for weather…' : !S.occasion ? 'Choose an occasion to continue.' : !S.style ? 'Choose a style to continue.' : `${S.excluded.size ? `${21 - S.excluded.size} of 21 wardrobe items included.` : 'Using all 21 wardrobe items.'}`}</span>
    </div></section>`;
}

function ring(score, label = '/100') {
  return `<div class="ring" style="--p:${score};--c:${scoreColor(score)}" role="img" aria-label="Style score ${score} out of 100"><span><b>${score}</b><small>${label}</small></span></div>`;
}

function outfitCard(o, i, opts = {}) {
  const ctxTag = opts.claim ? '' : `<button class="heart" data-act="fav" data-i="${i}" aria-pressed="${!!o.isFavourite}"><span>${o.isFavourite ? '♥' : '♡'}</span> ${o.isFavourite ? 'Saved' : 'Save'}</button>`;
  return `<article class="card outfit" style="animation-delay:${i * 80}ms">
    <div class="imgs">${o.items.map((it) => `<button data-act="item" data-id="${it.id}" aria-label="View ${esc(it.name)}"><img src="${it.imagePath}" alt="${esc(it.name)}" loading="lazy"></button>`).join('')}</div>
    <div class="body">
      <div class="head"><div><div class="rank">${i === 0 ? '★ Best match' : `Look ${i + 1}`}</div><h3>${esc(o.name)}</h3>
        <p class="items-list">${o.items.map((it) => esc(it.name)).join(' · ')}</p></div>${ring(o.score)}</div>
      <div class="why"><p class="w">${esc(o.why.weather)}</p><p class="o">${esc(o.why.occasion)}</p><p class="s">${esc(o.why.style)}</p></div>
      <div class="bars" aria-label="Score breakdown">${o.breakdown.map((b) => `<div class="bar"><span>${b.label}</span><span>${b.score}/${b.max}</span><i style="--s:${b.score / b.max}"></i></div>`).join('')}</div>
      <div class="foot">${ctxTag}${opts.claim ? `<button class="btn primary" data-act="claim" data-i="${i}" ${opts.disabled ? 'disabled' : ''}>🎯 Claim with this outfit</button>` : ''}</div>
    </div></article>`;
}

function header() {
  $('#nav').innerHTML = ROUTES.map((r) => `<a href="#/${r.id}" ${currentRoute() === r.id ? 'aria-current="page"' : ''}><span aria-hidden="true">${r.icon}</span>${r.label}</a>`).join('');
}
function renderHeader() {
  header();
  const p = S.profile;
  $('#hdr-stats').innerHTML = p ? `<a class="pill" href="#/rewards" title="Your coins">🪙 ${p.coins}</a><a class="pill" href="#/profile" title="${esc(p.name)}">Lv ${p.level}</a>` : '';
}

/* ---------- views ---------- */
async function homeView() {
  const p = S.profile;
  const html = `
  <div class="hero">
    <div class="welcome"><div class="eyebrow">Your personal AI stylist</div>
      <h1>${greeting()}, <em>${esc(p?.name || 'Stylist')}</em>.<br>What will the weather wear today?</h1>
      <p class="sub">WeatherWear reads live conditions, your occasion and your taste, then styles you from your own wardrobe.</p>
      ${citySearch()}</div>
    <div id="weather-slot">${weatherCard()}</div>
  </div>
  <div class="game-bar">
    <div class="card mini"><div class="big-num">🪙 ${p?.coins ?? 0}</div><div style="flex:1"><b>${esc(p?.name || '')} · Level ${p?.level ?? 1}: ${esc(p?.levelName || p?.name || '')}</b>
      <div class="xpbar" style="margin-top:8px"><i style="--s:${(p?.progress ?? 0) / 100}"></i></div>
      <small class="hint">${p?.nextLevelXp ? `${p.xp} / ${p.nextLevelXp} XP to ${esc(p.nextLevelName)}` : 'Max level reached!'}</small></div></div>
    <div class="card" id="challenge-teaser"><div class="skeleton" style="min-height:70px"></div></div>
  </div>
  <div class="sec-head"><div><div class="eyebrow">Step 2 &amp; 3</div><h2>Choose your occasion &amp; style</h2></div></div>
  ${stylistPanel('home')}
  <div class="sec-head"><div><div class="eyebrow">Today's pick</div><h2>Your outfit for right now</h2></div><a class="link" href="#/recommend">See more looks →</a></div>
  <div id="today-slot"><div class="skeleton" style="min-height:260px"></div></div>`;
  setView(html);
  loadTeaser(); loadToday();
}

async function loadTeaser() {
  const slot = $('#challenge-teaser'); if (!slot || !S.weather) return;
  try {
    const c = await ensureChallenge();
    const el = $('#challenge-teaser'); if (!el) return;
    el.innerHTML = c.completed
      ? `<div class="eyebrow">Daily challenge</div><b>✅ Completed today with a score of ${c.score}</b><p class="hint">A new challenge arrives tomorrow.</p>`
      : `<div class="eyebrow">Daily fashion challenge · +50 🪙</div><b style="font-family:var(--display);font-size:1.1rem">${esc(c.title)}</b><div style="margin-top:10px"><a class="btn primary" href="#/challenge">Take the challenge</a></div>`;
  } catch (e) { const el = $('#challenge-teaser'); if (el) el.innerHTML = `<div class="hint">Challenge unavailable: ${esc(e.message)}</div>`; }
}
async function ensureChallenge() {
  if (S.challenge) return S.challenge;
  const r = await api(`/api/challenge?lat=${S.city.lat}&lon=${S.city.lon}&city=${encodeURIComponent(S.city.label)}`);
  S.challenge = r.challenge; return S.challenge;
}
async function loadToday() {
  const slot = $('#today-slot'); if (!slot) return;
  if (!S.weather) { slot.innerHTML = S.weatherLoading ? '<div class="skeleton" style="min-height:260px"></div>' : '<div class="card empty"><div class="em">🌦️</div><p>Select a city to see today’s outfit.</p></div>'; return; }
  try {
    if (!S.preview) {
      const r = await api('/api/recommendations', { method: 'POST', body: { ...loc(), occasion: S.occasion || 'Casual', style: S.style || 'Minimal', excludedIds: [...S.excluded], seed: 1, preview: true } });
      S.preview = r.outfits[0];
    }
    const el = $('#today-slot'); if (!el) return;
    el.innerHTML = `<div class="outfits">${outfitCard(S.preview, 0)}</div>`;
  } catch (e) { const el = $('#today-slot'); if (el) el.innerHTML = `<div class="banner"><span>⚠️ ${esc(e.message)}</span></div>`; }
}

async function wardrobeView() {
  setView('<div class="skeleton" style="min-height:400px"></div>');
  let items;
  try { items = await loadItems(); } catch (e) { return setView(`<div class="banner"><span>⚠️ ${esc(e.message)}</span><button class="btn" data-act="reload">Retry</button></div>`); }
  const cats = ['All', ...new Set(items.map((i) => i.category))];
  const shown = S.filter === 'All' ? items : items.filter((i) => i.category === S.filter);
  setView(`<div class="eyebrow">My wardrobe</div><h1>${items.length} pieces, all yours.</h1>
    <p class="sub" style="margin-top:10px">Tap a piece for details. Exclude anything you don't want in recommendations — <b>${items.length - S.excluded.size} of ${items.length}</b> currently included.</p>
    <div class="chips" style="margin:22px 0" role="group" aria-label="Filter by category">${cats.map((c) =>
      `<button class="chip" data-act="filter" data-v="${c}" aria-pressed="${S.filter === c}">${c}${c !== 'All' ? ` · ${items.filter((i) => i.category === c).length}` : ''}</button>`).join('')}
      ${S.excluded.size ? '<button class="link" data-act="include-all">Include everything</button>' : ''}</div>
    <div class="grid">${shown.map((it, n) => tile(it, n)).join('')}</div>`);
}
function tile(it, n) {
  const off = S.excluded.has(it.id);
  return `<article class="tile ${off ? 'off' : ''}" style="animation-delay:${Math.min(n, 12) * 40}ms">
    <span class="badge-cat">${esc(it.category)}</span>
    <button class="ph" data-act="item" data-id="${it.id}" aria-label="View details for ${esc(it.name)}"><img src="${it.imagePath}" alt="${esc(it.name)}" loading="lazy"></button>
    <div class="info"><div class="nm">${esc(it.name)}</div><div class="meta"><span class="dot" style="background:${it.hex}"></span>${esc(it.colour)} · ${esc(it.occasion.slice(0, 2).join(', '))}</div>
    <button class="toggle" data-act="toggle-ex" data-id="${it.id}" aria-pressed="${!off}">${off ? '✕ Excluded' : '✓ Included'}</button></div></article>`;
}

async function recommendView() {
  setView(`<div class="eyebrow">Outfit recommendations</div><h1>Dressed for ${S.weather ? `${Math.round(S.weather.feelsLike)}° &amp; ${esc(S.weather.condition.toLowerCase())}` : 'today'}</h1>
    <div class="hero" style="margin-top:22px"><div><div id="stylist-slot">${stylistPanel('rec')}</div><div style="margin-top:20px">${citySearch()}</div></div><div id="weather-slot">${weatherCard()}</div></div>
    <div class="sec-head"><h2 id="res-title">${S.result ? `Your ${esc(S.result.occasion)} looks` : 'Your looks will appear here'}</h2>${S.result ? '<button class="btn" data-act="regen">🔄 Regenerate</button>' : ''}</div>
    <div id="results">${resultsHtml()}</div>`);
  if (S.autoGen && S.occasion && S.style && S.weather) { S.autoGen = false; generate(1); }
  else if (S.autoGen) S.autoGen = false;
}
function resultsHtml() {
  if (S.genLoading) return '<div class="outfits cols">' + '<div class="skeleton" style="min-height:420px"></div>'.repeat(2) + '</div>';
  if (S.genError) return `<div class="banner"><span>⚠️ ${esc(S.genError)}</span><button class="btn" data-act="generate">Try again</button></div>`;
  if (!S.result) return `<div class="card empty"><div class="em">👗</div><h3>Ready when you are</h3><p>Choose an occasion and style above, then tap “Generate My Outfit”.</p></div>`;
  return `<div class="outfits cols">${S.result.outfits.map((o, i) => outfitCard(o, i)).join('')}</div>`;
}
async function generate(seed) {
  if (!S.occasion || !S.style || !S.weather) return;
  if (location.hash !== '#/recommend') { S.autoGen = true; location.hash = '#/recommend'; return; }
  S.genLoading = true; S.genError = null; updateRecommend();
  try {
    S.result = await api('/api/recommendations', { method: 'POST', body: { ...loc(), occasion: S.occasion, style: S.style, excludedIds: [...S.excluded], seed, city: S.city.label } });
    S.result.outfits.forEach((o) => { o.favouriteId = null; });
    if (S.result.newBadges?.length) { S.result.newBadges.forEach((b) => toast(`${b.icon} Badge unlocked: ${b.name}!`, 'ok')); confetti(); }
    loadProfile();
  } catch (e) { S.genError = e.message; S.result = null; }
  S.genLoading = false; updateRecommend();
  $('#results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function updateRecommend() {
  if (currentRoute() !== 'recommend') return;
  const s = $('#stylist-slot'), r = $('#results'), t = $('#res-title');
  if (s) s.innerHTML = stylistPanel('rec');
  if (r) r.innerHTML = resultsHtml();
  if (t) t.textContent = S.result ? `Your ${S.result.occasion} looks` : 'Your looks will appear here';
  const head = t?.parentElement;
  if (head) { head.querySelector('[data-act="regen"]')?.remove(); if (S.result) head.insertAdjacentHTML('beforeend', '<button class="btn" data-act="regen">🔄 Regenerate</button>'); }
}

async function challengeView() {
  setView('<div class="skeleton" style="min-height:300px"></div>');
  if (!S.weather) return setView(`<div class="card empty"><div class="em">🌦️</div><h3>We need the weather first</h3><p>Pick a city to get today's challenge.</p>${citySearch()}</div>`);
  let c;
  try { c = await ensureChallenge(); } catch (e) { return setView(`<div class="banner"><span>⚠️ ${esc(e.message)}</span><button class="btn" data-act="reload">Retry</button></div>`); }
  const items = S.items || await loadItems();
  const done = c.completed ? `<div class="done-banner"><div class="eyebrow" style="color:var(--ok)">Challenge complete</div><h3>You scored ${c.score}/100 today 🎉</h3>
    <p class="hint">Today's reward has been claimed. Come back tomorrow for a new challenge.</p>
    <div class="fav-mini" style="max-width:420px">${(c.itemIds || []).map((id) => items.find((i) => i.id === id)).filter(Boolean).map((i) => `<img src="${i.imagePath}" alt="${esc(i.name)}">`).join('')}</div></div>` : '';
  setView(`<div class="eyebrow">Daily outfit challenge · ${esc(c.date)}</div>
    <div class="card challenge-hero" style="margin-top:12px"><h2>“${esc(c.title)}”</h2>
      <p class="sub">Occasion: <b>${OCC_ICON[c.occasion] || ''} ${esc(c.occasion)}</b> · Weather: <b>${S.weather.icon} ${Math.round(S.weather.feelsLike)}° ${esc(S.weather.condition)}</b></p>
      <div class="reward-rules"><div class="rule"><b>+50 🪙</b>Complete</div><div class="rule"><b>+20 🪙</b>Score above 80</div><div class="rule"><b>+50 🪙</b>Perfect 100</div></div></div>
    ${c.completed ? `<div style="margin-top:20px">${done}</div>` : `
    <div class="card panel" style="margin-top:20px"><h3>Pick your style, then build the look</h3>
      <div class="group"><span class="lbl" id="cs-l">Style</span><div class="chips" role="group" aria-labelledby="cs-l">${S.meta.styles.map((o) => `<button class="chip" data-act="sty-ch" data-v="${o}" aria-pressed="${S.style === o}">${STYLE_ICON[o]} ${o}</button>`).join('')}</div></div>
      <div class="actions"><button class="btn primary big" data-act="ch-generate" ${S.style ? '' : 'disabled'}>✨ Show me outfits</button><span class="hint">${S.style ? 'Claim one outfit to earn your reward.' : 'Choose a style to continue.'}</span></div></div>
    <div id="ch-results" style="margin-top:22px">${S.challengeResult ? `<div class="outfits cols">${S.challengeResult.map((o, i) => outfitCard(o, i, { claim: true })).join('')}</div>` : ''}</div>`}`);
}

async function rewardsView() {
  setView('<div class="skeleton" style="min-height:400px"></div>');
  let p; try { p = await loadProfile(); } catch (e) { return setView(`<div class="banner"><span>⚠️ ${esc(e.message)}</span></div>`); }
  setView(`<div class="eyebrow">My rewards</div><h1>${p.coins} coins &amp; counting ✨</h1>
    <div class="two-col" style="margin-top:22px">
      <div class="card"><div class="mini"><div class="big-num">Lv ${p.level}</div><div style="flex:1"><h3>${esc(p.levelName || p.name)}</h3>
        <div class="xpbar" style="margin:8px 0"><i style="--s:${p.progress / 100}"></i></div>
        <small class="hint">${p.nextLevelXp ? `${p.xp} / ${p.nextLevelXp} XP to ${esc(p.nextLevelName)}` : `${p.xp} XP · Max level`}</small></div></div>
        <div class="ladder" style="margin-top:18px">${p.levels.map((l) => `<div class="lvl ${p.level === l.level ? 'on' : p.level < l.level ? 'lock' : ''}"><span class="n">${l.level}</span><b>${esc(l.name)}</b><small>${p.level > l.level ? '✓ unlocked' : p.level === l.level ? 'current' : `${l.xp} XP`}</small></div>`).join('')}</div></div>
      <div class="card"><h3>How to earn</h3><ul class="log" style="margin-top:14px"><li><span>Complete the daily challenge</span><b>+50 🪙 · 100 XP</b></li><li><span>Score above 80</span><b>+20 🪙 · 40 XP</b></li><li><span>Perfect score of 100</span><b>+50 🪙 · 100 XP</b></li></ul>
        <h3 style="margin-top:22px">Recent rewards</h3>${p.rewards.length ? `<ul class="log" style="margin-top:12px">${p.rewards.slice(0, 8).map((r) => `<li><span>${esc(r.label)}</span><b>${r.kind === 'coins' ? `+${r.coins} 🪙 · ${r.xp} XP` : '🏅'}</b></li>`).join('')}</ul>` : '<p class="hint" style="margin-top:10px">Nothing yet — complete today’s challenge to earn your first coins.</p>'}</div></div>
    <div class="sec-head"><h2>Achievement badges <small class="hint">${p.badgesEarned}/${p.badges.length} earned</small></h2></div>
    <div class="badges">${p.badges.map(badge).join('')}</div>`);
}
const badge = (b) => `<div class="card bdg ${b.earned ? '' : 'locked'}"><div class="ic" aria-hidden="true">${b.earned ? b.icon : '🔒'}</div><b>${esc(b.name)}</b><small>${esc(b.description)}</small><span class="st">${b.earned ? 'Earned' : 'Locked'}</span></div>`;

async function profileView() {
  setView('<div class="skeleton" style="min-height:400px"></div>');
  let p; try { p = await loadProfile(); } catch (e) { return setView(`<div class="banner"><span>⚠️ ${esc(e.message)}</span></div>`); }
  const fmt = (d) => new Date(d).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  setView(`<div class="mini" style="gap:20px"><div class="avatar" aria-hidden="true">👩‍🎤</div><div><div class="eyebrow">My profile</div><h1>${esc(p.name)}</h1>
      <p class="sub">Level ${p.level} · ${esc(p.levelName || '')}</p></div></div>
    <div class="kpis" style="margin-top:24px">
      <div class="card kpi"><b>Lv ${p.level}</b><small>Current level</small></div><div class="card kpi"><b>${p.xp}</b><small>Total XP</small></div>
      <div class="card kpi"><b>${p.coins}</b><small>Total coins</small></div><div class="card kpi"><b>${p.challengesCompleted}</b><small>Challenges done</small></div>
      <div class="card kpi"><b>${p.badgesEarned}/${p.badges.length}</b><small>Badges earned</small></div></div>
    <div class="sec-head"><h2>Saved favourites</h2></div>
    ${p.favourites.length ? `<div class="grid">${p.favourites.map((f) => `<article class="tile"><div class="fav-mini">${f.items.map((i) => `<img src="${i.imagePath}" alt="${esc(i.name)}" loading="lazy">`).join('')}</div>
      <div class="info"><div class="nm">${esc(f.name)}</div><div class="meta">${esc(f.occasion)} · ${esc(f.style)} · ${f.score}/100</div><button class="toggle" data-act="unfav" data-id="${f.id}">♥ Remove</button></div></article>`).join('')}</div>`
      : '<div class="card empty"><div class="em">♡</div><p>No favourites yet. Save outfits you love from the recommendations page.</p><a class="btn primary" href="#/recommend">Find outfits</a></div>'}
    <div class="two-col"><div><div class="sec-head"><h2>Styling history</h2></div>${p.history.length ? `<ul class="log">${p.history.map((h) => `<li><span>${OCC_ICON[h.occasion] || ''} ${esc(h.occasion)} · ${esc(h.style)} · ${esc(h.condition || '')} ${h.city ? `in ${esc(h.city)}` : ''}<br><small class="hint">${fmt(h.createdAt)}</small></span><b>${h.topScore}/100</b></li>`).join('')}</ul>` : '<div class="card empty"><p>Your generated looks will be logged here.</p></div>'}</div>
      <div><div class="sec-head"><h2>Completed challenges</h2></div>${p.completedChallenges.length ? `<ul class="log">${p.completedChallenges.map((c) => `<li><span>${esc(c.title)}<br><small class="hint">${esc(c.date)}</small></span><b>${c.score}/100</b></li>`).join('')}</ul>` : '<div class="card empty"><p>No challenges completed yet.</p></div>'}</div></div>
    <div class="sec-head"><h2>Badges</h2></div><div class="badges">${p.badges.map(badge).join('')}</div>`);
}

/* ---------- modals ---------- */
function modal(inner, cls = '') {
  closeModal();
  const m = document.createElement('div'); m.className = 'modal'; m.id = 'modal';
  m.innerHTML = `<div class="sheet ${cls}" role="dialog" aria-modal="true"><button class="close" data-act="close" aria-label="Close">✕</button>${inner}</div>`;
  m.addEventListener('click', (e) => { if (e.target === m) closeModal(); });
  document.body.append(m); $('.close', m).focus();
}
const closeModal = () => $('#modal')?.remove();
function itemModal(id) {
  const it = (S.items || []).find((i) => i.id === id); if (!it) return;
  const off = S.excluded.has(id);
  modal(`<div class="pic"><img src="${it.imagePath}" alt="${esc(it.name)}"></div><div class="txt"><span class="eyebrow">${esc(it.category)} · #${it.id}</span><h2>${esc(it.name)}</h2>
    <p class="sub">${esc(it.description)}</p>
    <div><b>Colour</b><div class="tags" style="margin-top:6px"><span class="tag"><span class="dot" style="background:${it.hex};display:inline-block;vertical-align:-1px"></span> ${esc(it.colour)}</span></div></div>
    <div><b>Occasions</b><div class="tags" style="margin-top:6px">${it.occasion.map((o) => `<span class="tag">${OCC_ICON[o] || ''} ${o}</span>`).join('')}</div></div>
    <div><b>Suitable weather</b><div class="tags" style="margin-top:6px">${it.suitableWeather.map((o) => `<span class="tag b">${{ hot: '☀️ Hot', mild: '🌤️ Mild', cold: '❄️ Cold', rain: '☔ Rainy' }[o] || o}</span>`).join('')}</div></div>
    <button class="btn ${off ? 'primary' : ''}" data-act="toggle-ex-modal" data-id="${it.id}">${off ? '✓ Include in recommendations' : '✕ Exclude from recommendations'}</button></div>`, 'two');
}
function celebration(r) {
  const badges = r.newBadges.map((b) => `<span class="tag">${b.icon} ${esc(b.name)}</span>`).join('');
  modal(`<div class="celebrate"><div class="coin">🪙</div><div class="eyebrow">Challenge complete</div><h2>+${r.totalCoins} coins · +${r.totalXp} XP</h2>
    ${ring(r.score)}<ul class="log" style="width:100%">${r.rewards.map((x) => `<li><span>${esc(x.label)}</span><b>+${x.coins} 🪙</b></li>`).join('')}</ul>
    ${badges ? `<div><div class="eyebrow">New badges</div><div class="tags" style="justify-content:center;margin-top:6px">${badges}</div></div>` : ''}
    <div class="bars" style="width:100%">${r.breakdown.map((b) => `<div class="bar"><span>${b.label}</span><span>${b.score}/${b.max}</span><i style="--s:${b.score / b.max}"></i></div>`).join('')}</div>
    <p class="hint">${esc(r.why.weather)}</p><button class="btn primary" data-act="close">Lovely!</button></div>`);
  confetti();
}

/* ---------- events ---------- */
const persistSel = () => { save('ww.occasion', S.occasion); save('ww.style', S.style); };
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act, v = el.dataset.v, id = Number(el.dataset.id);
  try {
    if (act === 'close') closeModal();
    else if (act === 'occ') { S.occasion = v; persistSel(); refreshPanels(); }
    else if (act === 'sty') { S.style = v; persistSel(); refreshPanels(); }
    else if (act === 'sty-ch') { S.style = v; persistSel(); challengeView(); }
    else if (act === 'generate') generate(1);
    else if (act === 'regen') generate(Math.floor(Math.random() * 90000) + 2);
    else if (act === 'locate') useMyLocation();
    else if (act === 'retry-weather') loadWeather();
    else if (act === 'reload') render();
    else if (act === 'filter') { S.filter = v; wardrobeView(); }
    else if (act === 'include-all') { S.excluded.clear(); save('ww.excluded', []); wardrobeView(); toast('All wardrobe items included.'); }
    else if (act === 'item') { await loadItems(); itemModal(id); }
    else if (act === 'toggle-ex' || act === 'toggle-ex-modal') {
      if (S.excluded.has(id)) S.excluded.delete(id); else S.excluded.add(id);
      if (S.excluded.size >= 21) { S.excluded.delete(id); return toast('Keep at least one piece included.', 'err'); }
      save('ww.excluded', [...S.excluded]); S.preview = null;
      if (act === 'toggle-ex-modal') itemModal(id);
      if (currentRoute() === 'wardrobe') wardrobeView();
    }
    else if (act === 'fav') await toggleFav(el, Number(el.dataset.i));
    else if (act === 'unfav') { await api(`/api/favourites/${id}`, { method: 'DELETE' }); toast('Removed from favourites.'); profileView(); }
    else if (act === 'ch-generate') await challengeGenerate(el);
    else if (act === 'claim') await claim(el, Number(el.dataset.i));
  } catch (err) { toast(err.message, 'err'); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
document.addEventListener('submit', async (e) => {
  const f = e.target.closest('[data-form="city"]'); if (!f) return;
  e.preventDefault();
  const name = new FormData(f).get('city'); const btn = $('button[type=submit]', f);
  btn.disabled = true; btn.textContent = 'Searching…';
  try { await setCityByName(name); toast(`Showing weather for ${S.city.label}.`, 'ok'); }
  catch (err) { toast(err.message, 'err'); btn.disabled = false; btn.textContent = 'Search'; }
});

function refreshPanels() {
  if (currentRoute() === 'recommend') updateRecommend();
  else if (currentRoute() === '') { const p = $('.panel'); if (p) p.outerHTML = stylistPanel('home'); S.preview = null; loadToday(); }
}

async function toggleFav(btn, i) {
  const o = currentRoute() === 'recommend' ? S.result?.outfits[i] : S.preview;
  if (!o) return;
  if (o.isFavourite) { await api('/api/favourites/remove-by-items', { method: 'POST', body: { itemIds: o.itemIds } }); o.isFavourite = false; toast('Removed from favourites.'); }
  else {
    await api('/api/favourites', { method: 'POST', body: { ...loc(), itemIds: o.itemIds, name: o.name, occasion: S.result?.occasion || S.occasion || 'Casual', style: S.result?.style || S.style || 'Minimal' } });
    o.isFavourite = true; toast('Saved to your favourites ♥', 'ok');
  }
  btn.setAttribute('aria-pressed', o.isFavourite); btn.innerHTML = `<span>${o.isFavourite ? '♥' : '♡'}</span> ${o.isFavourite ? 'Saved' : 'Save'}`;
}

async function challengeGenerate(btn) {
  btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Styling…';
  try {
    const c = await ensureChallenge();
    const r = await api('/api/recommendations', { method: 'POST', body: { ...loc(), occasion: c.occasion, style: S.style, excludedIds: [...S.excluded], seed: Math.floor(Math.random() * 90000) + 1, preview: true } });
    S.challengeResult = r.outfits;
  } finally { challengeView(); }
}
async function claim(btn, i) {
  const o = S.challengeResult[i]; btn.disabled = true;
  try {
    const r = await api('/api/challenge/complete', { method: 'POST', body: { ...loc(), itemIds: o.itemIds, style: S.style } });
    S.profile = r.profile; S.challenge = null; S.challengeResult = null; renderHeader();
    celebration(r); challengeView();
  } catch (err) { btn.disabled = false; throw err; }
}

/* ---------- router ---------- */
const currentRoute = () => (location.hash.replace(/^#\/?/, '') || '').split('?')[0];
function setView(html) { $('#app').innerHTML = html; }
function render() {
  header();
  const r = currentRoute();
  ({ '': homeView, wardrobe: wardrobeView, recommend: recommendView, challenge: challengeView, rewards: rewardsView, profile: profileView }[r] || homeView)();
}
window.addEventListener('hashchange', () => { closeModal(); render(); window.scrollTo({ top: 0 }); });

(async function init() {
  try { S.meta = await api('/api/meta'); } catch { /* defaults are fine */ }
  render();
  loadProfile().then(() => { if (currentRoute() === '') render(); }).catch(() => {});
  try {
    if (S.city) await loadWeather(); else await setCityByName('Bengaluru');
  } catch (e) { S.weatherError = e.message; S.weatherLoading = false; render(); }
})();
