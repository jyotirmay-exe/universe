import { getItems } from './db.mjs';

export const OCCASIONS = ['Office', 'Casual', 'Party', 'Date', 'Travel', 'College', 'Dinner'];
export const STYLES = ['Minimal', 'Trendy', 'Classy', 'Aesthetic', 'Casual'];

const NEUTRAL = new Set(['Cream', 'White', 'Beige', 'Black', 'Brown']);
function colourHarmony(a, b) {
  if (a === b) return 1;
  if (NEUTRAL.has(a) && NEUTRAL.has(b)) return 1;
  if (NEUTRAL.has(a) || NEUTRAL.has(b)) return 0.95;
  const pair = [a, b].sort().join('+');
  return { 'Lavender+Pink': 0.85, 'Lavender+Purple': 0.95, 'Pink+Purple': 0.8, 'Blue+Lavender': 0.8, 'Blue+Purple': 0.8,
    'Blue+Pink': 0.5 }[pair] ?? 0.5;
}

export function describeWeather(w) {
  const feels = w.feelsLike;
  const band = feels >= 27 ? 'hot' : feels <= 17 ? 'cold' : 'mild';
  const rainy = w.rainProbability >= 50 || w.precipitation > 0.2 || /rain|drizzle|shower|thunder/i.test(w.condition);
  return { band, rainy };
}

const targetWarmth = (f) => (f >= 31 ? 1.2 : f >= 27 ? 1.7 : f >= 22 ? 2.2 : f >= 17 ? 2.9 : f >= 11 ? 3.6 : 4.4);

export function scoreOutfit(items, weather, occasion, style) {
  const { band, rainy } = describeWeather(weather);
  const clothes = items.filter((i) => i.category !== 'Shoes' && i.category !== 'Heels');
  const shoe = items.find((i) => i.category === 'Shoes' || i.category === 'Heels');
  const avgWarmth = clothes.reduce((s, i) => s + i.warmth, 0) / clothes.length;
  const diff = Math.abs(avgWarmth - targetWarmth(weather.feelsLike));
  const warmthPts = 26 * Math.max(0, 1 - Math.max(0, diff - 0.3) / 2.2);
  const bandPts = 8 * (items.filter((i) => i.suitableWeather.includes(band)).length / items.length);
  let rainPts = 6;
  if (rainy) rainPts = shoe.suitableWeather.includes('rain') ? 6 : shoe.category === 'Heels' ? 0 : 2;
  const weatherScore = Math.round(Math.min(40, warmthPts + bandPts + rainPts));

  const occasionScore = Math.round(30 * (items.filter((i) => i.occasion.includes(occasion)).length / items.length));
  let h = 0, n = 0;
  for (let a = 0; a < items.length; a++) for (let b = a + 1; b < items.length; b++) { h += colourHarmony(items[a].colour, items[b].colour); n++; }
  const colourScore = Math.round(15 * (h / n));
  const styleScore = Math.round(15 * (items.filter((i) => i.styles.includes(style)).length / items.length));
  return {
    total: weatherScore + occasionScore + colourScore + styleScore,
    breakdown: [
      { key: 'weather', label: 'Weather suitability', score: weatherScore, max: 40 },
      { key: 'occasion', label: 'Occasion matching', score: occasionScore, max: 30 },
      { key: 'colour', label: 'Colour coordination', score: colourScore, max: 15 },
      { key: 'style', label: 'Style preference', score: styleScore, max: 15 },
    ],
  };
}

const SINGULAR = { Pants: 'pants', Shirts: 'shirt', 'T-shirts': 't-shirt', Tops: 'top', Shorts: 'shorts', Dresses: 'dress',
  Shoes: 'shoes', Heels: 'heels' };
const label = (i) => `${i.colour.toLowerCase()} ${SINGULAR[i.category] ?? i.category.toLowerCase()}`;

