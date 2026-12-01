// Downloads the product photo for every catalogue item from Hugging Face
// (benitomartin/fashion-product-images-small-900x1200) into public/img/<slug>.jpg.
// Requires network access and macOS `sips` for resizing. Safe to re-run: existing files are skipped.
import { existsSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { CATALOGUE } from '../src/catalogue.mjs';

const DATASET = 'benitomartin/fashion-product-images-small-900x1200';
const OUT = new URL('../public/img/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url) {
  for (let i = 0; i < 8; i++) {
    const res = await fetch(url, { signal: AbortSignal.timeout(30000) }).catch(() => null);
    if (res?.ok) return res.json();
    await sleep(2000 * (i + 1));
  }
  throw new Error(`failed: ${url}`);
}
async function getBytes(url) {
  for (let i = 0; i < 6; i++) {
    const res = await fetch(url, { signal: AbortSignal.timeout(40000) }).catch(() => null);
    if (res?.ok) return Buffer.from(await res.arrayBuffer());
    await sleep(1500 * (i + 1));
  }
  throw new Error(`failed image: ${url}`);
}

let ok = 0;
for (const item of CATALOGUE) {
  const file = `${OUT}${item.slug}.jpg`;
  if (existsSync(file)) { ok++; continue; }
  const data = await getJson(`https://datasets-server.huggingface.co/rows?dataset=${DATASET}&config=default&split=train&offset=${item.hfOffset}&length=1`);
  const row = data.rows[0]?.row;
  if (!row || row.id !== item.hfId) throw new Error(`${item.slug}: expected product ${item.hfId} at offset ${item.hfOffset}, got ${row?.id}`);
  const raw = `${file}.raw`;
  writeFileSync(raw, await getBytes(row.image.src));
  execFileSync('sips', ['-Z', '720', '-s', 'format', 'jpeg', '-s', 'formatOptions', '80', raw, '--out', file], { stdio: 'ignore' });
  rmSync(raw);
  ok++;
  console.log(`${ok}/${CATALOGUE.length} ${item.slug}  <- ${row.productDisplayName}`);
  await sleep(1200);
}
console.log(`Done: ${ok} images in public/img`);
