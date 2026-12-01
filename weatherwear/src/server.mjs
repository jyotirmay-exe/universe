import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, normalize, extname } from 'node:path';
import db, { getItems, LEVELS, ACHIEVEMENTS } from './db.mjs';
import { generateOutfits, scoreSelection, describeWeather, OCCASIONS, STYLES } from './engine.mjs';
import { searchCity, fetchWeather, HttpError } from './weather.mjs';

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const PORT = Number(process.env.PORT) || 3000;
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon' };

const today = () => new Date().toLocaleDateString('en-CA');
const now = () => new Date().toISOString();

function levelFor(xp) {
  let cur = LEVELS[0];
  for (const l of LEVELS) if (xp >= l.xp) cur = l;
  const next = LEVELS.find((l) => l.xp > cur.xp) || null;
  return { level: cur.level, levelName: cur.name, xp, levelStartXp: cur.xp, nextLevelXp: next?.xp ?? null, nextLevelName: next?.name ?? null,
    progress: next ? Math.round(((xp - cur.xp) / (next.xp - cur.xp)) * 100) : 100 };
}

function awardBadge(code) {
  const a = ACHIEVEMENTS.find((x) => x.code === code);
  const r = db.prepare("INSERT OR IGNORE INTO user_reward (kind,label,achievement_code,created_at) VALUES ('badge', ?, ?, ?)")
    .run(`Badge unlocked: ${a.name}`, code, now());
  return r.changes ? [{ code, name: a.name, icon: a.icon }] : [];
}

function addReward(label, coins, xp) {
  db.prepare("INSERT INTO user_reward (kind,label,coins,xp,created_at) VALUES ('coins', ?, ?, ?, ?)").run(label, coins, xp, now());
  db.prepare('UPDATE user_profile SET coins = coins + ?, xp = xp + ? WHERE id = 1').run(coins, xp);
}

const mapFav = (r) => {
  const items = getItems();
  return { id: r.id, name: r.name, occasion: r.occasion, style: r.style, score: r.score, city: r.city, conditionLabel: r.condition_label,
    createdAt: r.created_at, itemIds: JSON.parse(r.item_ids), items: JSON.parse(r.item_ids).map((id) => items.find((i) => i.id === id)).filter(Boolean) };
};

function profile() {
  const p = db.prepare('SELECT * FROM user_profile WHERE id = 1').get();
  const earned = new Map(db.prepare("SELECT achievement_code c, created_at t FROM user_reward WHERE kind='badge'").all().map((r) => [r.c, r.t]));
  const badges = ACHIEVEMENTS.map((a) => ({ ...a, earned: earned.has(a.code), earnedAt: earned.get(a.code) || null }));
  const items = getItems();
  const history = db.prepare('SELECT * FROM styling_history ORDER BY id DESC LIMIT 20').all().map((h) => ({
    id: h.id, city: h.city, condition: h.condition_label, temperature: h.temperature, occasion: h.occasion, style: h.style,
    topScore: h.top_score, outfitCount: h.outfit_count, createdAt: h.created_at }));
  const completed = db.prepare('SELECT * FROM challenge WHERE completed = 1 ORDER BY id DESC LIMIT 10').all().map((c) => ({
    date: c.challenge_date, title: c.title, score: c.score, city: c.city,
    items: JSON.parse(c.item_ids || '[]').map((id) => items.find((i) => i.id === id)).filter(Boolean) }));
  return {
    name: p.display_name, coins: p.coins, challengesCompleted: p.challenges_completed, ...levelFor(p.xp), levels: LEVELS,
    badges, badgesEarned: badges.filter((b) => b.earned).length,
    favourites: db.prepare('SELECT * FROM outfit ORDER BY id DESC').all().map(mapFav), history, completedChallenges: completed,
    rewards: db.prepare('SELECT * FROM user_reward ORDER BY id DESC LIMIT 30').all().map((r) => ({
      id: r.id, kind: r.kind, label: r.label, coins: r.coins, xp: r.xp, createdAt: r.created_at })),
  };
}

function validOutfit(itemIds) {
  if (!Array.isArray(itemIds) || itemIds.length < 2 || itemIds.length > 3) return false;
  const all = getItems();
  const items = itemIds.map((id) => all.find((i) => i.id === Number(id)));
  if (items.some((i) => !i) || new Set(itemIds).size !== itemIds.length) return false;
  const cats = items.map((i) => i.category);
  const foot = cats.filter((c) => c === 'Shoes' || c === 'Heels').length;
  const dress = cats.filter((c) => c === 'Dresses').length;
  const top = cats.filter((c) => ['Shirts', 'T-shirts', 'Tops'].includes(c)).length;
  const bottom = cats.filter((c) => ['Pants', 'Shorts'].includes(c)).length;
  return foot === 1 && ((items.length === 2 && dress === 1) || (items.length === 3 && top === 1 && bottom === 1));
}

