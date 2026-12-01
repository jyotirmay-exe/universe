// Scans the Hugging Face "ashraq/fashion-product-images-small" dataset (metadata only)
// and caches the women's rows to a JSON file so items can be chosen for the wardrobe.
import { writeFileSync } from 'node:fs';

const DATASET = 'ashraq/fashion-product-images-small';
const OUT = process.argv[2] || '/tmp/hf-women.json';
const PAGE = 100;
const base = 'https://datasets-server.huggingface.co/rows';

async function page(offset, tries = 5) {
  const url = `${base}?dataset=${DATASET}&config=default&split=train&offset=${offset}&length=${PAGE}`;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (res.ok) return (await res.json()).rows;
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
  }
  console.log(`skipping offset ${offset}`);
  return [];
}

const total = Math.min((await (await fetch(`https://datasets-server.huggingface.co/size?dataset=${DATASET}`)).json()).size.dataset.num_rows, Number(process.env.MAX_ROWS || 12000));
const offsets = Array.from({ length: Math.ceil(total / PAGE) }, (_, i) => i * PAGE);
const women = [];
let done = 0;
async function worker() {
  while (offsets.length) {
    const off = offsets.shift();
    const rows = await page(off);
    for (const { row } of rows) {
      if (row.gender === 'Women' && (row.masterCategory === 'Apparel' || row.masterCategory === 'Footwear')) {
        women.push({ id: row.id, name: row.productDisplayName, type: row.articleType, colour: row.baseColour, season: row.season, usage: row.usage, w: row.image.width, h: row.image.height, src: row.image.src });
      }
    }
    await new Promise((r) => setTimeout(r, 300));
    if (++done % 10 === 0) console.log(`${done} pages, ${women.length} women's rows`);
  }
}
await Promise.all(Array.from({ length: 2 }, worker));
writeFileSync(OUT, JSON.stringify(women));
const counts = {};
for (const r of women) counts[r.type] = (counts[r.type] || 0) + 1;
console.log(`total rows ${total}, women ${women.length}`);
console.log(Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join(' '));
