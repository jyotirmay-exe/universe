import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { CATALOGUE } from './catalogue.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
mkdirSync(join(ROOT, 'data'), { recursive: true });

export const LEVELS = [
  { level: 1, name: 'Beginner Stylist', xp: 0 },
  { level: 2, name: 'Trend Setter', xp: 150 },
  { level: 3, name: 'Fashionista', xp: 400 },
  { level: 4, name: 'Style Expert', xp: 800 },
  { level: 5, name: 'Fashion Icon', xp: 1500 },
];

export const ACHIEVEMENTS = [
  { code: 'rainy-day-pro', name: 'Rainy-Day Pro', icon: '☔', description: 'Complete the daily challenge on a rainy day.' },
  { code: 'summer-queen', name: 'Summer Queen', icon: '☀️', description: 'Complete the daily challenge on a hot day (feels like 28°C or more).' },
  { code: 'office-fashionista', name: 'Office Fashionista', icon: '💼', description: 'Complete an Office challenge with a score above 80.' },
  { code: 'style-explorer', name: 'Style Explorer', icon: '🧭', description: 'Generate outfits for 3 different occasions.' },
  { code: 'perfect-100', name: 'Perfect 100', icon: '💯', description: 'Achieve a perfect outfit score of 100.' },
];

const db = new DatabaseSync(process.env.WW_DB || join(ROOT, 'data', 'weatherwear.db'));
db.exec(`
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS clothing_item (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, colour TEXT NOT NULL, hex TEXT NOT NULL,
  occasion TEXT NOT NULL, weather TEXT NOT NULL, styles TEXT NOT NULL, warmth REAL NOT NULL,
  image_path TEXT NOT NULL, description TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS user_profile (
  id INTEGER PRIMARY KEY CHECK (id = 1), display_name TEXT NOT NULL, coins INTEGER NOT NULL DEFAULT 0,
  xp INTEGER NOT NULL DEFAULT 0, challenges_completed INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS outfit (
  id INTEGER PRIMARY KEY AUTOINCREMENT, item_ids TEXT NOT NULL UNIQUE, name TEXT NOT NULL, occasion TEXT NOT NULL, style TEXT NOT NULL,
  score INTEGER NOT NULL, city TEXT, condition_label TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS challenge (
  id INTEGER PRIMARY KEY AUTOINCREMENT, challenge_date TEXT NOT NULL UNIQUE, city TEXT NOT NULL, occasion TEXT NOT NULL,
  condition_label TEXT NOT NULL, title TEXT NOT NULL, completed INTEGER NOT NULL DEFAULT 0, score INTEGER, item_ids TEXT, completed_at TEXT);
CREATE TABLE IF NOT EXISTS achievement (
  code TEXT PRIMARY KEY, name TEXT NOT NULL, icon TEXT NOT NULL, description TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS user_reward (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, label TEXT NOT NULL, coins INTEGER NOT NULL DEFAULT 0,
  xp INTEGER NOT NULL DEFAULT 0, achievement_code TEXT, created_at TEXT NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS ux_reward_badge ON user_reward(achievement_code) WHERE achievement_code IS NOT NULL;
CREATE TABLE IF NOT EXISTS styling_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT, city TEXT, condition_label TEXT, temperature REAL, occasion TEXT NOT NULL, style TEXT NOT NULL,
  top_score INTEGER NOT NULL, outfit_count INTEGER NOT NULL, created_at TEXT NOT NULL);
`);

// Seed exactly the 21-item catalogue (idempotent upsert so catalogue edits refresh existing databases).
const ins = db.prepare(`INSERT INTO clothing_item (id,name,category,colour,hex,occasion,weather,styles,warmth,image_path,description)
  VALUES (?,?,?,?,?,?,?,?,?,?,?)
  ON CONFLICT(id) DO UPDATE SET name=excluded.name, category=excluded.category, colour=excluded.colour, hex=excluded.hex,
    occasion=excluded.occasion, weather=excluded.weather, styles=excluded.styles, warmth=excluded.warmth,
    image_path=excluded.image_path, description=excluded.description`);
CATALOGUE.forEach((c, i) => ins.run(i + 1, c.name, c.category, c.colour, c.hex, c.occasion.join(','), c.weather.join(','),
  c.styles.join(','), c.warmth, `/img/${c.slug}.jpg`, c.description));
db.prepare('DELETE FROM clothing_item WHERE id > ?').run(CATALOGUE.length);
const insAch = db.prepare('INSERT OR REPLACE INTO achievement (code,name,icon,description) VALUES (?,?,?,?)');
ACHIEVEMENTS.forEach((a) => insAch.run(a.code, a.name, a.icon, a.description));
db.prepare("INSERT OR IGNORE INTO user_profile (id, display_name) VALUES (1, 'Stylist')").run();

const mapItem = (r) => ({
  id: r.id, name: r.name, category: r.category, colour: r.colour, hex: r.hex, occasion: r.occasion.split(','),
  suitableWeather: r.weather.split(','), styles: r.styles.split(','), warmth: r.warmth, imagePath: r.image_path, description: r.description,
});

export const getItems = () => db.prepare('SELECT * FROM clothing_item ORDER BY id').all().map(mapItem);
export default db;