const bandWord = (w) => { const d = describeWeather(w); return d.rainy ? 'rainy' : { hot: 'hot', cold: 'chilly', mild: 'mild' }[d.band]; };

function pickDailyOccasion(dateStr) {
  let h = 0;
  for (const ch of dateStr) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return OCCASIONS[h % OCCASIONS.length];
}

function ensureChallenge(city, weather) {
  const date = today();
  let c = db.prepare('SELECT * FROM challenge WHERE challenge_date = ?').get(date);
  const label = bandWord(weather);
  const occasion = c?.occasion || pickDailyOccasion(date);
  const title = `Create a stylish ${occasion.toLowerCase()} outfit for a ${label} day ${city === 'Your location' ? 'where you are' : `in ${city}`}.`;
  if (!c) db.prepare('INSERT INTO challenge (challenge_date,city,occasion,condition_label,title) VALUES (?,?,?,?,?)').run(date, city, occasion, label, title);
  else if (!c.completed) db.prepare('UPDATE challenge SET city=?, condition_label=?, title=? WHERE id=?').run(city, label, title, c.id);
  return db.prepare('SELECT * FROM challenge WHERE challenge_date = ?').get(date);
}

const mapChallenge = (c) => ({ date: c.challenge_date, city: c.city, occasion: c.occasion, conditionLabel: c.condition_label, title: c.title,
  completed: !!c.completed, score: c.score, itemIds: c.item_ids ? JSON.parse(c.item_ids) : null, completedAt: c.completed_at,
  rewards: { complete: 50, above80: 20, perfect: 50 } });

const num = (v) => (v === undefined || v === null || v === '' ? NaN : Number(v));
async function weatherFrom(src) {
  return fetchWeather(num(src.lat ?? src.latitude), num(src.lon ?? src.longitude));
}
const checkEnum = (v, list, name) => { if (!list.includes(v)) throw new HttpError(400, `Please choose a valid ${name}.`); return v; };