function explain(items, weather, occasion, style, breakdown) {
  const { band, rainy } = describeWeather(weather);
  const shoe = items.find((i) => i.category === 'Shoes' || i.category === 'Heels');
  const clothes = items.filter((i) => i !== shoe);
  const names = clothes.map(label).join(' with ');
  const feels = Math.round(weather.feelsLike);
  let w;
  if (band === 'hot') w = `It feels like ${feels}°C, so the ${names} keeps you light and breathable.`;
  else if (band === 'cold') w = `It feels like ${feels}°C, so the ${names} gives you warmth and cover.`;
  else w = `At a comfortable ${feels}°C, the ${names} balances warmth and ease.`;
  if (rainy) w += shoe.suitableWeather.includes('rain')
    ? ` With ${weather.rainProbability}% chance of rain, the ${label(shoe)} keep your feet dry.`
    : ` Rain is possible (${weather.rainProbability}%), so carry an umbrella with the ${label(shoe)}.`;
  const occ = {
    Office: 'Structured pieces and a tidy palette read professional without feeling stiff.',
    Casual: 'Relaxed, easy-to-move-in pieces make this a stress-free everyday look.',
    Party: 'Statement fabrics and dressier footwear make a confident party outfit.',
    Date: 'The soft colours and flattering shapes feel put-together yet effortless.',
    Travel: 'Comfortable, versatile pieces and walkable shoes suit long days on the move.',
    College: 'Practical, comfortable and stylish enough for a full day on campus.',
    Dinner: 'Elevated pieces make this smart and polished for an evening out.',
  }[occasion];
  const matches = items.filter((i) => i.occasion.includes(occasion)).length;
  const o = `${occ} ${matches} of ${items.length} pieces are tagged for ${occasion}.`;
  const s = breakdown.find((b) => b.key === 'style');
  const st = `Its ${style.toLowerCase()} feel scores ${s.score}/${s.max} on style.`;
  return { weather: w, occasion: o, style: st };
}

const seededRand = (seed) => { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 1013904223 >>> 0) / 4294967296); };

export function generateOutfits({ weather, occasion, style, excludedIds = [], seed = 1, count = 4 }) {
  const ex = new Set(excludedIds.map(Number));
  const all = getItems().filter((i) => !ex.has(i.id));
  const by = (...cats) => all.filter((i) => cats.includes(i.category));
  const { band } = describeWeather(weather);
  const footwear = by('Shoes', 'Heels');
  const combos = [];
  for (const d of by('Dresses')) for (const f of footwear) combos.push([d, f]);
  for (const t of by('Shirts', 'T-shirts', 'Tops'))
    for (const b of by('Pants', 'Shorts'))
      for (const f of footwear) {
        if (band === 'cold' && b.category === 'Shorts') continue;
        combos.push([t, b, f]);
      }
  if (!combos.length) return [];
  const rand = seededRand(seed * 7919);
  const scored = combos.map((items) => {
    const s = scoreOutfit(items, weather, occasion, style);
    return { items, score: s.total, breakdown: s.breakdown, sort: s.total + rand() * 6 };
  }).sort((a, b) => b.sort - a.sort);

  // Greedy pick: each reused piece costs points so the set feels varied.
  const picked = [];
  const useCount = new Map();
  const want = Math.min(count, scored.length);
  while (picked.length < want) {
    let best = null, bestVal = -Infinity;
    for (const c of scored) {
      if (picked.includes(c)) continue;
      const val = c.sort - c.items.reduce((s, i) => s + (useCount.get(i.id) || 0) * 7, 0);
      if (val > bestVal) { best = c; bestVal = val; }
    }
    picked.push(best);
    best.items.forEach((i) => useCount.set(i.id, (useCount.get(i.id) || 0) + 1));
  }
  return picked.sort((a, b) => b.score - a.score).map((c) => ({
    itemIds: c.items.map((i) => i.id),
    items: c.items,
    name: `${label(c.items[0]).replace(/^./, (m) => m.toUpperCase())} look`,
    score: c.score,
    breakdown: c.breakdown,
    why: explain(c.items, weather, occasion, style, c.breakdown),
  }));
}

export function scoreSelection(itemIds, weather, occasion, style) {
  const all = getItems();
  const items = itemIds.map((id) => all.find((i) => i.id === Number(id))).filter(Boolean);
  if (items.length !== itemIds.length || !items.length) return null;
  const s = scoreOutfit(items, weather, occasion, style);
  return { items, score: s.total, breakdown: s.breakdown, why: explain(items, weather, occasion, style, s.breakdown) };
}