async function route(req, url, body) {
  const { pathname: p } = url;
  const m = req.method;
  if (m === 'GET' && p === '/api/meta') return { occasions: OCCASIONS, styles: STYLES.filter((s) => s !== 'Casual').concat('Casual'), levels: LEVELS };
  if (m === 'GET' && p === '/api/geocode') return searchCity(url.searchParams.get('city'));
  if (m === 'GET' && p === '/api/weather') return weatherFrom(Object.fromEntries(url.searchParams));
  if (m === 'GET' && p === '/api/wardrobe') {
    const cat = url.searchParams.get('category');
    const items = getItems();
    return { total: items.length, categories: [...new Set(items.map((i) => i.category))],
      items: cat && cat !== 'All' ? items.filter((i) => i.category === cat) : items };
  }
  let mm = p.match(/^\/api\/wardrobe\/(\d+)$/);
  if (m === 'GET' && mm) {
    const item = getItems().find((i) => i.id === Number(mm[1]));
    if (!item) throw new HttpError(404, 'Clothing item not found.');
    return item;
  }
  if (m === 'POST' && p === '/api/recommendations') {
    const occasion = checkEnum(body.occasion, OCCASIONS, 'occasion');
    const style = checkEnum(body.style, STYLES, 'style');
    const weather = await weatherFrom(body);
    const excluded = Array.isArray(body.excludedIds) ? body.excludedIds.map(Number).filter(Number.isInteger) : [];
    const outfits = generateOutfits({ weather, occasion, style, excludedIds: excluded, seed: Number(body.seed) || 1, count: 4 });
    if (!outfits.length) throw new HttpError(422, 'Not enough available wardrobe items to build an outfit. Try including more items.');
    if (!body.preview) {
      db.prepare('INSERT INTO styling_history (city,condition_label,temperature,occasion,style,top_score,outfit_count,created_at) VALUES (?,?,?,?,?,?,?,?)')
        .run(String(body.city || '').slice(0, 80), bandWord(weather), weather.temperature, occasion, style, outfits[0].score, outfits.length, now());
    }
    let newBadges = [];
    if (!body.preview && db.prepare('SELECT COUNT(DISTINCT occasion) c FROM styling_history').get().c >= 3) newBadges = awardBadge('style-explorer');
    const favs = new Set(db.prepare('SELECT item_ids FROM outfit').all().map((r) => r.item_ids));
    return { weather, occasion, style, newBadges,
      outfits: outfits.map((o) => ({ ...o, favouriteId: null, isFavourite: favs.has(JSON.stringify(o.itemIds)) })) };
  }
  if (m === 'GET' && p === '/api/profile') return profile();
  if (m === 'GET' && p === '/api/favourites') return db.prepare('SELECT * FROM outfit ORDER BY id DESC').all().map(mapFav);
  if (m === 'POST' && p === '/api/favourites') {
    if (!validOutfit(body.itemIds)) throw new HttpError(400, 'That is not a valid outfit.');
    const occasion = checkEnum(body.occasion, OCCASIONS, 'occasion');
    const style = checkEnum(body.style, STYLES, 'style');
    const weather = await weatherFrom(body);
    const sel = scoreSelection(body.itemIds.map(Number), weather, occasion, style);
    const key = JSON.stringify(body.itemIds.map(Number));
    const ex = db.prepare('SELECT * FROM outfit WHERE item_ids = ?').get(key);
    if (ex) return mapFav(ex);
    const name = String(body.name || 'My outfit').slice(0, 80);
    const r = db.prepare('INSERT INTO outfit (item_ids,name,occasion,style,score,city,condition_label,created_at) VALUES (?,?,?,?,?,?,?,?)')
      .run(key, name, occasion, style, sel.score, String(body.city || '').slice(0, 80), bandWord(weather), now());
    return mapFav(db.prepare('SELECT * FROM outfit WHERE id = ?').get(r.lastInsertRowid));
  }
  mm = p.match(/^\/api\/favourites\/(\d+)$/);
  if (m === 'DELETE' && mm) {
    const r = db.prepare('DELETE FROM outfit WHERE id = ?').run(Number(mm[1]));
    if (!r.changes) throw new HttpError(404, 'Favourite not found.');
    return { removed: true };
  }
  if (m === 'POST' && p === '/api/favourites/remove-by-items') {
    db.prepare('DELETE FROM outfit WHERE item_ids = ?').run(JSON.stringify((body.itemIds || []).map(Number)));
    return { removed: true };
  }
  if (m === 'GET' && p === '/api/challenge') {
    const city = String(url.searchParams.get('city') || '').slice(0, 80);
    if (!city) throw new HttpError(400, 'City is required.');
    const weather = await weatherFrom(Object.fromEntries(url.searchParams));
    return { challenge: mapChallenge(ensureChallenge(city, weather)), weather };
  }
  if (m === 'POST' && p === '/api/challenge/complete') {
    if (!validOutfit(body.itemIds)) throw new HttpError(400, 'Pick a complete outfit (dress + footwear, or top + bottom + footwear).');
    const style = checkEnum(body.style, STYLES, 'style');
    const weather = await weatherFrom(body);
    const city = String(body.city || '').slice(0, 80) || 'your city';
    const ch = ensureChallenge(city, weather);
    if (ch.completed) throw new HttpError(409, "You've already claimed today's challenge reward. Come back tomorrow!");
    const sel = scoreSelection(body.itemIds.map(Number), weather, ch.occasion, style);
    const score = sel.score;
    const d = describeWeather(weather);
    const rewards = [{ label: 'Daily challenge complete', coins: 50, xp: 100 }];
    if (score > 80) rewards.push({ label: 'Score above 80 bonus', coins: 20, xp: 40 });
    if (score === 100) rewards.push({ label: 'Perfect score bonus', coins: 50, xp: 100 });
    db.exec('BEGIN');
    try {
      const r = db.prepare('UPDATE challenge SET completed=1, score=?, item_ids=?, completed_at=?, condition_label=? WHERE id=? AND completed=0')
        .run(score, JSON.stringify(body.itemIds.map(Number)), now(), bandWord(weather), ch.id);
      if (!r.changes) throw new HttpError(409, "You've already claimed today's challenge reward.");
      for (const rw of rewards) addReward(rw.label, rw.coins, rw.xp);
      db.prepare('UPDATE user_profile SET challenges_completed = challenges_completed + 1 WHERE id = 1').run();
      let badges = [];
      if (d.rainy) badges = badges.concat(awardBadge('rainy-day-pro'));
      if (d.band === 'hot') badges = badges.concat(awardBadge('summer-queen'));
      if (ch.occasion === 'Office' && score > 80) badges = badges.concat(awardBadge('office-fashionista'));
      if (score === 100) badges = badges.concat(awardBadge('perfect-100'));
      db.exec('COMMIT');
      return { score, breakdown: sel.breakdown, why: sel.why, rewards, totalCoins: rewards.reduce((s, r) => s + r.coins, 0),
        totalXp: rewards.reduce((s, r) => s + r.xp, 0), newBadges: badges, profile: profile() };
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  }
  throw new HttpError(404, 'Not found.');
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const c of req) { size += c.length; if (size > 1e6) throw new HttpError(413, 'Request too large.'); chunks.push(c); }
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new HttpError(400, 'Invalid JSON body.'); }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) {
      const body = ['POST', 'PUT', 'PATCH'].includes(req.method) ? await readBody(req) : {};
      const out = await route(req, url, body);
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(out));
    }
    let rel = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
    if (rel === '/' || rel === '\\') rel = '/index.html';
    const file = join(PUBLIC, rel);
    if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end('Forbidden'); }
    const data = await readFile(file).catch(() => null);
    if (!data) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status === 500) console.error(e);
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: status === 500 ? 'Something went wrong on our side. Please try again.' : e.message }));
  }
});

server.listen(PORT, () => console.log(`WeatherWear running at http://localhost:${PORT}`));
